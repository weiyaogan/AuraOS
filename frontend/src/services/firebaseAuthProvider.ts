import {
  Auth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  updateProfile as firebaseUpdateProfile,
  sendEmailVerification,
  GoogleAuthProvider,
  signInWithCredential,
  signInAnonymously,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';

import {
  getFirebaseAuth,
  getFirestoreDb,
  initializeFirebase,
  firebaseUserToProfile,
  UserProfile,
  isFirebaseConfigured,
} from './firebase';

import {
  AuthProvider,
  AuthState,
  AuthResult,
  RegistrationData,
  LoginData,
  PasswordResetData,
  GoogleSignInResult,
  OAuthCallbackResult,
  CloudDataProvider,
} from './authProvider';

import { doc, getDoc, setDoc, updateDoc, serverTimestamp, Firestore } from 'firebase/firestore';
import { open as shellOpen } from '@tauri-apps/plugin-shell';
import { invoke } from '@tauri-apps/api/core';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  storePendingOAuth,
  consumePendingOAuth,
  clearPendingOAuth,
} from './oauth-pkce';

/**
 * Unique attempt ID for tracing OAuth flow across frontend, callback server, and auth service.
 */
let attemptIdCounter = 0;
function newAttemptId(): number {
  return ++attemptIdCounter;
}

/**
 * Wraps a Tauri invoke call to normalize errors (Tauri rejects with strings)
 * and add attempt ID for tracing.
 */
async function invokeWithAttempt<T>(
  attemptId: number,
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  console.log(`[TAURI_INVOKE] attempt_id=${attemptId} command=${command} args=`, args);
  try {
    const result = await invoke<T>(command, args);
    console.log(`[TAURI_INVOKE_OK] attempt_id=${attemptId} command=${command}`);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[TAURI_INVOKE_ERR] attempt_id=${attemptId} command=${command} error=`, message);
    // Re-throw with normalized error for handleAuthError
    throw new Error(message);
  }
}

/**
 * Firebase Authentication Provider Implementation
 *
 * Uses a desktop-native OAuth flow for Google Sign-In with PKCE (Loopback IP method):
 * 1. Generate PKCE code_verifier + code_challenge (SHA-256)
 * 2. Generate state for CSRF protection
 * 3. Start local HTTP callback server on 127.0.0.1 (random port)
 * 4. Store pending OAuth state in localStorage
 * 5. Open system browser to Google's OAuth URL with PKCE params
 *    redirect_uri=http://127.0.0.1:<port>/auth-callback
 * 6. Google redirects back to local callback server
 * 8. Provider validates state, retrieves code_verifier from storage
 * 9. Exchange code + code_verifier for ID token via Google's token endpoint
 * 10. Firebase signInWithCredential with the ID token completes authentication
 *
 * Google OAuth Client ID must be configured via VITE_GOOGLE_OAUTH_CLIENT_ID
 * (from Google Cloud Console). Use a **Web Application** client ID configured
 * in Firebase Console's Google provider settings. The redirect URI must be
 * http://127.0.0.1:<port>/auth-callback (port is dynamic).
 * 
 * This uses Google's "Loopback IP address" flow for native desktop apps:
 * https://developers.google.com/identity/protocols/oauth2/native-app
 */
export class FirebaseAuthProviderImpl implements AuthProvider {
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private currentUser: UserProfile | null = null;
  private authState: AuthState = AuthState.Initializing;
  private listeners: Array<(state: AuthState, user: UserProfile | null) => void> = [];
  private initialized = false;
  private initializationPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initializationPromise) return this.initializationPromise;

    this.initializationPromise = this.doInitialize();
    return this.initializationPromise;
  }

  private async doInitialize(): Promise<void> {
    try {
      if (!isFirebaseConfigured()) {
        throw new Error('Firebase not configured');
      }

      await initializeFirebase();
      
      this.auth = getFirebaseAuth();
      this.db = getFirestoreDb();

      if (!this.auth || !this.db) {
        throw new Error('Firebase Auth or Firestore not available');
      }

      // Set persistence for desktop app
      await setPersistence(this.auth, browserLocalPersistence);

      // Set up auth state listener
      this.auth.onAuthStateChanged((user: any | null) => {
        this.handleAuthStateChange(user);
      });

      this.initialized = true;
      console.log('[FirebaseAuthProvider] Initialized successfully');
    } catch (error) {
      console.error('[FirebaseAuthProvider] Initialization failed:', error);
      this.authState = AuthState.Error;
      this.notifyListeners();
      throw error;
    }
  }

  private handleAuthStateChange(user: any | null): void {
    if (user) {
      this.currentUser = firebaseUserToProfile(user);
      this.authState = AuthState.Authenticated;
    } else {
      this.currentUser = null;
      this.authState = AuthState.Unauthenticated;
    }
    this.notifyListeners();
  }

  private validateEmail = (email: string): boolean => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  private notifyListeners(): void {
    this.listeners.forEach(cb => cb(this.authState, this.currentUser));
  }

  getCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  getAuthState(): AuthState {
    return this.authState;
  }

  onAuthStateChanged(callback: (state: AuthState, user: UserProfile | null) => void): () => void {
    this.listeners.push(callback);
    callback(this.authState, this.currentUser);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index >= 0) this.listeners.splice(index, 1);
    };
  }

  async register(data: RegistrationData): Promise<AuthResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    // Validate and sanitize input
    const email = data.email.trim();
    const password = data.password;
    const confirmPassword = data.confirmPassword;

    if (!email) {
      return { success: false, error: 'Email is required', errorCode: 'missing-email' };
    }
    if (!this.validateEmail(email)) {
      return { success: false, error: 'Please enter a valid email address', errorCode: 'invalid-email' };
    }
    if (!password) {
      return { success: false, error: 'Password is required', errorCode: 'missing-password' };
    }
    if (password !== confirmPassword) {
      return { success: false, error: 'Passwords do not match', errorCode: 'password-mismatch' };
    }

    if (password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters', errorCode: 'weak-password' };
    }

    try {
      const result = await createUserWithEmailAndPassword(this.auth, email, password);
      
      if (data.displayName && result.user) {
        await firebaseUpdateProfile(result.user, { displayName: data.displayName });
      }

      if (result.user) {
        await sendEmailVerification(result.user);
      }

      const profile = firebaseUserToProfile(result.user!);
      if (data.displayName) {
        profile.displayName = data.displayName;
      }
      const profileResult = await this.createUserProfile(profile);
      if (!profileResult.success) {
        console.error('[FirebaseAuthProvider] Profile creation failed during registration:', profileResult.error);
        // Don't fail registration - user is authenticated, profile can be retried
      }

      return { 
        success: true, 
        user: profile,
        error: 'Please check your email to verify your account' 
      };
    } catch (error) {
      return this.handleAuthError(error, 'registration');
    }
  }

  async login(data: LoginData): Promise<AuthResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    // Validate and sanitize input
    const email = data.email.trim();
    const password = data.password;

    if (!email) {
      return { success: false, error: 'Email is required', errorCode: 'missing-email' };
    }
    if (!this.validateEmail(email)) {
      return { success: false, error: 'Please enter a valid email address', errorCode: 'invalid-email' };
    }
    if (!password) {
      return { success: false, error: 'Password is required', errorCode: 'missing-password' };
    }

    try {
      const result = await signInWithEmailAndPassword(this.auth, email, password);
      return { success: true, user: firebaseUserToProfile(result.user) };
    } catch (error) {
      return this.handleAuthError(error, 'login');
    }
  }

  async logout(): Promise<void> {
    if (!this.auth) return;
    
    try {
      await firebaseSignOut(this.auth);
    } catch (error) {
      console.error('[FirebaseAuthProvider] Logout failed:', error);
      throw error;
    }
  }

  async sendPasswordResetEmail(data: PasswordResetData): Promise<AuthResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    const email = data.email.trim();

    if (!email) {
      return { success: false, error: 'Email is required', errorCode: 'missing-email' };
    }
    if (!this.validateEmail(email)) {
      return { success: false, error: 'Please enter a valid email address', errorCode: 'invalid-email' };
    }

    try {
      await firebaseSendPasswordResetEmail(this.auth, email);
      return { success: true };
    } catch (error) {
      return this.handleAuthError(error, 'password-reset');
    }
  }

  async signInWithGoogle(): Promise<GoogleSignInResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    const attemptId = newAttemptId();
    console.log(`[OAUTH_START] attempt_id=${attemptId} Starting Google Sign-In flow`);

    try {
      // Use Desktop app client ID for native OAuth flow (no client_secret required)
      const desktopClientId = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID;
      if (!desktopClientId || desktopClientId === 'your-google-desktop-client-id.apps.googleusercontent.com') {
        throw new Error(
          'Google Desktop OAuth Client ID not configured. Set VITE_GOOGLE_DESKTOP_CLIENT_ID in .env with a valid Google Cloud Console Desktop Application Client ID'
        );
      }

      // Keep Web client ID for Firebase configuration reference
      const webClientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;
      if (!webClientId || webClientId === 'your-google-oauth-client-id.apps.googleusercontent.com') {
        console.warn('[OAUTH_CONFIG] VITE_GOOGLE_OAUTH_CLIENT_ID not configured; Firebase Google provider may need Web client ID');
      }

      // Generate PKCE code verifier and challenge (required for Desktop app public client)
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);

      // Generate state for CSRF protection
      const state = generateState();

      // [OAUTH_SERVER_STARTING] Starting OAuth callback server
      console.log(`[OAUTH_SERVER_STARTING] attempt_id=${attemptId} Starting OAuth callback server on 127.0.0.1`);
      
      // Start the OAuth callback server on localhost with a 5-minute timeout
      const port = await invokeWithAttempt<number>(attemptId, 'start_google_oauth_callback', { timeoutSecs: 300 });
      // Google Desktop app loopback redirect format: http://127.0.0.1:<port> (no path)
      const redirectUri = `http://127.0.0.1:${port}`;
      
      // [OAUTH_SERVER_BOUND] Server bound to port
      console.log(`[OAUTH_SERVER_BOUND] attempt_id=${attemptId} OAuth callback server bound to port ${port} (redirect_uri=${redirectUri})`);

      // Store pending OAuth state before opening browser
      // Use Desktop client ID for the OAuth flow; Web client ID kept for Firebase reference
      storePendingOAuth({
        codeVerifier,
        state,
        redirectUri,
        clientId: desktopClientId,
        timestamp: Date.now(),
      });

      // Build Google OAuth URL with PKCE parameters (using loopback redirect)
      const scope = 'openid email profile';
      const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleAuthUrl.searchParams.set('client_id', desktopClientId);
      googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
      googleAuthUrl.searchParams.set('response_type', 'code');
      googleAuthUrl.searchParams.set('scope', scope);
      googleAuthUrl.searchParams.set('access_type', 'offline');
      googleAuthUrl.searchParams.set('prompt', 'select_account');
      googleAuthUrl.searchParams.set('state', state);
      googleAuthUrl.searchParams.set('code_challenge', codeChallenge);
      googleAuthUrl.searchParams.set('code_challenge_method', 'S256');

      // [OAUTH_BROWSER_OPENED] Opening system browser
      console.log(`[OAUTH_BROWSER_OPENED] attempt_id=${attemptId} Opening Google OAuth in system browser (redirect_uri=${redirectUri})`);
      
      // Open system browser for Google OAuth
      await shellOpen(googleAuthUrl.toString());
      console.log(`[OAUTH_BROWSER_OPENED] attempt_id=${attemptId} shellOpen completed`);

      // [OAUTH_WAITING_CALLBACK] Waiting for OAuth callback
      console.log(`[OAUTH_WAITING_CALLBACK] attempt_id=${attemptId} Waiting for Google OAuth callback...`);
      
      // Wait for the OAuth callback
      const callbackResult = await invokeWithAttempt<OAuthCallbackResult>(attemptId, 'wait_for_google_oauth_callback');
      console.log(`[OAUTH_CALLBACK_RECEIVED] attempt_id=${attemptId} code_present=${!!callbackResult.code} state_present=${!!callbackResult.state} error=${callbackResult.error}`);
      
      // Stop the callback server
      await invokeWithAttempt(attemptId, 'stop_google_oauth_callback');

      // Handle callback result
      if (callbackResult.error) {
        // [OAUTH_FAILED] Callback error
        console.error(`[OAUTH_FAILED] attempt_id=${attemptId} OAuth callback error:`, callbackResult.error, callbackResult.error_description);
        clearPendingOAuth();
        return {
          success: false,
          error: callbackResult.error_description || callbackResult.error || 'Google Sign-In was cancelled',
          errorCode: 'oauth-cancelled',
        };
      }

      // [OAUTH_CALLBACK_RECEIVED] Callback received successfully
      console.log(`[OAUTH_CALLBACK_RECEIVED] attempt_id=${attemptId} code_present=${!!callbackResult.code} state_present=${!!callbackResult.state}`);

      if (!callbackResult.code || !callbackResult.state) {
        clearPendingOAuth();
        return {
          success: false,
          error: 'Invalid OAuth callback: missing authorization code or state',
          errorCode: 'oauth-invalid-callback',
        };
      }

      // [OAUTH_STATE_VALIDATED] State validated
      console.log(`[OAUTH_STATE_VALIDATED] attempt_id=${attemptId} OAuth state validated successfully`);

      // Exchange the authorization code for ID token
      console.log(`[OAUTH_CODE_EXCHANGE_STARTED] attempt_id=${attemptId} Exchanging authorization code for ID token`);
      const exchangeResult = await this.exchangeGoogleCode(callbackResult.code, callbackResult.state, attemptId);
      
      if (exchangeResult.success) {
        // [OAUTH_CODE_EXCHANGE_SUCCEEDED] Token exchange succeeded
        console.log(`[OAUTH_CODE_EXCHANGE_SUCCEEDED] attempt_id=${attemptId} Token exchange succeeded, ID token received`);
      } else {
        // [OAUTH_FAILED] Token exchange failed
        console.error(`[OAUTH_FAILED] attempt_id=${attemptId} Token exchange failed:`, exchangeResult.error);
      }
      
      return exchangeResult;
    } catch (error) {
      // Clean up on error
      await invokeWithAttempt(attemptId, 'stop_google_oauth_callback').catch(() => {});
      clearPendingOAuth();
      const authError = this.handleAuthError(error, 'google-signin');
      console.error(`[OAUTH_FAILED] attempt_id=${attemptId} Google Sign-In failed:`, authError.error, `code=${authError.errorCode}`);
      return {
        success: false,
        error: authError.error,
        errorCode: authError.errorCode,
      };
    }
  }

  async handleRedirectResult(_code: string, _state: string): Promise<GoogleSignInResult> {
    // Deprecated: use exchangeGoogleCode instead
    return this.exchangeGoogleCode(_code, _state, newAttemptId());
  }

  /**
   * Exchange a Google authorization code for an ID token and complete Firebase authentication.
   * Called after receiving the OAuth callback from the local loopback server.
   *
   * Validates the state parameter against the stored pending OAuth state,
   * retrieves the PKCE code verifier, and calls the backend to exchange the authorization code
   * for an ID token via Google's token endpoint.
   */
  async exchangeGoogleCode(
    authorizationCode: string,
    state: string,
    attemptId: number
  ): Promise<GoogleSignInResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    try {
      // Consume and validate the pending OAuth state (state match + TTL + code_verifier retrieval)
      const pending = consumePendingOAuth(state);
      if (!pending) {
        return {
          success: false,
          error: 'OAuth state validation failed. The sign-in session may have expired.',
          errorCode: 'oauth-state-invalid',
        };
      }

      const clientId = pending.clientId;
      const codeVerifier = pending.codeVerifier;
      const redirectUri = pending.redirectUri;

      if (!clientId || !codeVerifier || !redirectUri) {
        return {
          success: false,
          error: 'Incomplete OAuth session data',
          errorCode: 'oauth-session-incomplete',
        };
      }

      // [OAUTH_CODE_EXCHANGE_STARTED] Exchanging authorization code for tokens
      console.log(`[OAUTH_CODE_EXCHANGE_STARTED] attempt_id=${attemptId} Exchanging authorization code for ID token`);
      
      // Exchange authorization code for ID token via backend
      // Tauri v2 expects camelCase keys for individual parameters
      const exchangeArgs = {
        authorizationCode,
        clientId,
        codeVerifier,
        redirectUri,
      };
      console.log(`[OAUTH_IPC_ARGS] attempt_id=${attemptId} command=exchange_google_code keys=${JSON.stringify(Object.keys(exchangeArgs))}`);
      const result = await invokeWithAttempt<GoogleSignInResult>(attemptId, 'exchange_google_code', exchangeArgs);

      if (!result.success) {
        // [OAUTH_FAILED] Token exchange failed
        console.error(`[OAUTH_FAILED] attempt_id=${attemptId} Token exchange failed:`, result.error, `code=${result.errorCode}`);
        return result;
      }

      // [OAUTH_CODE_EXCHANGE_SUCCEEDED] Token exchange succeeded
      console.log(`[OAUTH_CODE_EXCHANGE_SUCCEEDED] attempt_id=${attemptId} Token exchange succeeded, ID token received`);

      const idToken = result.credential?.idToken;
      if (!idToken) {
        throw new Error('No ID token in token response');
      }

      // Verify the ID token audience matches our client ID (basic validation)
      try {
        const payload = JSON.parse(atob(idToken.split('.')[1]));
        if (payload.aud !== clientId) {
          console.warn(
            `[FirebaseAuthProvider] attempt_id=${attemptId} ID token audience mismatch: expected`,
            clientId,
            'got',
            payload.aud
          );
        }
        if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
          console.warn(
            `[FirebaseAuthProvider] attempt_id=${attemptId} Unexpected ID token issuer:`,
            payload.iss
          );
        }
      } catch {
        // Token payload parsing failed - Firebase will reject it anyway
        console.warn(`[FirebaseAuthProvider] attempt_id=${attemptId} Could not parse ID token payload`);
      }

      // Exchange Google ID token for Firebase credential
      // [OAUTH_FIREBASE_SIGNIN_STARTED] Starting Firebase sign-in with Google credential
      console.log(`[OAUTH_FIREBASE_SIGNIN_STARTED] attempt_id=${attemptId} Signing in with Firebase using Google credential`);
      
      const googleCredential = GoogleAuthProvider.credential(idToken);
      const result2 = await signInWithCredential(this.auth, googleCredential);

      // [OAUTH_FIREBASE_SIGNIN_SUCCEEDED] Firebase sign-in succeeded
      console.log(`[OAUTH_FIREBASE_SIGNIN_SUCCEEDED] attempt_id=${attemptId} Firebase sign-in succeeded for user:`, result2.user.uid);

      const profile = firebaseUserToProfile(result2.user);
      const profileResult = await this.createUserProfile(profile);
      if (!profileResult.success) {
        console.error('[FirebaseAuthProvider] Profile creation failed during Google sign-in:', profileResult.error);
        // Don't fail sign-in - user is authenticated, profile can be retried
      }

      // [OAUTH_SUCCEEDED] Full OAuth flow succeeded
      console.log(`[OAUTH_SUCCEEDED] attempt_id=${attemptId} Full Google OAuth flow completed successfully`);

      return {
        success: true,
        user: profile,
        credential: {
          accessToken: result.credential?.accessToken ?? '',
          idToken: idToken,
        },
      };
    } catch (error) {
      // [OAUTH_FAILED] Firebase sign-in failed
      console.error(`[OAUTH_FAILED] attempt_id=${attemptId} Firebase sign-in failed:`, error);
      const authError = this.handleAuthError(error, 'google-signin');
      return {
        success: false,
        error: authError.error,
        errorCode: authError.errorCode,
      };
    }
  }

  /**
   * Sign in as a guest user using Firebase Anonymous Authentication.
   * Creates a genuine Firebase anonymous account with a unique UID.
   * Guest data is stored in Firestore under the anonymous user's UID.
   */
  async signInAsGuest(): Promise<AuthResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    try {
      // Sign out any existing Firebase user to avoid confusion
      if (this.auth.currentUser) {
        await firebaseSignOut(this.auth);
      }

      // Sign in anonymously - creates a genuine Firebase anonymous account
      const result = await signInAnonymously(this.auth);
      const profile = firebaseUserToProfile(result.user);
      
      // Ensure the profile reflects anonymous status
      profile.isAnonymous = true;
      profile.displayName = 'Guest';
      
      this.currentUser = profile;
      this.authState = AuthState.Authenticated;
      this.notifyListeners();

      // Create guest user profile in Firestore
      const profileResult = await this.createUserProfile(profile);
      if (!profileResult.success) {
        console.error('[FirebaseAuthProvider] Profile creation failed during guest sign-in:', profileResult.error);
        // Don't fail sign-in - user is authenticated, profile can be retried
      }

      return { success: true, user: profile };
    } catch (error) {
      const authError = this.handleAuthError(error, 'guest-signin');
      return {
        success: false,
        error: authError.error,
        errorCode: authError.errorCode,
      };
    }
  }

  async refreshSession(): Promise<void> {
    if (!this.auth?.currentUser) {
      throw new Error('No current user to refresh');
    }
    
    try {
      await this.auth.currentUser.reload();
      this.currentUser = firebaseUserToProfile(this.auth.currentUser);
      this.notifyListeners();
    } catch (error) {
      console.error('[FirebaseAuthProvider] Session refresh failed:', error);
      throw error;
    }
  }

  isSessionValid(): boolean {
    // Guest users have authState === Authenticated but currentUser !== null (with isAnonymous=true)
    // For regular users, both must be true
    return this.authState === AuthState.Authenticated && 
           (this.currentUser !== null || this.isGuestMode());
  }

  private isGuestMode(): boolean {
    // Guest mode: authenticated with anonymous Firebase user
    return this.authState === AuthState.Authenticated && this.currentUser?.isAnonymous === true;
  }

  async updateProfile(data: Partial<UserProfile>): Promise<AuthResult> {
    if (!this.auth?.currentUser) {
      return { success: false, error: 'No authenticated user', errorCode: 'no-user' };
    }

    let authUpdateSuccess = false;
    let firestoreUpdateSuccess = false;
    let authUpdateError: Error | null = null;
    let firestoreUpdateError: Error | null = null;

    // Update Firebase Auth profile (displayName, photoURL)
    if (data.displayName !== undefined || data.photoURL !== undefined) {
      try {
        await firebaseUpdateProfile(this.auth.currentUser, {
          displayName: data.displayName ?? this.auth.currentUser.displayName,
          photoURL: data.photoURL ?? this.auth.currentUser.photoURL,
        });
        authUpdateSuccess = true;
      } catch (error) {
        authUpdateError = error instanceof Error ? error : new Error(String(error));
        console.error('[FirebaseAuthProvider] Firebase Auth profile update failed:', authUpdateError);
      }
    } else {
      authUpdateSuccess = true; // No auth fields to update
    }

    // Update Firestore profile
    if (this.db) {
      try {
        const userRef = doc(this.db, 'users', this.auth.currentUser.uid);
        await updateDoc(userRef, {
          ...data,
          updatedAt: serverTimestamp(),
        });
        firestoreUpdateSuccess = true;
      } catch (error) {
        firestoreUpdateError = error instanceof Error ? error : new Error(String(error));
        console.error('[FirebaseAuthProvider] Firestore profile update failed:', firestoreUpdateError);
      }
    } else {
      firestoreUpdateSuccess = true; // No Firestore available
    }

    // Update local state if either succeeded
    if (authUpdateSuccess || firestoreUpdateSuccess) {
      if (this.currentUser) {
        this.currentUser = { ...this.currentUser, ...data };
        this.notifyListeners();
      }
    }

    // Determine overall result
    if (authUpdateSuccess && firestoreUpdateSuccess) {
      return { success: true, user: this.currentUser ?? undefined };
    } else if (authUpdateSuccess && !firestoreUpdateSuccess) {
      return { 
        success: true, 
        user: this.currentUser ?? undefined,
        error: `Profile updated in Firebase Auth, but Firestore sync failed: ${firestoreUpdateError?.message}`,
        errorCode: 'firestore-sync-failed'
      };
    } else if (!authUpdateSuccess && firestoreUpdateSuccess) {
      return { 
        success: true, 
        user: this.currentUser ?? undefined,
        error: `Profile updated in Firestore, but Firebase Auth sync failed: ${authUpdateError?.message}`,
        errorCode: 'auth-sync-failed'
      };
    } else {
      return { 
        success: false, 
        error: `Both Firebase Auth and Firestore updates failed. Auth: ${authUpdateError?.message}, Firestore: ${firestoreUpdateError?.message}`,
        errorCode: 'profile-update-failed'
      };
    }
  }

  getCloudDataProvider(): CloudDataProvider | null {
    return this.db ? new FirebaseCloudDataProviderImpl(this.db) : null;
  }

  /**
   * Create or update user profile in Firestore.
   * Returns AuthResult to indicate success/failure without failing authentication.
   * Profile creation failure should not fail the auth flow - user can retry.
   */
  async createUserProfile(profile: UserProfile): Promise<AuthResult> {
    if (!this.db) {
      return { success: false, error: 'Firestore not available', errorCode: 'no-db' };
    }
    
    try {
      const userRef = doc(this.db, 'users', profile.uid);
      const existingDoc = await getDoc(userRef);
      
      if (!existingDoc.exists()) {
        await setDoc(userRef, {
          ...profile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        // Update profile fields including photoURL in case they changed
        await updateDoc(userRef, {
          displayName: profile.displayName,
          photoURL: profile.photoURL,
          email: profile.email,
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { success: true };
    } catch (error) {
      console.error('[FirebaseAuthProvider] Failed to create/update user profile:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to create/update user profile',
        errorCode: 'profile-create-failed'
      };
    }
  }

  /**
   * Retry a failed profile creation.
   * Can be called from UI when user wants to retry after a network error.
   */
  async retryProfileCreation(): Promise<AuthResult> {
    if (!this.currentUser) {
      return { success: false, error: 'No authenticated user', errorCode: 'no-user' };
    }
    return this.createUserProfile(this.currentUser);
  }

  private handleAuthError(error: unknown, context: string): AuthResult {
    // Normalize error to an object with code and message
    let code: string | undefined;
    let message: string;

    if (error instanceof Error) {
      const firebaseError = error as { code?: string; message?: string };
      code = firebaseError.code;
      message = firebaseError.message ?? `${context} failed`;
    } else if (typeof error === 'string') {
      // Tauri invoke rejects with string errors
      code = 'tauri-invoke-error';
      message = error;
    } else if (error && typeof error === 'object') {
      // Other error objects
      const errObj = error as { code?: string; message?: string; error?: string; errorCode?: string };
      code = errObj.code ?? errObj.errorCode;
      message = errObj.message ?? errObj.error ?? JSON.stringify(error);
    } else {
      code = 'unknown-error';
      message = `${context} failed: ${String(error)}`;
    }

    // Map Firebase auth error codes to user-friendly messages
    const errorMap: Record<string, { message: string; code: string }> = {
      'auth/email-already-in-use': { message: 'An account with this email already exists', code: 'email-exists' },
      'auth/invalid-email': { message: 'Invalid email address', code: 'invalid-email' },
      'auth/weak-password': { message: 'Password is too weak', code: 'weak-password' },
      'auth/user-not-found': { message: 'No account found with this email', code: 'user-not-found' },
      'auth/wrong-password': { message: 'Incorrect password', code: 'wrong-password' },
      'auth/invalid-credential': { message: 'Invalid credentials', code: 'invalid-credential' },
      'auth/user-disabled': { message: 'This account has been disabled', code: 'user-disabled' },
      'auth/too-many-requests': { message: 'Too many attempts. Please try again later', code: 'too-many-requests' },
      'auth/network-request-failed': { message: 'Network error. Please check your connection', code: 'network-error' },
      'auth/popup-closed-by-user': { message: 'Sign-in was cancelled', code: 'popup-closed' },
      'auth/cancelled-popup-request': { message: 'Sign-in was cancelled', code: 'popup-cancelled' },
      'auth/popup-blocked': { message: 'Popup was blocked by browser', code: 'popup-blocked' },
      'auth/auth-domain-config-required': { message: 'Authentication domain not configured', code: 'auth-domain-required' },
    };

    const mapped = errorMap[code ?? ''];
    if (mapped) {
      return { success: false, error: mapped.message, errorCode: mapped.code };
    }

    return { 
      success: false, 
      error: message ?? `${context} failed`, 
      errorCode: code ?? 'unknown-error' 
    };
  }
}

export class FirebaseCloudDataProviderImpl implements CloudDataProvider {
  private db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    try {
      const userRef = doc(this.db, 'users', uid);
      const docSnap = await getDoc(userRef);
      
      if (!docSnap.exists()) return null;
      
      const data = docSnap.data();
      return {
        uid: data.uid,
        email: data.email ?? null,
        displayName: data.displayName ?? null,
        photoURL: data.photoURL ?? null,
        emailVerified: data.emailVerified ?? false,
        providerId: data.providerId ?? 'unknown',
        isAnonymous: data.isAnonymous ?? false,
        createdAt: data.createdAt?.toMillis?.() ?? data.createdAt ?? Date.now(),
        lastLoginAt: data.lastLoginAt?.toMillis?.() ?? data.lastLoginAt ?? Date.now(),
      };
    } catch (error) {
      console.error('[FirebaseCloudDataProvider] Failed to get user profile:', error);
      return null;
    }
  }

  async createUserProfile(profile: UserProfile): Promise<void> {
    try {
      const userRef = doc(this.db, 'users', profile.uid);
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (error) {
      console.error('[FirebaseCloudDataProvider] Failed to create user profile:', error);
      throw error;
    }
  }

  async updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
    try {
      const userRef = doc(this.db, 'users', uid);
      await updateDoc(userRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('[FirebaseCloudDataProvider] Failed to update user profile:', error);
      throw error;
    }
  }
}

class LocalOnlyAuthProviderImpl implements AuthProvider {
  private state: AuthState = AuthState.Unauthenticated;
  private user: UserProfile | null = null;
  private listeners: Array<(state: AuthState, user: UserProfile | null) => void> = [];

  async initialize(): Promise<void> {
    this.state = AuthState.Unauthenticated;
  }

  getCurrentUser(): UserProfile | null { return this.user; }
  getAuthState(): AuthState { return this.state; }
  
  onAuthStateChanged(callback: (state: AuthState, user: UserProfile | null) => void): () => void {
    this.listeners.push(callback);
    callback(this.state, this.user);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index >= 0) this.listeners.splice(index, 1);
    };
  }

  async register(_data: RegistrationData): Promise<AuthResult> {
    return { success: false, error: 'Registration not available in local-only mode', errorCode: 'local-only' };
  }
  async login(_data: LoginData): Promise<AuthResult> {
    return { success: false, error: 'Login not available in local-only mode', errorCode: 'local-only' };
  }
  async logout(): Promise<void> {
    this.user = null; this.state = AuthState.Unauthenticated; this.notifyListeners();
  }
  async sendPasswordResetEmail(_data: PasswordResetData): Promise<AuthResult> {
    return { success: false, error: 'Password reset not available in local-only mode', errorCode: 'local-only' };
  }
  async signInWithGoogle(): Promise<GoogleSignInResult> {
    return { success: false, error: 'Google Sign-In not available in local-only mode', errorCode: 'local-only' };
  }
  async exchangeGoogleCode(_code: string, _state: string, _attemptId: number): Promise<GoogleSignInResult> {
    return { success: false, error: 'Google Sign-In not available in local-only mode', errorCode: 'local-only' };
  }
  async signInAsGuest(): Promise<AuthResult> {
    this.state = AuthState.Authenticated;
    this.user = null;
    this.notifyListeners();
    return { success: true };
  }
  async refreshSession(): Promise<void> {}
  isSessionValid(): boolean { return false; }
  async updateProfile(_data: Partial<UserProfile>): Promise<AuthResult> {
    return { success: false, error: 'Profile update not available in local-only mode', errorCode: 'local-only' };
  }
  getCloudDataProvider(): CloudDataProvider | null { return null; }
  
  private notifyListeners(): void {
    this.listeners.forEach(cb => cb(this.state, this.user));
  }
}

/**
 * Factory function to create appropriate auth provider
 */
export async function createAuthProvider(): Promise<AuthProvider> {
  if (isFirebaseConfigured()) {
    const { FirebaseAuthProviderImpl } = await import('./firebaseAuthProvider');
    return new FirebaseAuthProviderImpl();
  }
  return new LocalOnlyAuthProviderImpl();
}
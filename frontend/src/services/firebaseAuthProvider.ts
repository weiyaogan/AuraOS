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
  CloudDataProvider,
} from './authProvider';

import { doc, getDoc, setDoc, updateDoc, serverTimestamp, Firestore } from 'firebase/firestore';
import { open as shellOpen } from '@tauri-apps/plugin-shell';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  storePendingOAuth,
  consumePendingOAuth,
  clearPendingOAuth,
} from './oauth-pkce';

/**
 * Firebase Authentication Provider Implementation
 *
 * Uses a desktop-native OAuth flow for Google Sign-In with PKCE:
 * 1. Generate PKCE code_verifier + code_challenge (SHA-256)
 * 2. Generate state for CSRF protection
 * 3. Store pending OAuth state in localStorage
 * 4. Open system browser to Google's OAuth URL with PKCE params
 *    redirect_uri=auraos://auth-callback
 * 5. Google redirects back to auraos://auth-callback?code=...&state=...
 * 6. Tauri deep-link plugin captures the authorization code
 * 7. AuthContext calls exchangeGoogleCode(code, state)
 * 8. Provider validates state, retrieves code_verifier from storage
 * 9. Exchange code + code_verifier for ID token via Google's token endpoint
 * 10. Firebase signInWithCredential with the ID token completes authentication
 *
 * Google OAuth Client ID must be configured via VITE_GOOGLE_OAUTH_CLIENT_ID
 * (from Google Cloud Console). It is NOT derived from the Firebase App ID.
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

    if (data.password !== data.confirmPassword) {
      return { success: false, error: 'Passwords do not match', errorCode: 'password-mismatch' };
    }

    if (data.password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters', errorCode: 'weak-password' };
    }

    try {
      const result = await createUserWithEmailAndPassword(this.auth, data.email, data.password);
      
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
      await this.createUserProfile(profile);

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

    try {
      const result = await signInWithEmailAndPassword(this.auth, data.email, data.password);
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

    try {
      await firebaseSendPasswordResetEmail(this.auth, data.email);
      return { success: true };
    } catch (error) {
      return this.handleAuthError(error, 'password-reset');
    }
  }

  async signInWithGoogle(): Promise<GoogleSignInResult> {
    if (!this.auth) {
      return { success: false, error: 'Firebase not initialized', errorCode: 'not-initialized' };
    }

    try {
      const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;
      if (!clientId) {
        throw new Error(
          'Google OAuth Client ID not configured. Set VITE_GOOGLE_OAUTH_CLIENT_ID in .env'
        );
      }

      // Generate PKCE code verifier and challenge
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);

      // Generate state for CSRF protection
      const state = generateState();

      // Build redirect URI (must match Google Cloud Console configuration)
      const redirectUri = 'auraos://auth-callback';

      // Store pending OAuth state before opening browser
      storePendingOAuth({
        codeVerifier,
        state,
        redirectUri,
        clientId,
        timestamp: Date.now(),
      });

      // Build Google OAuth URL with PKCE parameters
      const scope = 'openid email profile';
      const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleAuthUrl.searchParams.set('client_id', clientId);
      googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
      googleAuthUrl.searchParams.set('response_type', 'code');
      googleAuthUrl.searchParams.set('scope', scope);
      googleAuthUrl.searchParams.set('access_type', 'offline');
      googleAuthUrl.searchParams.set('prompt', 'select_account');
      googleAuthUrl.searchParams.set('state', state);
      googleAuthUrl.searchParams.set('code_challenge', codeChallenge);
      googleAuthUrl.searchParams.set('code_challenge_method', 'S256');

      // Open system browser for Google OAuth
      await shellOpen(googleAuthUrl.toString());

      return { success: true };
    } catch (error) {
      clearPendingOAuth();
      const authError = this.handleAuthError(error, 'google-signin');
      return {
        success: false,
        error: authError.error,
        errorCode: authError.errorCode,
      };
    }
  }

  async handleRedirectResult(_code: string, _state: string): Promise<GoogleSignInResult> {
    // Deprecated: use exchangeGoogleCode instead
    return this.exchangeGoogleCode(_code, _state);
  }

  /**
   * Exchange a Google authorization code for an ID token and complete Firebase authentication.
   * Called by AuthContext after receiving the deep-link callback.
   *
   * Validates the state parameter against the stored pending OAuth state,
   * retrieves the PKCE code verifier, and exchanges the authorization code
   * (with code_verifier) for an ID token via Google's token endpoint.
   */
  async exchangeGoogleCode(
    authorizationCode: string,
    state: string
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

      // Exchange authorization code for ID token via Google's token endpoint
      // Includes code_verifier as required by PKCE (RFC 7636 section 4.5)
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: authorizationCode,
          client_id: clientId,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        }),
      });

      if (!tokenResponse.ok) {
        const errorBody = await tokenResponse.text();
        throw new Error(`Token exchange failed: ${tokenResponse.status} ${errorBody}`);
      }

      const tokenData = await tokenResponse.json();
      const idToken = tokenData.id_token;

      if (!idToken) {
        throw new Error('No ID token in token response');
      }

      // Verify the ID token audience matches our client ID (basic validation)
      try {
        const payload = JSON.parse(atob(idToken.split('.')[1]));
        if (payload.aud !== clientId) {
          console.warn(
            '[FirebaseAuthProvider] ID token audience mismatch: expected',
            clientId,
            'got',
            payload.aud
          );
        }
        if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
          console.warn(
            '[FirebaseAuthProvider] Unexpected ID token issuer:',
            payload.iss
          );
        }
      } catch {
        // Token payload parsing failed - Firebase will reject it anyway
        console.warn('[FirebaseAuthProvider] Could not parse ID token payload');
      }

      // Exchange Google ID token for Firebase credential
      const googleCredential = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(this.auth, googleCredential);

      const profile = firebaseUserToProfile(result.user);
      await this.createUserProfile(profile);

      return {
        success: true,
        user: profile,
        credential: {
          accessToken: tokenData.access_token ?? '',
          idToken: idToken,
        },
      };
    } catch (error) {
      const authError = this.handleAuthError(error, 'google-signin');
      return {
        success: false,
        error: authError.error,
        errorCode: authError.errorCode,
      };
    }
  }

  /**
   * Sign in as a guest user.
   * Does NOT create a Firebase user or authenticate with Firebase.
   * Sets auth state to Authenticated with no user profile (guest mode).
   * Works independently of Firebase configuration.
   */
  async signInAsGuest(): Promise<AuthResult> {
    try {
      // Sign out any existing Firebase user to avoid confusion
      if (this.auth?.currentUser) {
        await firebaseSignOut(this.auth);
      }

      this.currentUser = null;
      this.authState = AuthState.Authenticated;
      this.notifyListeners();

      return { success: true };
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
    return this.authState === AuthState.Authenticated && this.currentUser !== null;
  }

  async updateProfile(data: Partial<UserProfile>): Promise<AuthResult> {
    if (!this.auth?.currentUser) {
      return { success: false, error: 'No authenticated user', errorCode: 'no-user' };
    }

    try {
      if (data.displayName !== undefined || data.photoURL !== undefined) {
        await firebaseUpdateProfile(this.auth.currentUser, {
          displayName: data.displayName ?? this.auth.currentUser.displayName,
          photoURL: data.photoURL ?? this.auth.currentUser.photoURL,
        });
      }

      if (this.db) {
        const userRef = doc(this.db, 'users', this.auth.currentUser.uid);
        await updateDoc(userRef, {
          ...data,
          updatedAt: serverTimestamp(),
        });
      }

      if (this.currentUser) {
        this.currentUser = { ...this.currentUser, ...data };
        this.notifyListeners();
      }

      return { success: true, user: this.currentUser ?? undefined };
    } catch (error) {
      console.error('[FirebaseAuthProvider] Profile update failed:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to update profile',
        errorCode: 'profile-update-failed'
      };
    }
  }

  getCloudDataProvider(): CloudDataProvider | null {
    return this.db ? new FirebaseCloudDataProviderImpl(this.db) : null;
  }

  private async createUserProfile(profile: UserProfile): Promise<void> {
    if (!this.db) return;
    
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
        await updateDoc(userRef, {
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      console.error('[FirebaseAuthProvider] Failed to create/update user profile:', error);
    }
  }

  private handleAuthError(error: unknown, context: string): AuthResult {
    if (error instanceof Error) {
      const firebaseError = error as { code?: string; message?: string };
      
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

      const mapped = errorMap[firebaseError.code ?? ''];
      if (mapped) {
        return { success: false, error: mapped.message, errorCode: mapped.code };
      }

      return { 
        success: false, 
        error: firebaseError.message ?? `${context} failed`, 
        errorCode: firebaseError.code ?? 'unknown-error' 
      };
    }
    
    return { success: false, error: `${context} failed`, errorCode: 'unknown-error' };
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
  async exchangeGoogleCode(_code: string, _state: string): Promise<GoogleSignInResult> {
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
import { UserProfile } from './firebase';

/**
 * Authentication state enum
 */
export enum AuthState {
  Initializing = 'initializing',
  Unauthenticated = 'unauthenticated',
  Authenticated = 'authenticated',
  SessionExpired = 'session_expired',
  Offline = 'offline',
  Error = 'error',
}

/**
 * Authentication result
 */
export interface AuthResult {
  success: boolean;
  user?: UserProfile;
  error?: string;
  errorCode?: string;
}

/**
 * Registration data
 */
export interface RegistrationData {
  email: string;
  password: string;
  confirmPassword: string;
  displayName?: string;
}

/**
 * Login data
 */
export interface LoginData {
  email: string;
  password: string;
}

/**
 * Password reset data
 */
export interface PasswordResetData {
  email: string;
}

/**
 * Google Sign-In result
 */
export interface GoogleSignInResult {
  success: boolean;
  user?: UserProfile;
  error?: string;
  errorCode?: string;
  // OAuth details for debugging
  credential?: {
    accessToken: string;
    idToken: string;
  };
  // Indicates the OAuth flow was initiated and is waiting for callback
  pending?: boolean;
}

/**
 * OAuth callback result from the Tauri callback server
 */
export interface OAuthCallbackResult {
  code: string | null;
  state: string | null;
  error: string | null;
  error_description: string | null;
}

/**
 * Authentication provider interface
 * Allows swapping Firebase for another provider in the future
 */
export interface AuthProvider {
  // Initialization
  initialize(): Promise<void>;
  
  // State
  getCurrentUser(): UserProfile | null;
  getAuthState(): AuthState;
  onAuthStateChanged(callback: (state: AuthState, user: UserProfile | null) => void): () => void;
  
  // Email/Password Authentication
  register(data: RegistrationData): Promise<AuthResult>;
  login(data: LoginData): Promise<AuthResult>;
  logout(): Promise<void>;
  sendPasswordResetEmail(data: PasswordResetData): Promise<AuthResult>;
  
  // Google Sign-In
  signInWithGoogle(): Promise<GoogleSignInResult>;
  exchangeGoogleCode(code: string, state: string, attemptId: number): Promise<GoogleSignInResult>;
  
  // Guest mode
  signInAsGuest(): Promise<AuthResult>;
  
  // Session management
  refreshSession(): Promise<void>;
  isSessionValid(): boolean;
  
  // Profile
  updateProfile(data: Partial<UserProfile>): Promise<AuthResult>;
  
  // Cloud data provider
  getCloudDataProvider(): CloudDataProvider | null;
}

/**
 * Cloud data provider interface
 * Abstracts Firestore operations for user profiles, groups, etc.
 */
export interface CloudDataProvider {
  // User profiles
  getUserProfile(uid: string): Promise<UserProfile | null>;
  createUserProfile(profile: UserProfile): Promise<void>;
  updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void>;
  
  // Groups (for future implementation)
  // createGroup(group: GroupData): Promise<string>;
  // getGroup(groupId: string): Promise<GroupData | null>;
  // updateGroup(groupId: string, data: Partial<GroupData>): Promise<void>;
  // deleteGroup(groupId: string): Promise<void>;
  
  // Group membership
  // getGroupMembers(groupId: string): Promise<GroupMember[]>;
  // inviteMember(groupId: string, email: string, role: string): Promise<void>;
  // acceptInvitation(invitationId: string): Promise<void>;
  // revokeInvitation(invitationId: string): Promise<void>;
  
  // Real-time listeners
  // onUserProfileChanged(uid: string, callback: (profile: UserProfile | null) => void): () => void;
}

/**
 * Default unauthenticated provider (local-only mode)
 */
export class LocalOnlyAuthProvider implements AuthProvider {
  private state: AuthState = AuthState.Unauthenticated;
  private user: UserProfile | null = null;
  private listeners: Array<(state: AuthState, user: UserProfile | null) => void> = [];

  async initialize(): Promise<void> {
    this.state = AuthState.Unauthenticated;
  }

  getCurrentUser(): UserProfile | null {
    return this.user;
  }

  getAuthState(): AuthState {
    return this.state;
  }

  onAuthStateChanged(callback: (state: AuthState, user: UserProfile | null) => void): () => void {
    this.listeners.push(callback);
    // Call immediately with current state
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
    this.user = null;
    this.state = AuthState.Unauthenticated;
    this.notifyListeners();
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
    // In local-only mode, create a pseudo-anonymous user profile
    this.state = AuthState.Authenticated;
    this.user = {
      uid: `local-guest-${Date.now()}`,
      email: null,
      displayName: 'Guest',
      photoURL: null,
      emailVerified: false,
      providerId: 'anonymous',
      isAnonymous: true,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
    };
    this.notifyListeners();
    return { success: true, user: this.user };
  }

  async refreshSession(): Promise<void> {
    // No-op in local-only mode
  }

  isSessionValid(): boolean {
    // Guest users have state === Authenticated but user === null
    return this.state === AuthState.Authenticated && 
           (this.user !== null || this.isGuestMode());
  }

  private isGuestMode(): boolean {
    return this.state === AuthState.Authenticated && this.user?.isAnonymous === true;
  }

  async updateProfile(_data: Partial<UserProfile>): Promise<AuthResult> {
    return { success: false, error: 'Profile update not available in local-only mode', errorCode: 'local-only' };
  }

  getCloudDataProvider(): CloudDataProvider | null {
    return null;
  }
  
  private notifyListeners(): void {
    this.listeners.forEach(cb => cb(this.state, this.user));
  }
}

/**
 * Factory function to create appropriate auth provider
 */
export async function createAuthProvider(): Promise<AuthProvider> {
  // Check if Firebase is configured
  let isFirebaseConfigured = false;
  try {
    const { isFirebaseConfigured: configured } = await import('./firebase');
    isFirebaseConfigured = configured();
  } catch {
    // Firebase module failed to load - fall back to local-only auth
    console.warn('[AuthProvider] Firebase module failed to load, using local-only auth');
  }
  if (isFirebaseConfigured) {
    try {
      const { FirebaseAuthProviderImpl } = await import('./firebaseAuthProvider');
      return new FirebaseAuthProviderImpl();
    } catch {
      // Firebase auth provider failed to load - fall back to local-only auth
      console.warn('[AuthProvider] Firebase auth provider failed to load, using local-only auth');
    }
  }
  return new LocalOnlyAuthProvider();
}

// Export types
export type { UserProfile } from './firebase';
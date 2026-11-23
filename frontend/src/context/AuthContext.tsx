import { createContext, useContext, useEffect, useState, useCallback, ReactNode, useRef } from 'react';
import { 
  AuthState, 
  AuthResult, 
  RegistrationData, 
  LoginData, 
  PasswordResetData, 
  GoogleSignInResult, 
  UserProfile, 
  CloudDataProvider,
  createAuthProvider,
} from '../services/authProvider';
import type { AuthProvider } from '../services/authProvider';
import { invoke } from '@tauri-apps/api/core';

interface AuthContextType {
  authState: AuthState;
  user: UserProfile | null;
  isGuest: boolean;
  cloudDataProvider: CloudDataProvider | null;
  isInitialized: boolean;
  initializationError: string | null;
  googleSignInPending: boolean;
  
  // Actions
  register: (data: RegistrationData) => Promise<AuthResult>;
  login: (data: LoginData) => Promise<AuthResult>;
  signInAsGuest: () => Promise<AuthResult>;
  logout: () => Promise<void>;
  sendPasswordResetEmail: (data: PasswordResetData) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<GoogleSignInResult>;
  cancelGoogleSignIn: () => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<AuthResult>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(AuthState.Initializing);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cloudDataProvider, setCloudDataProvider] = useState<CloudDataProvider | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [initializationError, setInitializationError] = useState<string | null>(null);
  const [googleSignInPending, setGoogleSignInPending] = useState(false);
  
  // Derived state - guest is determined by Firebase user's isAnonymous property
  const isGuest = user?.isAnonymous ?? false;
  
  // Use a ref to hold the latest provider reference, avoiding stale closures
  // in useCallback functions with empty dependency arrays.
  const authProviderRef = useRef<AuthProvider | null>(null);

  useEffect(() => {
    let mounted = true;
    
    const init = async () => {
      try {
        const provider = await createAuthProvider();
        if (!mounted) return;
        
        // Store provider in ref so callbacks always see the latest instance
        authProviderRef.current = provider;
        
        await provider.initialize();
        
        if (!mounted) return;
        
        // Set up auth state listener FIRST - this is critical for auth to work
        const unsubscribe = authProviderRef.current?.onAuthStateChanged((state, currentUser) => {
          if (!mounted) return;
          setAuthState(state);
          setUser(currentUser);
        });
        
        const provider2 = authProviderRef.current?.getCloudDataProvider();
        setCloudDataProvider(provider2 ?? null);
        
        if (!mounted) return;
        
        setIsInitialized(true);
        
        return () => {
          unsubscribe?.();
        };
      } catch (error) {
        if (!mounted) return;
        console.error('[AuthContext] Initialization failed:', error);
        setInitializationError(error instanceof Error ? error.message : 'Failed to initialize authentication');
        setIsInitialized(true);
      }
    };
    
    init();
    
    return () => {
      mounted = false;
    };
  }, []);

  const register = useCallback(async (data: RegistrationData): Promise<AuthResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.register(data);
  }, []);

  const login = useCallback(async (data: LoginData): Promise<AuthResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.login(data);
  }, []);

  const signInAsGuest = useCallback(async (): Promise<AuthResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.signInAsGuest();
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const provider = authProviderRef.current;
    if (!provider) return;
    
    try {
      await provider.logout();
    } catch (error) {
      console.error('[AuthContext] Logout failed:', error);
      // Even if provider logout fails, clear local state to ensure user can't access authenticated pages
      // This handles cases where Firebase signOut succeeds but onAuthStateChanged doesn't fire
    } finally {
      // Always clear local state to return to login screen
      setAuthState(AuthState.Unauthenticated);
      setUser(null);
    }
  }, []);

  const sendPasswordResetEmail = useCallback(async (data: PasswordResetData): Promise<AuthResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.sendPasswordResetEmail(data);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<GoogleSignInResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    setGoogleSignInPending(true);
    try {
      const result = await provider.signInWithGoogle();
      return result;
    } finally {
      // Always reset pending state when the flow completes (success or failure)
      // The auth state listener will handle navigation on success
      setGoogleSignInPending(false);
    }
  }, []);

  const cancelGoogleSignIn = useCallback(async (): Promise<void> => {
    // Stop the callback server on the backend
    try {
      await invoke('stop_google_oauth_callback');
    } catch (error) {
      console.warn('[AuthContext] Failed to stop OAuth callback server:', error);
    }
    // Clear any pending OAuth state
    const { clearPendingOAuth } = await import('../services/oauth-pkce');
    clearPendingOAuth();
    // Reset pending state
    setGoogleSignInPending(false);
  }, []);

  

  const updateProfile = useCallback(async (data: Partial<UserProfile>): Promise<AuthResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.updateProfile(data);
  }, []);

  const refreshSession = useCallback(async (): Promise<void> => {
    const provider = authProviderRef.current;
    if (!provider) return;
    await provider.refreshSession();
  }, []);

  return (
    <AuthContext.Provider value={{
      authState,
      user,
      isGuest,
      cloudDataProvider,
      isInitialized,
      initializationError,
      googleSignInPending,
      register,
      login,
      signInAsGuest,
      logout,
      sendPasswordResetEmail,
      signInWithGoogle,
      cancelGoogleSignIn,
      updateProfile,
      refreshSession,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function useAuthState(): AuthState {
  const { authState } = useAuth();
  return authState;
}

export function useCurrentUser(): UserProfile | null {
  const { user } = useAuth();
  return user;
}

export function useIsAuthenticated(): boolean {
  const { authState } = useAuth();
  return authState === AuthState.Authenticated;
}

export function useIsAuthInitialized(): boolean {
  const { isInitialized } = useAuth();
  return isInitialized;
}

export function useIsGuest(): boolean {
  const { user } = useAuth();
  return user?.isAnonymous ?? false;
}

export function useInitializationError(): string | null {
  const { initializationError } = useAuth();
  return initializationError;
}

export function useGoogleSignInPending(): boolean {
  const { googleSignInPending } = useAuth();
  return googleSignInPending;
}

export function useCancelGoogleSignIn(): () => Promise<void> {
  const { cancelGoogleSignIn } = useAuth();
  return cancelGoogleSignIn;
}

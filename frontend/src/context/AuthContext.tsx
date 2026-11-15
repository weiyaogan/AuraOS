import { createContext, useContext, useEffect, useState, useCallback, ReactNode, useRef } from 'react';
import { onOpenUrl } from '@tauri-apps/plugin-deep-link';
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

interface AuthContextType {
  authState: AuthState;
  user: UserProfile | null;
  isGuest: boolean;
  cloudDataProvider: CloudDataProvider | null;
  isInitialized: boolean;
  initializationError: string | null;
  
  // Actions
  register: (data: RegistrationData) => Promise<AuthResult>;
  login: (data: LoginData) => Promise<AuthResult>;
  signInAsGuest: () => Promise<AuthResult>;
  logout: () => Promise<void>;
  sendPasswordResetEmail: (data: PasswordResetData) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<GoogleSignInResult>;
  handleGoogleRedirect: (code: string, state: string) => Promise<GoogleSignInResult>;
  updateProfile: (data: Partial<UserProfile>) => Promise<AuthResult>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(AuthState.Initializing);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [cloudDataProvider, setCloudDataProvider] = useState<CloudDataProvider | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [initializationError, setInitializationError] = useState<string | null>(null);
  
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
        
        // Check for redirect result from Google Sign-In (desktop OAuth flow)
        // When the app is launched via deep-link (auraos://auth-callback?code=...),
        // getCurrent() returns the URL that launched the app
        const { getCurrent } = await import('@tauri-apps/plugin-deep-link');
        const urls = await getCurrent();
        if (urls && urls.length > 0) {
          const url = urls[0];
          console.log('[AuthContext] App launched via deep-link:', url);
          try {
            const urlObj = new URL(url);
            const code = urlObj.searchParams.get('code');
            const error = urlObj.searchParams.get('error');
            const urlState = urlObj.searchParams.get('state') ?? '';
            
            if (code) {
              console.log('[AuthContext] Authorization code received from launch URL');
              const result = await authProviderRef.current?.exchangeGoogleCode(code, urlState);
              if (result?.success) {
                console.log('[AuthContext] Google Sign-In redirect successful');
              } else if (result?.errorCode !== 'no-redirect-result') {
                console.error('[AuthContext] Google Sign-In redirect failed:', result?.error);
              }
            } else if (error) {
              console.error('[AuthContext] OAuth error:', error);
            }
          } catch (err) {
            console.error('[AuthContext] Error parsing launch URL:', err);
          }
        }
        
        if (!mounted) return;
        
        // Listen for deep-link callbacks while app is running
        // This handles Google OAuth redirect when app is already running
        const unlisten = await onOpenUrl((urls) => {
          if (!mounted) return;
          urls.forEach((url) => {
            console.log('[AuthContext] Deep-link received:', url);
            try {
              const urlObj = new URL(url);
              const code = urlObj.searchParams.get('code');
              const error = urlObj.searchParams.get('error');
              const urlState = urlObj.searchParams.get('state') ?? '';
              
              if (code) {
                console.log('[AuthContext] Authorization code received via deep-link');
                authProviderRef.current?.exchangeGoogleCode(code, urlState).then((result) => {
                  if (result.success) {
                    console.log('[AuthContext] Google Sign-In redirect successful');
                  } else {
                    console.error('[AuthContext] Google Sign-In redirect failed:', result.error);
                  }
                }).catch((err) => {
                  console.error('[AuthContext] Error handling redirect:', err);
                });
              } else if (error) {
                console.error('[AuthContext] OAuth error:', error);
              }
            } catch (err) {
              console.error('[AuthContext] Error parsing deep-link URL:', err);
            }
          });
        });
        
        if (!mounted) return;
        
        const unsubscribe = authProviderRef.current?.onAuthStateChanged((state, currentUser) => {
          if (!mounted) return;
          setAuthState(state);
          setUser(currentUser);
          setIsGuest(state === AuthState.Authenticated && currentUser === null);
        });
        
        const provider2 = authProviderRef.current?.getCloudDataProvider();
        setCloudDataProvider(provider2 ?? null);
        
        setIsInitialized(true);
        
        return () => {
          unsubscribe?.();
          unlisten();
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
    await provider.logout();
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
    return provider.signInWithGoogle();
  }, []);

  const handleGoogleRedirect = useCallback(async (code: string, state: string): Promise<GoogleSignInResult> => {
    const provider = authProviderRef.current;
    if (!provider) {
      return { success: false, error: 'Authentication provider not initialized', errorCode: 'not-initialized' };
    }
    return provider.exchangeGoogleCode(code, state);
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
      register,
      login,
      signInAsGuest,
      logout,
      sendPasswordResetEmail,
      signInWithGoogle,
      handleGoogleRedirect,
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
  const { isGuest } = useAuth();
  return isGuest;
}

export function useInitializationError(): string | null {
  const { initializationError } = useAuth();
  return initializationError;
}

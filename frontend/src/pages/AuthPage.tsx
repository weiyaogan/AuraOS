import { PageTransition } from '../components/PageTransition';
import { useState, FormEvent, ChangeEvent, useCallback, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import { useIsAuthInitialized, useInitializationError, useGoogleSignInPending } from '../context/AuthContext';
import { GoogleSignInModal, GoogleSignInModalProps } from '../components/GoogleSignInModal';

interface AuthFormProps {
  mode: 'login' | 'register';
  onSwitchMode: () => void;
}

type ResetFlow = 'idle' | 'sent' | 'error';

export function AuthForm({ mode, onSwitchMode }: AuthFormProps) {
  const { register, login, signInWithGoogle, signInAsGuest, sendPasswordResetEmail, cancelGoogleSignIn } = useAuth();
  const { navigate } = useNavigation();
  const isInitialized = useIsAuthInitialized();
  const initError = useInitializationError();
  const googleSignInPending = useGoogleSignInPending();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [resetFlow, setResetFlow] = useState<ResetFlow>('idle');
  const [resetError, setResetError] = useState<string | null>(null);
  
  // Google Sign-In Modal state
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleModalStage, setGoogleModalStage] = useState<GoogleSignInModalProps['stage']>('opening-browser');
  const [googleModalError, setGoogleModalError] = useState<string | null>(null);

  const validateEmail = (email: string): boolean => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const validatePassword = (password: string): string | null => {
    if (password.length < 8) return 'Password must be at least 8 characters';
    return null;
  };

  const validateConfirmPassword = (pwd: string, confirmPwd: string): string | null => {
    if (!confirmPwd || !confirmPwd.trim()) return 'Please confirm your password';
    if (pwd !== confirmPwd) return 'Passwords do not match. Please check both fields.';
    return null;
  };

  // Reset form state when switching between login and register
  useEffect(() => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setResetError(null);
    setResetFlow('idle');
  }, [mode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isInitialized) {
      setError('Authentication is still initializing. Please wait.');
      return;
    }

    if (!validateEmail(email)) {
      setError('Please enter a valid email address');
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (mode === 'register') {
      const confirmError = validateConfirmPassword(password, confirmPassword);
      if (confirmError) {
        setError(confirmError);
        return;
      }
    }

    setIsLoading(true);

    try {
      if (mode === 'register') {
        const result = await register({ email, password, confirmPassword });
        if (result.success) {
          // Registration successful - user will be auto-logged in via auth state change
          // The profile creation and email verification are handled by the provider
        } else {
          setError(result.error || 'Registration failed');
        }
      } else {
        const result = await login({ email, password });
        if (result.success) {
          // Navigation will happen via auth state change in App.tsx
          // No need to navigate here - let the auth state drive the UI
        } else {
          setError(result.error || 'Login failed');
        }
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = useCallback(async () => {
    console.log('[AUTH_PAGE] handleGoogleSignIn called');
    setError(null);
    setGoogleModalError(null);

    if (!isInitialized) {
      setError('Authentication is still initializing. Please wait.');
      return;
    }

    console.log('[AUTH_PAGE] Opening Google Sign-In modal');
    setGoogleModalOpen(true);
    setGoogleModalStage('opening-browser');

    try {
      // Stage 1: Opening browser
      setGoogleModalStage('opening-browser');
      
      // The provider will open the browser and wait for callback
      console.log('[AUTH_PAGE] Calling signInWithGoogle');
      const result = await signInWithGoogle();
      console.log('[AUTH_PAGE] signInWithGoogle returned:', result);
      
      // Stage 2: Waiting for callback (handled by provider internally)
      setGoogleModalStage('waiting-for-callback');
      
      // Stage 3: Exchanging token (handled by provider internally)
      setGoogleModalStage('exchanging-token');
      
      // Stage 4: Completing sign-in
      setGoogleModalStage('completing-signin');
      
      if (result.success) {
        // Success - modal will close automatically via auth state change
        // Give a moment for the user to see the completing stage
        await new Promise(resolve => setTimeout(resolve, 500));
        setGoogleModalOpen(false);
      } else {
        setGoogleModalStage('error');
        setGoogleModalError(result.error || 'Google Sign-In failed');
      }
    } catch (err) {
      setGoogleModalStage('error');
      setGoogleModalError('Google Sign-In failed. Please try again.');
    }
  }, [isInitialized, signInWithGoogle]);

  const handleGoogleModalCancel = useCallback(async () => {
    // Cancel the sign-in flow
    await cancelGoogleSignIn();
    setGoogleModalStage('cancelled');
    await new Promise(resolve => setTimeout(resolve, 300));
    setGoogleModalOpen(false);
    setGoogleModalError(null);
  }, [cancelGoogleSignIn]);

  const handleGoogleModalRetry = useCallback(() => {
    setGoogleModalError(null);
    setGoogleModalStage('opening-browser');
    handleGoogleSignIn();
  }, [handleGoogleSignIn]);

  const handleGuestSignIn = async () => {
    setError(null);

    // Guest mode works without Firebase initialization
    setIsLoading(true);

    try {
      const result = await signInAsGuest();
      if (result.success) {
        navigate('home');
      } else {
        setError(result.error || 'Failed to sign in as guest');
      }
    } catch (err) {
      setError('Failed to sign in as guest. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetFlow('idle');

    if (!isInitialized) {
      setResetError('Authentication is still initializing. Please wait.');
      return;
    }

    if (!validateEmail(email)) {
      setResetError('Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      const result = await sendPasswordResetEmail({ email });
      if (result.success) {
        setResetFlow('sent');
      } else {
        setResetError(result.error || 'Password reset failed');
      }
    } catch (err) {
      setResetError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'email') setEmail(value.trim());
    else if (name === 'password') setPassword(value);
    else if (name === 'confirmPassword') setConfirmPassword(value);
    if (error) setError(null);
    if (resetError) setResetError(null);
  };

  const handlePasswordVisibilityToggle = () => {
    setShowPassword(prev => !prev);
  };

  const isDisabled = isLoading || googleSignInPending;

  return (
    <div className="shell" aria-label="AuraOS sign-in page">
      <header className="brand">
        <div className="brand-left">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
              <circle cx="12" cy="12" r="3.1"/>
              <ellipse cx="12" cy="12" rx="9" ry="5.1" transform="rotate(-34 12 12)"/>
              <circle cx="18.9" cy="6.2" r="1.15" fill="currentColor" stroke="none"/>
            </svg>
          </div>
          <div>
            <p className="brand-name">AuraOS</p>
            <p className="brand-tagline">Your computer, thoughtfully connected.</p>
          </div>
        </div>
        <span className="desktop-pill">DESKTOP</span>
      </header>

      <section className="auth-form">
        <p className="eyebrow">WELCOME BACK</p>
        <h1 className="page-title">A little more control.</h1>
        <p className="intro">Sign in to continue with AuraOS.</p>

        <form onSubmit={handleSubmit} aria-label="Sign in">
          <div className="field">
            <div className="field-top">
              <label htmlFor="email">Email address</label>
            </div>
            <input
              className="input"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={handleInputChange}
              placeholder="you@example.com"
              disabled={isDisabled}
              required
            />
          </div>

          <div className="field">
            <div className="field-top">
              <label htmlFor="password">Password</label>
              {mode === 'login' && (
                <button
                  type="button"
                  className="forgot"
                  onClick={handleForgotPassword}
                  disabled={isDisabled}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="password-wrap">
              <input
                className="input"
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={handleInputChange}
                placeholder="Enter your password"
                disabled={isDisabled}
                required
                minLength={8}
              />
              <button
                type="button"
                className="eye-toggle"
                onClick={handlePasswordVisibilityToggle}
                disabled={isDisabled}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div className="field">
              <div className="field-top">
                <label htmlFor="confirmPassword">Confirm password</label>
              </div>
              <div className="password-wrap">
                <input
                  className="input"
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={handleInputChange}
                  placeholder="Confirm your password"
                  disabled={isDisabled}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  className="eye-toggle"
                  onClick={handlePasswordVisibilityToggle}
                  disabled={isDisabled}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                    </svg>
                  )}
                </button>
              </div>
            </div>
          )}

          {resetFlow === 'sent' && (
            <div className="reset-success" role="status" aria-live="polite">
              A password reset link has been sent to {email}. Please check your inbox.
            </div>
          )}

          {resetError && (
            <div className="reset-error" role="alert" aria-live="assertive">
              {resetError}
            </div>
          )}

          {error && (
            <div className="auth-error" role="alert" aria-live="assertive">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="primary"
            disabled={isDisabled}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" strokeDasharray="56.55" strokeDashoffset="56.55">
                    <animate
                      attributeName="strokeDashoffset"
                      from="56.55"
                      to="0"
                      dur="1s"
                      repeatCount="indefinite"
                    />
                  </circle>
                </svg>
                {mode === 'login' ? 'Signing in...' : 'Creating account...'}
              </span>
            ) : (
              mode === 'login' ? 'Sign in' : 'Create account'
            )}
          </button>

          {!isInitialized && (
            <div className="init-message">
              {initError ? `Initialization failed: ${initError}` : 'Initializing authentication...'}
            </div>
          )}

          <div className="divider">OR</div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="google"
            disabled={isDisabled}
          >
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"/>
              <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2c6.5 2.1 13.5 2.1 20 0z"/>
              <path fill="#FBBC05" d="M12.8 27.7a12 12 0 0 1 0-7.4v-5.2H5.9a20 20 0 0 0 0 17.8l6.9-5.2Z"/>
              <path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 6 29.5 4 24 4A20 20 0 0 0 5.9 15.1l6.9 5.2c1.6-4.7 6-8.2 11.2-8.2Z"/>
            </svg>
            Continue with Google
          </button>

          <p className="signup">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button type="button" onClick={onSwitchMode} className="signup-link" disabled={isDisabled}>
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </p>

          <div className="guest-divider">
            <span>Or</span>
          </div>

          <button
            type="button"
            onClick={handleGuestSignIn}
            className="guest"
            disabled={isLoading}
          >
            Continue as Guest
          </button>
        </form>

        {resetFlow === 'sent' && (
          <div className="reset-actions">
            <button
              type="button"
              onClick={() => {
                setResetFlow('idle');
                setResetError(null);
              }}
              className="reset-back"
            >
              Back to sign in
            </button>
          </div>
        )}
      </section>

      <footer className="footer">
        <span className="motto">Sincerity is the ultimate advantage.</span>
        <nav className="footer-links" aria-label="Footer links">
          <span className="footer-link disabled">Privacy</span>
          <span className="footer-link disabled">Terms</span>
        </nav>
      </footer>
    {/* Google Sign-In Modal */}
    <GoogleSignInModal
      isOpen={googleModalOpen}
      onCancel={handleGoogleModalCancel}
      onRetry={handleGoogleModalRetry}
      error={googleModalError}
      stage={googleModalStage}
    />
  </div>
  );
}

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="w-full">
        <AuthForm
          mode={mode}
          onSwitchMode={() => setMode(mode === 'login' ? 'register' : 'login')}
        />
      </div>
    </PageTransition>
  );
}

export function RegisterPage() {
  return <LoginPage />;
}

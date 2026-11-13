import { PageTransition } from '../components/PageTransition';
import { useState, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';

interface AuthFormProps {
  mode: 'login' | 'register';
  onSwitchMode: () => void;
}

export function AuthForm({ mode, onSwitchMode }: AuthFormProps) {
  const { register, login, signInWithGoogle } = useAuth();
  const { navigate } = useNavigation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const validateEmail = (email: string): boolean => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const validatePassword = (password: string): string | null => {
    if (password.length < 8) return 'Password must be at least 8 characters';
    if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter';
    if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter';
    if (!/[0-9]/.test(password)) return 'Password must contain at least one number';
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateEmail(email)) {
      setError('Please enter a valid email address');
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsLoading(true);

    try {
      let result;
      if (mode === 'register') {
        result = await register({ email, password, confirmPassword });
        if (result.success) {
          // Registration successful - user will be auto-logged in via auth state change
        } else {
          setError(result.error || 'Registration failed');
        }
      } else {
        result = await login({ email, password });
        if (result.success) {
          navigate('home');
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

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsLoading(true);

    try {
      // signInWithGoogle opens the system browser for Google OAuth
      // The redirect comes back via auraos://auth-callback deep-link
      // AuthContext handles the result via handleGoogleRedirect
      await signInWithGoogle();
    } catch (err) {
      setError('Google Sign-In failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'email') setEmail(value);
    else if (name === 'password') setPassword(value);
    else if (name === 'confirmPassword') setConfirmPassword(value);
    if (error) setError(null);
  };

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

      <section className="card">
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
              disabled={isLoading}
              required
            />
          </div>

          <div className="field">
            <div className="field-top">
              <label htmlFor="password">Password</label>
              <a className="forgot" href="#" onClick={(e) => e.preventDefault()}>
                Forgot password?
              </a>
            </div>
            <div className="password-wrap">
              <input
                className="input"
                id="password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={handleInputChange}
                placeholder="Enter your password"
                disabled={isLoading}
                required
                minLength={8}
              />
            </div>
          </div>

          <button
            type="submit"
            className="primary"
            disabled={isLoading}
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
                Signing in...
              </span>
            ) : (
              mode === 'login' ? 'Sign in' : 'Create account'
            )}
          </button>

          <div className="divider">OR</div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="google"
            disabled={isLoading}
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
            <button type="button" onClick={onSwitchMode} className="signup-link">
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </form>
      </section>

      <footer className="footer">
        <span className="motto">真诚才是必杀技</span>
        <nav className="footer-links" aria-label="Footer links">
          <a href="#" onClick={(e) => e.preventDefault()}>Privacy</a>
          <a href="#" onClick={(e) => e.preventDefault()}>Terms</a>
        </nav>
      </footer>
    </div>
  );
}

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex items-center justify-center p-6 bg-[#E9EEE8]">
        <div className="w-full max-w-[430px]">
          <AuthForm
            mode={mode}
            onSwitchMode={() => setMode(mode === 'login' ? 'register' : 'login')}
          />
        </div>
      </div>
    </PageTransition>
  );
}

export function RegisterPage() {
  return <LoginPage />;
}
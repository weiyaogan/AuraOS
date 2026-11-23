import { X, Loader2, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { FocusTrap } from './FocusTrap';

export interface GoogleSignInModalProps {
  isOpen: boolean;
  onCancel: () => void;
  onRetry: () => void;
  error?: string | null;
  stage: 'opening-browser' | 'waiting-for-callback' | 'exchanging-token' | 'completing-signin' | 'error' | 'cancelled';
}

const STAGE_MESSAGES: Record<GoogleSignInModalProps['stage'], { title: string; message: string }> = {
  'opening-browser': {
    title: 'Opening Google Sign-In',
    message: 'Redirecting to Google in your system browser...',
  },
  'waiting-for-callback': {
    title: 'Waiting for Google Sign-In',
    message: 'Please complete sign-in in the browser window. This window will close automatically when done.',
  },
  'exchanging-token': {
    title: 'Verifying Credentials',
    message: 'Exchanging authorization code for secure tokens...',
  },
  'completing-signin': {
    title: 'Completing Sign-In',
    message: 'Finalizing your AuraOS session...',
  },
  'error': {
    title: 'Sign-In Failed',
    message: 'Something went wrong. Please try again.',
  },
  'cancelled': {
    title: 'Sign-In Cancelled',
    message: 'Google sign-in was cancelled. You can try again when ready.',
  },
};

export function GoogleSignInModal({ isOpen, onCancel, onRetry, error, stage }: GoogleSignInModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement as HTMLElement;
      document.body.style.overflow = 'hidden';
      // Focus the modal for accessibility
      setTimeout(() => modalRef.current?.focus(), 0);
    } else {
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const { title, message } = STAGE_MESSAGES[stage];
  const isErrorStage = stage === 'error';
  const isCancelledStage = stage === 'cancelled';
  const isLoading = !isErrorStage && !isCancelledStage;

  return (
    <FocusTrap active={true} onEscape={onCancel}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="google-signin-modal-title"
        aria-describedby="google-signin-modal-message"
      >
        <div
          ref={modalRef}
          tabIndex={-1}
          className="relative w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden animate-slide-up"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-neutral-200 bg-neutral-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-primary-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </div>
              <h3 id="google-signin-modal-title" className="text-lg font-semibold text-neutral-900">Google Sign-In</h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={!isLoading}
              className="p-2 rounded-lg text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Cancel Google sign-in"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-4">
            {/* Status indicator */}
            <div className="flex items-center justify-center gap-3">
              {isLoading ? (
                <div className="relative">
                  <Loader2 className="w-10 h-10 text-primary-500 animate-spin" aria-hidden="true" />
                  <span className="sr-only">Loading...</span>
                </div>
              ) : isErrorStage ? (
                <AlertCircle className="w-10 h-10 text-red-500" aria-hidden="true" />
              ) : isCancelledStage ? (
                <X className="w-10 h-10 text-neutral-500" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-10 h-10 text-green-500" aria-hidden="true" />
              )}
            </div>

            {/* Title and message */}
            <div className="text-center space-y-2">
              <h4 className={`text-lg font-semibold ${isErrorStage ? 'text-red-600' : isCancelledStage ? 'text-neutral-600' : 'text-neutral-900'}`}>
                {title}
              </h4>
              <p id="google-signin-modal-message" className="text-neutral-600">
                {error || message}
              </p>
            </div>

            {/* Browser hint */}
            {isLoading && stage === 'waiting-for-callback' && (
              <div className="flex items-center justify-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <ExternalLink className="w-5 h-5 text-blue-600 flex-shrink-0" aria-hidden="true" />
                <p className="text-sm text-blue-800">
                  Check your system browser for the Google sign-in page
                </p>
              </div>
            )}

            {/* Progress steps */}
            {isLoading && (
              <div className="space-y-3 pt-2 border-t border-neutral-100">
                {[
                  { label: 'Opening browser', stage: 'opening-browser' as const },
                  { label: 'Waiting for sign-in', stage: 'waiting-for-callback' as const },
                  { label: 'Verifying credentials', stage: 'exchanging-token' as const },
                  { label: 'Completing sign-in', stage: 'completing-signin' as const },
                ].map((step, index) => (
                  <div key={step.stage} className="flex items-center gap-3">
                    <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium transition-all ${
                      ['opening-browser', 'waiting-for-callback', 'exchanging-token', 'completing-signin'].indexOf(stage) >= index
                        ? 'bg-primary-500 text-white'
                        : 'bg-neutral-200 text-neutral-500'
                    }`}>
                      {['opening-browser', 'waiting-for-callback', 'exchanging-token', 'completing-signin'].indexOf(stage) > index ? (
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        index + 1
                      )}
                    </div>
                    <span className={`text-sm font-medium transition-colors ${
                      ['opening-browser', 'waiting-for-callback', 'exchanging-token', 'completing-signin'].indexOf(stage) >= index
                        ? 'text-neutral-900'
                        : 'text-neutral-400'
                    }`}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Error details */}
            {isErrorStage && error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 font-mono break-all">
                {error}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className={`flex items-center justify-end gap-3 p-5 border-t border-neutral-100 bg-neutral-50 ${isErrorStage || isCancelledStage ? '' : 'hidden'}`}>
            {isLoading ? (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 text-sm font-medium text-neutral-600 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 hover:border-neutral-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
              >
                Cancel
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-4 py-2 text-sm font-medium text-white bg-primary-500 rounded-lg hover:bg-primary-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
                >
                  Try Again
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 text-sm font-medium text-neutral-600 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 hover:border-neutral-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </FocusTrap>
  );
}
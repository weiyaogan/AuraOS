import { Component, ErrorInfo, ReactNode, useState, useCallback } from 'react';
import { AlertCircle, RefreshCw, Bug, X } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  resetKeys?: unknown[];
  resetOnPropsChange?: boolean;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ error, errorInfo });
    
    // Log error for debugging (in production, you might send this to an error reporting service)
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    
    // Call optional onError callback
    this.props.onError?.(error, errorInfo);
  }

  componentDidUpdate(prevProps: Readonly<Props>): void {
    if (this.state.hasError && this.props.resetOnPropsChange) {
      // Check if resetKeys changed (if provided)
      if (this.props.resetKeys) {
        const hasResetKeyChanged = this.props.resetKeys.some(
          (key, index) => key !== prevProps.resetKeys?.[index]
        );
        if (hasResetKeyChanged) {
          this.reset();
          return;
        }
      }
      
      // If no resetKeys, check if props changed
      if (prevProps.children !== this.props.children) {
        this.reset();
      }
    }
  }

  reset = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const { error, errorInfo } = this.state;
      const errorStack = errorInfo?.componentStack || error?.stack || 'No stack trace available';

      return (
        <div
          className="flex flex-col items-center justify-center h-full p-6 bg-[#f2f4ef]"
          role="alert"
        >
          <div className="max-w-md w-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#b45454]/10 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-[#b45454]" aria-hidden="true" />
            </div>
            
            <h2 className="text-xl font-semibold text-[#2e4037] mb-2">
              Something went wrong
            </h2>
            
            <p className="text-[#7d8d82] mb-4">
              This page encountered an error and couldn't load properly.
            </p>

            <details className="text-left mb-4 bg-[#e8ebe5] rounded-lg p-3 overflow-hidden">
              <summary className="cursor-pointer font-medium text-[#2e4037] select-none">
                <Bug className="w-4 h-4 inline mr-1" aria-hidden="true" />
                Error details (for debugging)
              </summary>
              <pre className="mt-2 text-[11px] text-[#7d8d82] overflow-auto max-h-48 whitespace-pre-wrap font-mono">
                {this.state.error?.message || 'Unknown error'}
              </pre>
              <pre className="mt-2 text-[10px] text-[#829087] overflow-auto max-h-48 whitespace-pre-wrap font-mono">
                {errorStack}
              </pre>
            </details>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={this.reset}
                className="flex-1 px-4 py-2.5 bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors text-sm font-medium flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Try again</span>
              </button>
              
              <button
                onClick={() => window.location.reload()}
                className="flex-1 px-4 py-2.5 border border-[#d7dfd6] text-[#2e4037] rounded-lg hover:bg-[#d7dfd6] transition-colors text-sm font-medium flex items-center justify-center gap-2"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Reload app</span>
              </button>
            </div>

            <p className="mt-4 text-[11px] text-[#829087]">
              If this problem persists, please report it with the error details above.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Helper component to wrap pages with error boundary
export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  errorBoundaryProps?: Omit<React.ComponentProps<typeof ErrorBoundary>, 'children'>
) {
  return function WrappedComponent(props: P) {
    return (
      <ErrorBoundary {...errorBoundaryProps}>
        <Component {...props} />
      </ErrorBoundary>
    );
  };
}

// Hook for async error handling in components
export function useAsyncErrorHandler() {
  const [error, setError] = useState<Error | null>(null);

  const handleError = useCallback((error: Error) => {
    console.error('Async error caught:', error);
    setError(error);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return { error, handleError, clearError };
}
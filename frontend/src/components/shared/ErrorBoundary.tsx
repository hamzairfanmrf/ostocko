'use client';

import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function ErrorFallback({ error }: { error: Error }) {
  const tCommon = (key: string) => {
    const fallbackTexts: Record<string, string> = {
      somethingWentWrong: 'Something went wrong',
      unexpectedErrorDesc: 'We encountered an unexpected error. Please try refreshing the page.',
      errorDetails: 'Error Details',
      refreshPage: 'Refresh Page',
    };
    return fallbackTexts[key] || key;
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-background p-6">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-destructive-subtle flex items-center justify-center mx-auto">
          <AlertTriangle size={48} className="text-destructive" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {tCommon('somethingWentWrong')}
          </h1>
          <p className="text-base text-muted-foreground">
            {tCommon('unexpectedErrorDesc')}
          </p>
          {process.env.NODE_ENV === 'development' && (
            <details className="mt-4 text-left">
              <summary className="cursor-pointer text-sm text-muted-foreground">
                {tCommon('errorDetails')}
              </summary>
              <pre className="mt-2 p-4 rounded-md overflow-auto text-xs bg-muted text-foreground">
                {error.message}
                {'\n\n'}
                {error.stack}
              </pre>
            </details>
          )}
        </div>
        <Button
          variant="primary"
          onClick={() => window.location.reload()}
        >
          {tCommon('refreshPage')}
        </Button>
      </div>
    </div>
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    import('@/lib/logger').then(({ logger }) => {
      logger.error('ErrorBoundary caught an error', {
        error: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
      });
    });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <ErrorFallback error={this.state.error!} />;
    }

    return this.props.children;
  }
}

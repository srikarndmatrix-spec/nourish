import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendly = 'Something went wrong while rendering your meal planner.';
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          friendly =
            'Your cloud database reached its daily free-tier quota. Please try again tomorrow after midnight Pacific.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'You do not have permission to perform this action. Try signing out and back in.';
        }
      }
    } catch {
      // keep default friendly message
    }

    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-lg p-6">
          <h1 className="font-display text-2xl font-medium text-ink mb-2">
            Unable to load Nourish
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed mb-5">{friendly}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md transition-colors"
          >
            Reload planner
          </button>
        </div>
      </div>
    );
  }
}

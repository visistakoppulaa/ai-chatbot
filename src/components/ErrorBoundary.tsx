import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let errorMessage = "Something went wrong. Please try refreshing the page.";
      let isFirestoreError = false;

      try {
        if (this.state.error?.message) {
          const parsed = JSON.parse(this.state.error.message);
          if (parsed.error && parsed.operationType) {
            isFirestoreError = true;
            errorMessage = `Database Error: ${parsed.error} during ${parsed.operationType} on ${parsed.path || 'unknown path'}.`;
            if (parsed.error.includes('permission')) {
              errorMessage = "You don't have permission to perform this action. Please make sure you are logged in as an administrator.";
            }
          }
        }
      } catch (e) {
        // Not a JSON error message
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-6 bg-slate-50 rounded-[2.5rem] border-2 border-dashed border-slate-200">
          <div className="text-center space-y-6 max-w-sm">
            <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-red-100">
              <AlertTriangle size={40} />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-black text-slate-900">Oops! Something broke</h2>
              <p className="text-sm text-slate-500 font-medium leading-relaxed">
                {errorMessage}
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#1a237e] text-white rounded-2xl text-sm font-black hover:bg-[#283593] transition-all shadow-lg shadow-indigo-100 active:scale-95"
            >
              <RefreshCcw size={18} />
              Refresh Application
            </button>
            {isFirestoreError && (
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-4">
                Technical details logged to console
              </p>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

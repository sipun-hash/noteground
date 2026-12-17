import React from 'react';
import { RefreshCw, Home, Compass } from 'lucide-react';

class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const msg = String(error?.message || error || '');
    const isChunkError = /dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg);
    return { hasError: true, isChunkError };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Noteground GlobalErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, isChunkError: false });
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, isChunkError: false });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      const { isChunkError } = this.state;
      return (
        <div style={{
          minHeight: '78vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1.25rem',
          fontFamily: "'Outfit', sans-serif"
        }}>
          <div style={{
            maxWidth: '450px',
            width: '100%',
            background: 'linear-gradient(180deg, #ffffff 0%, #f8faff 100%)',
            borderRadius: '28px',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            boxShadow: '0 22px 46px -18px rgba(15, 23, 42, 0.14), 0 6px 16px -8px rgba(79, 70, 229, 0.18), inset 0 1px 0 #ffffff',
            border: '1px solid rgba(79, 70, 229, 0.14)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.1rem'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              color: '#ffffff',
              width: '66px',
              height: '66px',
              borderRadius: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 14px 26px -10px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3)'
            }}>
              <Compass size={32} strokeWidth={1.9} />
            </div>

            <span style={{
              fontSize: '0.7rem',
              fontWeight: '600',
              letterSpacing: '0.02em',
              color: '#4f46e5',
              background: 'rgba(79, 70, 229, 0.09)',
              border: '1px solid rgba(79, 70, 229, 0.16)',
              padding: '0.26rem 0.72rem',
              borderRadius: '999px'
            }}>
              {isChunkError ? 'Update Available' : 'Page Unavailable'}
            </span>

            <div>
              <h2 style={{ fontSize: '1.3rem', fontWeight: '650', color: '#0f172a', margin: '0 0 0.45rem', letterSpacing: '-0.02em' }}>
                {isChunkError ? 'This Page Needs a Quick Refresh' : "Something Didn't Load Right"}
              </h2>
              <p style={{ fontSize: '0.86rem', color: '#64748b', lineHeight: '1.55', margin: 0 }}>
                {isChunkError
                  ? 'A brief connection hiccup or fresh update interrupted loading this view. Refreshing usually fixes it immediately.'
                  : 'We ran into a temporary issue loading this page. You can refresh or head back home safely.'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', width: '100%', marginTop: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  flex: 1,
                  minWidth: '135px',
                  padding: '0.78rem 1.15rem',
                  borderRadius: '999px',
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  boxShadow: '0 10px 20px -8px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                }}
              >
                <RefreshCw size={14} />
                <span>Refresh Page</span>
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                style={{
                  flex: 1,
                  minWidth: '135px',
                  padding: '0.78rem 1.15rem',
                  borderRadius: '999px',
                  background: '#f1f5f9',
                  color: '#334155',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px'
                }}
              >
                <Home size={14} />
                <span>Go Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default GlobalErrorBoundary;

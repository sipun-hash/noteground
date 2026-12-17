import React from 'react';
import { RefreshCw, LayoutGrid, Compass } from 'lucide-react';

class ToolErrorBoundary extends React.Component {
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
    console.error("Workspace Tool Error Boundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render() {
    if (this.state.hasError) {
      const { isChunkError } = this.state;
      return (
        <main
          className="container pop-in"
          style={{
            paddingBottom: '5rem',
            paddingTop: '2.5rem',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '72vh'
          }}
        >
          <div
            style={{
              maxWidth: '460px',
              width: '100%',
              background: 'linear-gradient(180deg, #ffffff 0%, #f8faff 100%)',
              borderRadius: '28px',
              padding: '2.6rem 2rem',
              textAlign: 'center',
              boxShadow: '0 22px 46px -18px rgba(15, 23, 42, 0.14), 0 6px 16px -8px rgba(79, 70, 229, 0.18), inset 0 1px 0 #ffffff',
              border: '1px solid rgba(79, 70, 229, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '1.15rem'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                color: '#ffffff',
                width: '66px',
                height: '66px',
                borderRadius: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 14px 26px -10px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3)'
              }}
            >
              <Compass size={32} strokeWidth={1.9} />
            </div>

            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: '600',
                letterSpacing: '0.02em',
                color: '#4f46e5',
                background: 'rgba(79, 70, 229, 0.09)',
                border: '1px solid rgba(79, 70, 229, 0.16)',
                padding: '0.26rem 0.72rem',
                borderRadius: '999px'
              }}
            >
              {isChunkError ? 'Update Available' : 'Page Unavailable'}
            </span>

            <div>
              <h2
                style={{
                  fontSize: '1.3rem',
                  fontWeight: '650',
                  color: '#0f172a',
                  margin: '0 0 0.45rem',
                  letterSpacing: '-0.02em'
                }}
              >
                {isChunkError ? 'This Page Needs a Quick Refresh' : "Something Didn't Load Right"}
              </h2>
              <p
                style={{
                  fontSize: '0.86rem',
                  color: '#64748b',
                  lineHeight: '1.55',
                  fontWeight: '450',
                  margin: 0
                }}
              >
                {isChunkError
                  ? 'A brief connection hiccup or new app update interrupted loading this page. Refreshing usually fixes it right away.'
                  : "We couldn't display this tool cleanly right now. Please try again or return to the workspace."}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', width: '100%', marginTop: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  flex: 1,
                  minWidth: '140px',
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.78rem 1.2rem',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  borderRadius: '999px',
                  boxShadow: '0 10px 20px -8px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                }}
              >
                <RefreshCw size={14} />
                <span>{isChunkError ? 'Refresh Page' : 'Try Again'}</span>
              </button>
              <button
                type="button"
                onClick={() => { window.location.assign('/workspace'); }}
                style={{
                  flex: 1,
                  minWidth: '140px',
                  background: '#f1f5f9',
                  color: '#334155',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  padding: '0.78rem 1.2rem',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  borderRadius: '999px'
                }}
              >
                <LayoutGrid size={14} />
                <span>Workspace</span>
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ToolErrorBoundary;

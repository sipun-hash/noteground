import React from 'react';
import { AlertTriangle, RotateCcw, LayoutGrid } from 'lucide-react';

class ToolErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Workspace Tool Error Boundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="container pop-in" style={{ paddingBottom: '6rem', paddingTop: '4rem', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <div style={{
            maxWidth: '480px',
            width: '100%',
            background: 'var(--white)',
            borderRadius: '24px',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
            border: '1.5px solid rgba(239, 68, 68, 0.1)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.25rem'
          }}>
            {/* Warning Icon Badge */}
            <div style={{
              background: '#fef2f2',
              color: '#ef4444',
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'inset 0 2px 4px rgba(239, 68, 68, 0.06)'
            }}>
              <AlertTriangle size={28} />
            </div>

            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '950', color: 'var(--text-main)', marginBottom: '0.5rem', letterSpacing: '-0.3px' }}>
                Tool Encountered an Error
              </h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.5', fontWeight: '600' }}>
                Something went wrong while processing the document. The issue has been isolated to prevent the platform from crashing.
              </p>
            </div>

            {/* Error detail */}
            {this.state.error && (
              <div style={{
                width: '100%',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '0.75rem',
                fontSize: '0.68rem',
                fontFamily: 'monospace',
                color: '#64748b',
                textAlign: 'left',
                overflowX: 'auto',
                maxHeight: '100px',
                whiteSpace: 'pre-wrap'
              }}>
                {this.state.error.toString()}
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.75rem', width: '100%', marginTop: '0.5rem' }}>
              <button
                onClick={this.handleReset}
                className="btn-pill"
                style={{
                  flex: 1,
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  padding: '0.75rem 1.25rem',
                  fontSize: '0.8rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  borderRadius: '12px',
                  transition: 'all 0.2s'
                }}
              >
                <RotateCcw size={14} /> Retry Tool
              </button>
              <button
                onClick={() => window.location.href = '/workspace'}
                className="btn-pill"
                style={{
                  flex: 1,
                  background: '#f1f5f9',
                  color: '#475569',
                  border: 'none',
                  padding: '0.75rem 1.25rem',
                  fontSize: '0.8rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  borderRadius: '12px',
                  transition: 'all 0.2s'
                }}
              >
                <LayoutGrid size={14} /> Workspace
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

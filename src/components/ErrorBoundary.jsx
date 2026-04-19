import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Automatically catch Vite dynamic import failures (caused by server deployments) and trigger a hard reload
    if (error && (error.name === 'ChunkLoadError' || (error.message && error.message.includes('fetch dynamically imported module')))) {
       // Preventing infinite reload loops using sessionStorage
       if (!sessionStorage.getItem('chunk_reload_attempted')) {
         sessionStorage.setItem('chunk_reload_attempted', 'true');
         console.warn("Vite ChunkLoadError: Deploy detected. Forcing clean window reload...");
         window.location.reload(true);
         return;
       }
    }

    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', background: '#220000', color: '#ffaaaa', minHeight: '100vh', fontFamily: 'monospace' }}>
          <h2>Something went wrong in the component tree.</h2>
          <details style={{ whiteSpace: 'pre-wrap', marginTop: '10px' }}>
            <summary>Click to view error details</summary>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.errorInfo?.componentStack}
          </details>
          <button 
            onClick={() => window.location.href = '/'}
            style={{ marginTop: '20px', padding: '10px', background: '#ffaaaa', color: '#220000', border: 'none', cursor: 'pointer' }}
          >
            Go back to Home
          </button>
        </div>
      );
    }

    return this.props.children; 
  }
}

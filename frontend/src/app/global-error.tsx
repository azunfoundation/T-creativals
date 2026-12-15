'use client';

import { useEffect } from 'react';

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the
 * whole document, so it cannot rely on the app's stylesheet or providers.
 */
export default function GlobalError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string };
  unstable_retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  const retry = () => {
    if (unstable_retry) unstable_retry();
    else if (reset) reset();
    else window.location.reload();
  };

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0f0f14',
          color: '#f0f0f5',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          padding: '1.5rem',
        }}
      >
        <div style={{ maxWidth: 440, textAlign: 'center' }} role="alert">
          <h1 style={{ fontSize: '1.375rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            Creativals OS could not load
          </h1>
          <p style={{ color: '#a0a0b8', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            Something unexpected went wrong. Your data is safe. Reload the app to continue.
          </p>
          <button
            onClick={retry}
            style={{
              padding: '0.625rem 1.25rem',
              borderRadius: 10,
              border: 'none',
              background: '#7c3aed',
              color: '#fff',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}

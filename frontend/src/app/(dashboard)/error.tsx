'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Error boundary for every page inside the app shell. The sidebar and topbar
 * stay usable, so one broken page never strands the user on a blank screen.
 */
export default function DashboardError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string };
  unstable_retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error('Page error:', error);
  }, [error]);

  const retry = () => {
    if (unstable_retry) unstable_retry();
    else if (reset) reset();
    else window.location.reload();
  };

  return (
    <div className="state-screen" role="alert">
      <div className="state-screen-icon danger">
        <AlertTriangle size={26} />
      </div>
      <h2>Something went wrong on this page</h2>
      <p>
        The page hit an unexpected problem while loading. Your data is safe. Try again, and if
        it keeps happening, let your administrator know.
      </p>
      {error?.digest && (
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Reference: {error.digest}</p>
      )}
      <div className="state-screen-actions">
        <button onClick={retry} className="btn btn-primary">
          <RefreshCw size={15} /> Try again
        </button>
        <Link href="/dashboard" className="btn btn-secondary">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

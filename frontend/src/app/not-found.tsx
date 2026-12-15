import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="state-screen" style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <div className="state-screen-icon">
        <Compass size={26} />
      </div>
      <h1>Page not found</h1>
      <p>
        This page does not exist or may have been moved. Check the address, or head back to
        your dashboard.
      </p>
      <div className="state-screen-actions">
        <Link href="/dashboard" className="btn btn-primary">
          Go to dashboard
        </Link>
        <Link href="/login" className="btn btn-secondary">
          Sign in
        </Link>
      </div>
    </div>
  );
}

import React from 'react';

export default function DashboardSkeleton() {
  return (
    <div className="home animate-pulse">
      {/* Header skeleton */}
      <div className="home-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ height: '1rem', width: '160px', background: 'var(--surface-elevated)', borderRadius: '999px' }} />
          <div style={{ height: '2.25rem', width: '280px', background: 'var(--surface-elevated)', borderRadius: '12px' }} />
        </div>
        <div style={{ display: 'flex', gap: '0.625rem' }}>
          <div style={{ height: '40px', width: '100px', background: 'var(--surface-elevated)', borderRadius: '999px' }} />
          <div style={{ height: '40px', width: '90px', background: 'var(--surface-elevated)', borderRadius: '999px' }} />
        </div>
      </div>

      {/* Main Home grid skeleton */}
      <div className="home-grid">
        <div className="card" style={{ height: '380px', background: 'var(--surface)' }} />
        <div className="home-side">
          <div className="card" style={{ height: '210px', background: 'var(--surface)' }} />
          <div className="home-tiles">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="card" style={{ height: '126px', background: 'var(--surface)' }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

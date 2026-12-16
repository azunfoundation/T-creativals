import React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div
      role="status"
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3.25rem 1.5rem',
        textAlign: 'center',
        color: 'var(--text-muted)',
      }}
    >
      {icon && (
        <div
          className="home-ic tone-muted"
          style={{ width: 52, height: 52, borderRadius: 16, marginBottom: '1rem' }}
        >
          {icon}
        </div>
      )}
      <h3 style={{ fontSize: '1.0625rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.375rem' }}>
        {title}
      </h3>
      <p style={{ maxWidth: '400px', marginBottom: action ? '1.25rem' : 0, lineHeight: 1.5, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  );
}

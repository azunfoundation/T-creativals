import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';

export type KpiAccent = 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'muted';

interface KpiCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  icon?: React.ReactNode;
  accent?: KpiAccent;
  trend?: {
    value: number;
    label?: string;
  };
}

const accentMap: Record<KpiAccent, { color: string; bg: string }> = {
  accent:  { color: 'var(--accent)',      bg: 'var(--accent-subtle)' },
  success: { color: 'var(--success)',     bg: 'var(--success-subtle)' },
  warning: { color: 'var(--warning)',     bg: 'var(--warning-subtle)' },
  danger:  { color: 'var(--danger)',      bg: 'var(--danger-subtle)' },
  info:    { color: 'var(--info)',        bg: 'var(--info-subtle)' },
  muted:   { color: 'var(--text-muted)',  bg: 'var(--surface-elevated)' },
};

export default function KpiCard({ title, value, subtext, icon, accent = 'accent', trend }: KpiCardProps) {
  const isPositive = trend ? trend.value >= 0 : true;
  const colors = accentMap[accent];

  return (
    <div
      className="card report-kpi-card"
      style={{
        padding: '1.25rem 1.375rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
        <span className="kpi-label">{title}</span>
        {icon && (
          <div
            className="home-ic sm"
            style={{
              backgroundColor: colors.bg,
              color: colors.color,
            }}
          >
            {icon}
          </div>
        )}
      </div>

      <span className="kpi-value" title={String(value)} style={{ overflowWrap: 'anywhere', fontSize: '1.625rem' }}>
        {value}
      </span>

      {(trend || subtext) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.125rem', fontSize: '0.8125rem' }}>
          {trend && (
            <span
              className={`badge ${isPositive ? 'badge-success' : 'badge-danger'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}
              title={`${isPositive ? 'Up' : 'Down'} ${Math.abs(trend.value)}%${trend.label ? ` ${trend.label}` : ''}`}
              aria-label={`${isPositive ? 'Up' : 'Down'} ${Math.abs(trend.value)} percent${trend.label ? ` ${trend.label}` : ''}`}
            >
              {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(trend.value)}%
            </span>
          )}
          {subtext && <span className="text-secondary">{subtext}</span>}
        </div>
      )}
    </div>
  );
}

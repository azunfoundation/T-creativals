'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Loader2, AlertCircle } from 'lucide-react';
import DateRangePicker from './DateRangePicker';

interface ReportShellProps {
  title: string;
  description?: string;
  titleHelp?: React.ReactNode;
  guide?: React.ReactNode;
  from: string;
  to: string;
  onDateChange: (from: string, to: string) => void;
  onExport?: () => void;
  isLoading?: boolean;
  error?: string | null;
  children: React.ReactNode;
}

export default function ReportShell({
  title,
  description,
  titleHelp,
  guide,
  from,
  to,
  onDateChange,
  onExport,
  isLoading = false,
  error = null,
  children,
}: ReportShellProps) {
  return (
    <div className="calm-page" style={{ height: '100%' }}>
      {/* Back button & Title bar */}
      <header className="calm-head">
        <div>
          <Link href="/reports" className="calm-back">
            <ArrowLeft size={14} /> Reports
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 className="calm-title">{title}</h1>
            {titleHelp}
          </div>
          {description && <p className="text-secondary text-sm" style={{ marginTop: '0.25rem' }}>{description}</p>}
        </div>

        {/* Date Filter & Export Actions */}
        <div className="calm-head-actions">
          <DateRangePicker from={from} to={to} onChange={onDateChange} />
          {guide}

          {onExport && (
            <button
              onClick={onExport}
              disabled={isLoading || !!error}
              title={isLoading ? 'Wait for the report to finish loading' : 'Download this report as a CSV file'}
              className="btn home-btn-ghost"
            >
              <Download size={15} /> Export
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      {isLoading ? (
        <div role="status" aria-live="polite" style={{ minHeight: '300px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
          <Loader2 size={32} className="text-accent animate-spin" />
          <p className="text-secondary text-sm" style={{ textAlign: 'center' }}>Building your report…</p>
        </div>
      ) : error ? (
        <div role="alert" className="card" style={{ minHeight: '300px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: '1rem', background: 'var(--danger-subtle)' }}>
          <AlertCircle size={40} className="text-danger" />
          <h3 className="text-primary font-semibold">We couldn&apos;t load this report</h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '400px' }}>{error}</p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Try again</button>
            <Link href="/reports" className="btn home-btn-ghost">Back to reports</Link>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {children}
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';

export interface HowToUseSection {
  heading: string;
  items: string[];
}

export interface HowToUseContent {
  overview: string;
  sections: HowToUseSection[];
}

interface HowToUseGuideProps {
  /** Unique key for this module, e.g. "projects" — used to auto-open the guide once per browser. */
  moduleKey: string;
  title: string;
  content: HowToUseContent;
}

export function GuideBody({ title, content, onClose }: { title: string; content: HowToUseContent; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-top-layer
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(11, 11, 13, 0.45)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: 'var(--surface)',
          border: 'none',
          borderRadius: '24px',
          maxWidth: '540px',
          width: '100%',
          maxHeight: 'min(82vh, calc(100dvh - 48px))',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-lg)',
          animation: 'sheetIn 0.24s var(--ease-out)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <h3 style={{ fontSize: '1.0625rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <span className="home-ic" style={{ width: 30, height: 30, borderRadius: 9 }}>
              <HelpCircle size={16} />
            </span>
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-icon"
            aria-label="Close guide"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '1.375rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>{content.overview}</p>

          {content.sections.map((section, i) => (
            <div key={i}>
              <h4 style={{ fontSize: '0.84375rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.375rem' }}>
                {section.heading}
              </h4>
              <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                {section.items.map((item, j) => (
                  <li key={j} style={{ fontSize: '0.84375rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * "How to Use" button for a page header. Auto-opens once per browser the first
 * time a user visits this module (tracked via localStorage), so new hires get a
 * guided intro without asking anyone; the button lets them reopen it any time.
 */
export function HowToUseGuide({ moduleKey, title, content }: HowToUseGuideProps) {
  const [open, setOpen] = useState(false);
  const storageKey = `creativals_howto_seen_${moduleKey}`;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.localStorage.getItem(storageKey)) {
      setOpen(true);
      window.localStorage.setItem(storageKey, '1');
    }
  }, [storageKey]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="btn btn-secondary btn-sm"
        title="Learn how this module works"
      >
        <HelpCircle size={14} /> How to Use
      </button>
      {open && <GuideBody title={title} content={content} onClose={() => setOpen(false)} />}
    </>
  );
}

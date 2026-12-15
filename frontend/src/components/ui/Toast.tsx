'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Check, X, AlertTriangle, Info } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

export interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

export const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

// ─── Colors & Icons ───────────────────────────────────────────────────────────

const TOAST_STYLES: Record<ToastType, { bg: string; border: string; color: string; Icon: React.ElementType }> = {
  success: {
    bg: 'var(--success-subtle)',
    border: 'var(--success)',
    color: 'var(--success)',
    Icon: Check,
  },
  error: {
    bg: 'var(--danger-subtle)',
    border: 'var(--danger)',
    color: 'var(--danger)',
    Icon: X,
  },
  warning: {
    bg: 'var(--warning-subtle)',
    border: 'var(--warning)',
    color: 'var(--warning)',
    Icon: AlertTriangle,
  },
  info: {
    bg: 'var(--info-subtle)',
    border: 'var(--info)',
    color: 'var(--info)',
    Icon: Info,
  },
};

// ─── Single Toast Item ────────────────────────────────────────────────────────

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const [visible, setVisible] = useState(false);
  const { bg, border, color, Icon } = TOAST_STYLES[toast.type];

  // animate in
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  // auto-dismiss — errors and warnings stay longer so they can be read, and
  // the timer pauses while the pointer or keyboard focus is on the toast.
  const [paused, setPaused] = useState(false);
  const duration = toast.type === 'error' ? 8000 : toast.type === 'warning' ? 6000 : 4000;
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onDismiss(toast.id), 300);
    }, duration);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss, paused, duration]);

  const handleClose = () => {
    setVisible(false);
    setTimeout(() => onDismiss(toast.id), 300);
  };

  return (
    <div
      className="toast-item"
      role={toast.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.625rem',
        padding: '0.75rem 1rem',
        background: 'var(--surface-elevated)',
        border: `1px solid ${border}`,
        borderLeft: `4px solid ${border}`,
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-lg)',
        transform: visible ? 'translateX(0)' : 'translateX(110%)',
        opacity: visible ? 1 : 0,
        transition: 'transform 0.3s ease, opacity 0.3s ease',
        pointerEvents: 'auto',
      }}
    >
      {/* Icon */}
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: bg,
          color: color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: 1,
        }}
      >
        <Icon size={12} strokeWidth={2.5} />
      </span>

      {/* Message */}
      <span
        style={{
          flex: 1,
          fontSize: '0.875rem',
          color: 'var(--text-primary)',
          lineHeight: 1.4,
          overflowWrap: 'anywhere',
        }}
      >
        {toast.message}
      </span>

      {/* Close */}
      <button
        onClick={handleClose}
        aria-label="Dismiss notification"
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '4px',
          margin: '-3px -4px -3px 0',
          lineHeight: 1,
          flexShrink: 0,
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}

// ─── Container ────────────────────────────────────────────────────────────────

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  // The live region stays mounted (even when empty) so screen readers
  // reliably announce the first toast.
  return (
    <div className="toast-stack" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => {
      // A double-click or a retry loop must not stack identical toasts.
      if (prev.some((t) => t.message === message && t.type === type)) return prev;
      // Keep the stack short: oldest drops off once there are four.
      return [...prev.slice(-3), { id, message, type }];
    });
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

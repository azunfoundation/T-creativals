'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface InputModalProps {
  title?: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** When true the dialog cannot be submitted empty. */
  required?: boolean;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

export function InputModal({
  title = 'Enter Value',
  message,
  placeholder = '',
  defaultValue = '',
  confirmLabel = 'OK',
  cancelLabel = 'Cancel',
  required = false,
  onConfirm,
  onCancel,
}: InputModalProps) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  const canSubmit = !required || value.trim().length > 0;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    inputRef.current?.select();
    return () => {
      if (previous && document.contains(previous)) previous.focus();
    };
  }, []);

  // Escape closes from anywhere. Enter is handled by the form itself, so
  // pressing Enter on the Cancel button no longer submits.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onCancel]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-top-layer
      style={{
        position: 'fixed', inset: 0, zIndex: 10000,
        background: 'rgba(11, 11, 13, 0.48)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1.5rem',
      }}
      onClick={onCancel}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="input-modal-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onConfirm(value);
        }}
        style={{
          background: 'var(--surface)',
          border: 'none',
          borderRadius: '24px',
          padding: '1.5rem',
          maxWidth: 420,
          width: '100%',
          boxShadow: 'var(--shadow-lg)',
          animation: 'sheetIn 0.22s var(--ease-out)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title */}
        <h3
          id="input-modal-title"
          style={{
            fontSize: '1rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: message ? '0.5rem' : '1rem',
          }}
        >
          {title}
        </h3>

        {/* Optional message */}
        {message && (
          <p style={{
            fontSize: '0.875rem',
            color: 'var(--text-secondary)',
            marginBottom: '1rem',
            lineHeight: 1.5,
          }}>
            {message}
          </p>
        )}

        {/* Input */}
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-labelledby="input-modal-title"
          aria-required={required || undefined}
          className="form-input"
          style={{ marginBottom: '1.25rem' }}
        />

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="btn btn-primary"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

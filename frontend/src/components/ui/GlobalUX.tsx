'use client';

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * App-wide behaviour that every page should have but that was previously
 * implemented page by page (or not at all):
 *
 *  - Escape closes the top-most `.overlay` modal.
 *  - Modals are announced as dialogs and focus moves into them.
 *  - Form labels are linked to their fields (click a label to focus the field).
 *  - Icon-only buttons get an accessible name.
 *  - An "offline" banner when the connection drops.
 *
 * It only ever ADDS attributes React does not manage on those nodes, so it
 * cannot fight a re-render.
 */

const FIELD_SELECTOR = 'input:not([type="hidden"]), select, textarea';
const FOCUSABLE_FIELD =
  'input:not([type="hidden"]):not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled])';

let fieldCounter = 0;

function linkLabels(root: ParentNode) {
  root.querySelectorAll<HTMLLabelElement>('label:not([for])').forEach((label) => {
    // A label that wraps its own control is already associated.
    if (label.querySelector(FIELD_SELECTOR)) return;
    const next = label.nextElementSibling as HTMLElement | null;
    if (!next) return;

    let field: HTMLElement | null = null;
    if (next.matches(FIELD_SELECTOR)) {
      field = next;
    } else {
      const inside = next.querySelectorAll<HTMLElement>(FIELD_SELECTOR);
      if (inside.length === 1) field = inside[0];
    }
    if (!field) return;

    if (!field.id) {
      fieldCounter += 1;
      field.id = `fld-${fieldCounter}`;
    }
    label.htmlFor = field.id;
  });
}

function nameIconButtons(root: ParentNode) {
  root.querySelectorAll<HTMLButtonElement>('button:not([aria-label]):not([aria-labelledby])').forEach((btn) => {
    if ((btn.textContent || '').trim()) return;
    const title = btn.getAttribute('title');
    if (title) {
      btn.setAttribute('aria-label', title);
    } else if (btn.querySelector('svg.lucide-x')) {
      btn.setAttribute('aria-label', 'Close');
    }
  });
}

function prepareModals(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('.modal:not([data-ux-ready])').forEach((modal) => {
    modal.setAttribute('data-ux-ready', 'true');
    if (!modal.hasAttribute('role')) modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const title = modal.querySelector<HTMLElement>('.modal-title, h2, h3');
    if (title && !modal.hasAttribute('aria-labelledby') && !modal.hasAttribute('aria-label')) {
      if (!title.id) {
        fieldCounter += 1;
        title.id = `modal-title-${fieldCounter}`;
      }
      modal.setAttribute('aria-labelledby', title.id);
    }

    // Move focus into the dialog (skipped on touch devices, where it would
    // pop the on-screen keyboard over the form the user has not read yet).
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (isTouch) return;
    requestAnimationFrame(() => {
      if (modal.contains(document.activeElement)) return;
      const target =
        modal.querySelector<HTMLElement>('.modal-body ' + FOCUSABLE_FIELD) ||
        modal.querySelector<HTMLElement>(FOCUSABLE_FIELD);
      if (target) {
        target.focus({ preventScroll: true });
      } else {
        if (!modal.hasAttribute('tabindex')) modal.setAttribute('tabindex', '-1');
        modal.focus({ preventScroll: true });
      }
    });
  });
}

export function GlobalUX() {
  const [offline, setOffline] = useState(false);

  // Escape closes the top-most overlay modal.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // Layers that manage Escape themselves sit above page modals.
      if (document.querySelector('[data-top-layer], .cmdk-overlay')) return;
      const overlays = document.querySelectorAll<HTMLElement>('.overlay');
      const top = overlays[overlays.length - 1];
      if (top) top.click();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep dialogs, labels and icon buttons accessible as pages render.
  useEffect(() => {
    let scheduled = false;
    const run = () => {
      scheduled = false;
      prepareModals(document);
      linkLabels(document);
      nameIconButtons(document);
    };
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      window.setTimeout(run, 120);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Connection status
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff size={14} />
      You are offline. Changes will not save until the connection returns.
    </div>
  );
}

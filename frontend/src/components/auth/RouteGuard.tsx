'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { useToast } from '@/hooks/useToast';

const ROUTE_PERMISSIONS: Record<string, string[]> = {
  '/crm':         ['leads.view'],
  '/clients':     ['clients.view'],
  '/quotes':      ['quotes.view'],
  '/invoices':    ['invoices.view'],
  '/projects':    ['projects.view'],
  '/expenses':    ['expenses.view'],
  '/payroll':     ['payroll.view'],
  '/reports':     ['reports.view'],
  '/users':       ['users.view'],
  '/roles':       ['roles.view'],
  '/departments': ['departments.view'],
  '/services':    ['services.view'],
};

export function RouteGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isLoading, loadUser } = useAuthStore();
  const user = useAuthStore((s) => s.user);
  const [isInitialized, setIsInitialized] = useState(false);
  const { showToast } = useToast();

  // Send the user to sign-in and bring them back to the page they asked for.
  const goToLogin = () => {
    const here = window.location.pathname + window.location.search;
    const next = here && here !== '/' && here !== '/dashboard' ? `?next=${encodeURIComponent(here)}` : '';
    router.replace(`/login${next}`);
  };

  // Run ONCE on mount to validate the stored token.
  // Do NOT include `user` in deps — re-running on every user update
  // causes a /auth/me loop that can log the user out on transient errors.
  useEffect(() => {
    const initAuth = async () => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

      if (token) {
        // Only call loadUser if we don't already have the user in state
        if (!useAuthStore.getState().user) {
          await loadUser();
        }
        const currentUser = useAuthStore.getState().user;
        if (!currentUser) {
          goToLogin();
          return;
        }
      } else {
        goToLogin();
        return;
      }
      setIsInitialized(true);
    };

    initAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — only run on mount

  // Check route-level permissions
  useEffect(() => {
    if (!isInitialized || !user) return;

    const matchedPrefix = Object.keys(ROUTE_PERMISSIONS).find(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
    );
    if (matchedPrefix) {
      const required = ROUTE_PERMISSIONS[matchedPrefix];
      // Directors see every module in the sidebar, so they must not be
      // bounced off the pages those links open.
      const hasPerm =
        user.roles?.some((r) => r.name === 'founder' || r.name === 'director') ||
        required.some((p) => user.permissions?.includes(p));
      if (!hasPerm) {
        // Say why, instead of silently landing on the dashboard.
        showToast("You don't have access to that page. Ask an administrator if you need it.", 'warning');
        router.replace('/dashboard');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, isInitialized, user, router]);

  if (isLoading || (!isInitialized && !user)) {
    return (
      <div role="status" aria-live="polite" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', background: 'var(--background)',
        color: 'var(--text-secondary)',
        flexDirection: 'column', gap: 16,
      }}>
        <div style={{
          width: 40, height: 40, border: '3px solid var(--border)',
          borderTopColor: 'var(--accent)', borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <span style={{ fontSize: 14 }}>Loading your workspace…</span>
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}


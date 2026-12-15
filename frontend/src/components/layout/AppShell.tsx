'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard, Users, Building2, Package, FileText, Receipt,
  FolderKanban, CheckSquare, Clock, Calendar, CreditCard,
  Banknote, BarChart3, Settings, ChevronLeft, ChevronRight,
  Search, Bell, Sun, Moon, LogOut, User, ChevronDown,
  UserCog, ShieldCheck, Sparkles, Briefcase,
  DollarSign, Shield, Plus,
  Zap, Home, ArrowRight, Command, Menu, X, KeyRound,
} from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import { useQuery } from '@tanstack/react-query';
import { alerts as alertsApi, platformSettings as settingsApi, SystemSettings } from '@/lib/api';
import AlertsDrawer from './AlertsDrawer';
import { StickyProjectSwitcher } from './StickyProjectSwitcher';

// -- Navigation Groups ---------------------------------------------
interface NavItem {
  label: string;
  icon: React.ElementType;
  href: string;
  permissions?: string[];
  aiFlag?: boolean;
  founderOnly?: boolean;
}

interface NavGroup {
  id: string;
  label: string | null;
  icon?: React.ElementType;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main',
    label: null,
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
      { label: 'Credentials Vault', icon: KeyRound, href: '/credentials', founderOnly: true },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    items: [
      { label: 'CRM / Leads', icon: Users,      href: '/crm',      permissions: ['leads.view'] },
      { label: 'Clients',     icon: Building2,  href: '/clients',  permissions: ['clients.view'] },
      { label: 'Quotes',      icon: FileText,   href: '/quotes',   permissions: ['quotes.view'] },
      { label: 'Invoices',    icon: Receipt,    href: '/invoices', permissions: ['invoices.view'] },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      { label: 'Services',   icon: Package,      href: '/services',   permissions: ['services.view'] },
      { label: 'Projects',   icon: FolderKanban, href: '/projects',   permissions: ['projects.view'] },
      { label: 'Tasks',      icon: CheckSquare,  href: '/tasks',      permissions: ['tasks.view'] },
      { label: 'Timesheets', icon: Clock,        href: '/timesheets', permissions: ['timesheets.view'] },
      { label: 'Attendance', icon: Calendar,     href: '/attendance' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      { label: 'Expenses', icon: CreditCard, href: '/expenses', permissions: ['expenses.view'] },
      { label: 'Payroll',  icon: Banknote,   href: '/payroll',  permissions: ['payroll.view'] },
      { label: 'Reports',  icon: BarChart3,  href: '/reports',  permissions: ['reports.view'] },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    items: [
      { label: 'Users',       icon: UserCog,     href: '/users',       permissions: ['users.view'] },
      { label: 'Roles',       icon: ShieldCheck, href: '/roles',       permissions: ['roles.view'] },
      { label: 'Departments', icon: Building2,   href: '/departments', permissions: ['departments.view'] },
      { label: 'Settings',    icon: Settings,    href: '/settings' },
    ],
  },
  {
    id: 'ai',
    label: null,
    items: [
      { label: 'AI Assistant', icon: Sparkles, href: '/ai', aiFlag: true },
    ],
  },
];

// Flat list for command palette
const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

// Quick create actions
// NOTE: /xxx/new routes do not exist — list pages open their create modal via
// ?new=true, and invoices/quotes have dedicated /create pages.
// Each action carries the same permission string the backend enforces, so
// the menu never offers a create the server would 403. "New Expense" has no
// requirement — any employee may log their own expenses.
const QUICK_CREATE_ACTIONS = [
  { label: 'New Lead',    icon: Users,        href: '/crm?new=true',      color: '#7c3aed', permissions: ['leads.create'] },
  { label: 'New Client',  icon: Building2,    href: '/clients?new=true',  color: '#2563eb', permissions: ['clients.create'] },
  { label: 'New Quote',   icon: FileText,     href: '/quotes/create',     color: '#0891b2', permissions: ['quotes.create'] },
  { label: 'New Project', icon: FolderKanban, href: '/projects?new=true', color: '#059669', permissions: ['projects.create'] },
  { label: 'New Task',    icon: CheckSquare,  href: '/tasks?new=true',    color: '#d97706', permissions: ['tasks.create'] },
  { label: 'New Invoice', icon: Receipt,      href: '/invoices/create',   color: '#dc2626', permissions: ['invoices.create'] },
  { label: 'New Expense', icon: CreditCard,   href: '/expenses?new=true', color: '#7c3aed', permissions: undefined as string[] | undefined },
];

// Breadcrumb segment label map
const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Dashboard', crm: 'CRM', clients: 'Clients', services: 'Services',
  quotes: 'Quotes', invoices: 'Invoices', projects: 'Projects', tasks: 'Tasks',
  timesheets: 'Timesheets', attendance: 'Attendance', expenses: 'Expenses',
  payroll: 'Payroll', reports: 'Reports', ai: 'AI Assistant', users: 'Users',
  roles: 'Roles', settings: 'Settings', new: 'New', edit: 'Edit',
  departments: 'Departments', credentials: 'Credentials Vault',
  notifications: 'Notifications', create: 'Create', approvals: 'Approvals',
  history: 'History', automations: 'Automations', profile: 'Profile',
  general: 'General', smtp: 'Mail / SMTP', sequences: 'Number Sequences',
  audits: 'Audit Logs', backups: 'Backups & Recovery',
  'danger-zone': 'Danger Zone', 'change-password': 'Change Password',
  pipeline: 'Pipeline', profitability: 'Profitability', revenue: 'Revenue',
  utilisation: 'Utilisation',
};

// Record IDs in the URL read as "#42" rather than a bare number, and any
// other slug is turned into words ("danger-zone" -> "Danger Zone").
function segmentLabel(seg: string): string {
  if (SEGMENT_LABELS[seg]) return SEGMENT_LABELS[seg];
  if (/^\d+$/.test(seg)) return `#${seg}`;
  return seg.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function useBreadcrumbs(pathname: string) {
  return useMemo(() => {
  const segments = pathname.split('/').filter(Boolean);
  return segments.map((seg, i) => ({
    label: segmentLabel(seg),
    href: '/' + segments.slice(0, i + 1).join('/'),
    isLast: i === segments.length - 1,
  }));
  }, [pathname]);
}

const playChime = () => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const playTone = (time: number, freq: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.2, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + duration);
    };
    const now = ctx.currentTime;
    playTone(now, 523.25, 0.4);
    playTone(now + 0.12, 659.25, 0.5);
  } catch (e) {
    console.error('Failed to play chime:', e);
  }
};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, logout } = useAuthStore();

  const hasPermission = useCallback((permissions?: string[]) => {
    if (!user) return false;
    const userRoles = user.roles.map((r: any) => typeof r === 'string' ? r : r?.name || '');
    if (userRoles.includes('founder') || userRoles.includes('director')) return true;
    if (!permissions || permissions.length === 0) return true;
    const userPermissions = user.permissions || [];
    return userPermissions.some((p: string) => permissions.includes(p));
  }, [user]);

  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED !== 'false';

  // Same visibility rule (permission + AI flag) the sidebar applies, reused for
  // the command palette so both surfaces agree on what's navigable.
  const isNavItemVisible = useCallback((item: NavItem) => {
    if (item.aiFlag && !aiEnabled) return false;
    if (item.founderOnly) {
      if (!user) return false;
      const userRoles = user.roles.map((r: any) => typeof r === 'string' ? r : r?.name || '');
      return userRoles.includes('founder');
    }
    return hasPermission(item.permissions);
  }, [hasPermission, aiEnabled, user]);

  const visibleNavItems = useMemo(
    () => ALL_NAV_ITEMS.filter(isNavItemVisible),
    [isNavItemVisible]
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    sales: true, operations: true, finance: true, admin: true,
  });
  const [isMac, setIsMac] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // The sidebar remembers how the user left it (collapsed / which groups are
  // open) instead of resetting on every reload.
  useEffect(() => {
    try {
      if (localStorage.getItem('sidebar_collapsed') === 'true') setCollapsed(true);
      const savedGroups = localStorage.getItem('sidebar_groups');
      if (savedGroups) setExpandedGroups((prev) => ({ ...prev, ...JSON.parse(savedGroups) }));
    } catch { /* storage unavailable — defaults are fine */ }
    setIsMac(/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent));
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      try { localStorage.setItem('sidebar_collapsed', String(!prev)); } catch { /* ignore */ }
      return !prev;
    });
  }, []);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [logoImageError, setLogoImageError] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const quickCreateRef = useRef<HTMLDivElement>(null);
  const prevUnreadIdsRef = useRef<Set<number>>(new Set());
  const isFirstLoadRef = useRef(true);

  const { data: alerts = [] } = useQuery<any[]>({
    queryKey: ['alerts'],
    queryFn: async () => {
      try {
        const res = await alertsApi.list();
        const payload = res.data as any;
        if (payload && Array.isArray(payload.data)) return payload.data;
        return Array.isArray(payload) ? payload : [];
      } catch { return []; }
    },
    refetchInterval: 10000,
  });

  const unreadAlerts = useMemo(() => alerts.filter((a: any) => !a.read), [alerts]);
  const unreadIds = useMemo(() => new Set(unreadAlerts.map((a: any) => a.id)), [unreadAlerts]);

  useEffect(() => {
    if (isFirstLoadRef.current) {
      if (alerts.length > 0) {
        prevUnreadIdsRef.current = unreadIds;
        isFirstLoadRef.current = false;
      }
      return;
    }

    let hasNew = false;
    for (const id of unreadIds) {
      if (!prevUnreadIdsRef.current.has(id)) {
        hasNew = true;
        break;
      }
    }

    if (hasNew) {
      const soundEnabled = localStorage.getItem('notification_sound_enabled') !== 'false';
      if (soundEnabled) {
        playChime();
      }
    }

    prevUnreadIdsRef.current = unreadIds;
  }, [unreadIds, alerts]);

  const unreadCount = unreadAlerts.length;
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const { data: settings } = useQuery<SystemSettings>({
    queryKey: ['systemSettings'],
    queryFn: async () => {
      const res = await settingsApi.get();
      return res.data;
    },
  });

  useEffect(() => {
    setLogoImageError(false);
  }, [settings?.company?.logo_url]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmdOpen((p) => !p); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleCollapsed(); }
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setQuickCreateOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toggleCollapsed]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
      if (quickCreateRef.current && !quickCreateRef.current.contains(e.target as Node)) setQuickCreateOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = async () => { await logout(); router.replace('/login'); };

  // "New X" actions open a form via ?new=true, which each list page reads
  // once when it loads. If the user is already on that page a normal client
  // navigation would do nothing, so load it fresh instead.
  const goTo = useCallback((href: string) => {
    const [path, query] = href.split('?');
    if (query && path === window.location.pathname) window.location.assign(href);
    else router.push(href);
  }, [router]);
  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  const toggleGroup = (id: string) => setExpandedGroups((prev) => {
    const next = { ...prev, [id]: prev[id] === false };
    try { localStorage.setItem('sidebar_groups', JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const breadcrumbs = useBreadcrumbs(pathname);
  const companyName = settings?.company?.company_name || 'Creativals OS';

  // Browser tab shows where you are (and how many alerts are waiting), so
  // several open tabs can be told apart.
  useEffect(() => {
    const first = breadcrumbs[0]?.label;
    const last = breadcrumbs[breadcrumbs.length - 1]?.label;
    const page = !first ? '' : last && last !== first ? `${last} · ${first}` : first;
    const badge = unreadCount > 0 ? `(${unreadCount > 99 ? '99+' : unreadCount}) ` : '';
    document.title = `${badge}${page ? `${page} · ` : ''}${companyName}`;
  }, [breadcrumbs, unreadCount, companyName]);

  // The content pane is its own scroll container, so Next.js cannot reset it:
  // a new page used to open already scrolled to wherever the last one was.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    setQuickCreateOpen(false);
  }, [pathname]);
  const sidebarWidth = collapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)';

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <div className="app-shell">

        {/* Mobile Sidebar Overlay */}
        {mobileMenuOpen && (
          <div
            className="mobile-sidebar-overlay"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={cn(mobileMenuOpen && 'mobile-open')}
          aria-label="Main navigation"
          style={{
            width: sidebarWidth,
            background: 'var(--surface)',
            borderRight: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column',
            flexShrink: 0, overflow: 'hidden',
            transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >

          {/* Workspace Header */}
          <div className="sidebar-workspace" style={{ cursor: 'default' }}>
            <Link
              href="/dashboard"
              title={`${companyName} — go to dashboard`}
              aria-label={`${companyName} — go to dashboard`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0, flex: 1 }}
            >
            <div className="workspace-logo" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {settings?.company?.logo_url && !logoImageError ? (
                <img 
                  src={settings.company.logo_url} 
                  alt="" 
                  onError={() => setLogoImageError(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }} 
                />
              ) : (
                <Zap size={13} color="#fff" strokeWidth={2.5} />
              )}
            </div>
            {!collapsed && (
              <span className="workspace-name">{companyName}</span>
            )}
            </Link>
            {/* Mobile close button */}
            <button
              className="sidebar-close-btn mobile-only"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
            >
              <X size={15} />
            </button>
          </div>

          {/* Nav */}
          <nav className="sidebar-nav">
            {NAV_GROUPS.filter((group) => group.items.some(isNavItemVisible)).map((group) => {
              const visibleItems = group.items.filter(isNavItemVisible);
              const isExpanded = group.label ? (expandedGroups[group.id] !== false) : true;

              return (
                <div key={group.id} className="nav-section">
                  {group.label && !collapsed && (
                    <button
                      type="button"
                      className="nav-group-header"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={isExpanded}
                    >
                      <span className="nav-group-label">{group.label}</span>
                      <ChevronRight
                        size={12}
                        className={cn('nav-group-chevron', isExpanded && 'expanded')}
                      />
                    </button>
                  )}

                  {(isExpanded || !group.label) && (
                    <div className={group.label ? 'nav-group-items' : undefined}>
                      {visibleItems.map((item) => {
                        const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            title={collapsed ? item.label : undefined}
                            aria-label={collapsed ? item.label : undefined}
                            aria-current={isActive ? 'page' : undefined}
                            className={cn('nav-item-v2', collapsed && 'collapsed-icon', isActive && 'active')}
                            onClick={() => setMobileMenuOpen(false)}
                          >
                            <Icon size={collapsed ? 16 : 15} className="nav-item-icon-v2" />
                            {!collapsed && <span>{item.label}</span>}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="sidebar-footer">
            {user && (
              <Link
                href="/settings/profile"
                className="sidebar-user"
                title={collapsed ? `${user.name} — profile` : 'Open your profile'}
                onClick={() => setMobileMenuOpen(false)}
              >
                <div className="avatar avatar-sm" style={{ flexShrink: 0 }}>
                  {user.avatar_url
                    ? <img src={user.avatar_url} alt={user.name} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} />
                    : getInitials(user.name)
                  }
                </div>
                {!collapsed && (
                  <>
                    <div className="sidebar-user-info">
                      <div className="sidebar-user-name">{user.name}</div>
                      <div className="sidebar-user-role">{user.roles[0]?.display_name || 'User'}</div>
                    </div>
                    <ChevronRight size={12} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  </>
                )}
              </Link>
            )}

            {/* Mobile-only theme toggle */}
            <button
              onClick={() => {
                toggleTheme();
                setMobileMenuOpen(false);
              }}
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              className="sidebar-theme-toggle-btn mobile-only"
            >
              {mounted && resolvedTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{mounted && resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>

            {/* Collapse button (desktop-only class added) */}
            <button
              onClick={toggleCollapsed}
              title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (${isMac ? '⌘' : 'Ctrl+'}B)`}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className="sidebar-collapse-btn desktop-only"
            >
              {collapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
            </button>
          </div>
        </aside>

        {/* Main Area */}
        <div className="main-area">

          {/* Premium Topbar */}
          <header className="topbar-v2">

            {/* Mobile Menu Button */}
            <button
              className="topbar-mobile-menu-btn mobile-only"
              onClick={() => setMobileMenuOpen(true)}
              title="Open menu"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={16} />
            </button>

            {/* Breadcrumb */}
            <nav className="topbar-breadcrumb" aria-label="Breadcrumb">
              <Link href="/dashboard" className="topbar-breadcrumb-item" title="Home" aria-label="Home" onClick={() => setMobileMenuOpen(false)}>
                <Home size={13} />
              </Link>
              {breadcrumbs.map((crumb) => (
                <span key={crumb.href} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <ChevronRight size={11} style={{ color: 'var(--border)' }} />
                  {crumb.isLast
                    ? <span className="topbar-breadcrumb-item current" aria-current="page" title={crumb.label}>{crumb.label}</span>
                    : <Link href={crumb.href} className="topbar-breadcrumb-item" onClick={() => setMobileMenuOpen(false)}>{crumb.label}</Link>
                  }
                </span>
              ))}
            </nav>

            <div className="topbar-spacer" />

            {/* Search */}
            <button
              id="cmd-palette-trigger"
              className="topbar-search"
              onClick={() => setCmdOpen(true)}
              title={`Search (${isMac ? '⌘' : 'Ctrl+'}K)`}
              aria-label="Search pages and actions"
              aria-haspopup="dialog"
            >
              <Search size={14} />
              <span className="topbar-search-label">Search pages and actions…</span>
              <kbd className="topbar-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>

            <div className="topbar-spacer" />

            {/* Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>

              {/* Sticky Project Switcher */}
              <StickyProjectSwitcher />

              {/* Quick Create */}
              <div ref={quickCreateRef} style={{ position: 'relative' }}>
                <button
                  id="quick-create-trigger"
                  className="quick-create-btn"
                  onClick={() => setQuickCreateOpen((p) => !p)}
                  aria-label="Create new"
                  aria-haspopup="menu"
                  aria-expanded={quickCreateOpen}
                >
                  <Plus size={14} strokeWidth={2.5} />
                  <span>New</span>
                  <ChevronDown size={12} />
                </button>
                {quickCreateOpen && (
                  <div className="quick-create-menu" role="menu">
                    <div className="quick-create-section-label">Create New</div>
                    {QUICK_CREATE_ACTIONS.filter((action) => hasPermission(action.permissions)).map((action) => {
                      const Icon = action.icon;
                      return (
                        <Link
                          key={action.href}
                          href={action.href}
                          className="quick-create-item"
                          role="menuitem"
                          onClick={(e) => {
                            setQuickCreateOpen(false);
                            if (action.href.includes('?') && action.href.split('?')[0] === pathname) {
                              e.preventDefault();
                              goTo(action.href);
                            }
                          }}
                        >
                          <span style={{
                            width: 24, height: 24, borderRadius: 6,
                            background: action.color + '18',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            flexShrink: 0,
                          }}>
                            <Icon size={13} style={{ color: action.color }} />
                          </span>
                          {action.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* AI */}
              {aiEnabled && (
                <Link href="/ai" className="topbar-ai-btn" title="AI Assistant" aria-label="AI Assistant">
                  <Sparkles size={13} />
                  <span>AI</span>
                </Link>
              )}

              {/* Theme */}
              <button
                id="theme-toggle"
                onClick={toggleTheme}
                title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
                aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
                className="topbar-icon-btn"
              >
                {mounted && resolvedTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              {/* Bell */}
              <button
                id="alerts-bell"
                onClick={() => setAlertsOpen(true)}
                className="topbar-icon-btn"
                title={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                aria-haspopup="dialog"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="topbar-notif-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              <div className="topbar-divider" />

              {/* User Menu */}
              <div ref={userMenuRef} style={{ position: 'relative' }}>
                <button
                  id="user-menu-trigger"
                  className="topbar-user-btn"
                  onClick={() => setUserMenuOpen((p) => !p)}
                  aria-label="Account menu"
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                >
                  <div className="avatar avatar-sm">
                    {user?.avatar_url
                      ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} />
                      : getInitials(user?.name || 'U')
                    }
                  </div>
                  <span className="topbar-user-name">{user?.name?.split(' ')[0] || 'User'}</span>
                  <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />
                </button>

                {userMenuOpen && (
                  <div className="topbar-user-menu" role="menu">
                    <div className="topbar-user-menu-header">
                      <div className="topbar-user-menu-name">{user?.name}</div>
                      <div className="topbar-user-menu-email">{user?.email}</div>
                      <div style={{ marginTop: '0.375rem' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          fontSize: '0.6875rem', fontWeight: 600,
                          background: 'var(--accent-subtle)', color: 'var(--accent)',
                          padding: '2px 8px', borderRadius: 9999,
                        }}>
                          {user?.roles?.[0]?.display_name || 'User'}
                        </span>
                      </div>
                    </div>
                    <div className="topbar-user-menu-items">
                      <Link href="/settings/profile" className="topbar-menu-item" onClick={() => { setUserMenuOpen(false); setMobileMenuOpen(false); }}>
                        <User size={14} /> Profile & Account
                      </Link>
                      <Link href="/settings" className="topbar-menu-item" onClick={() => { setUserMenuOpen(false); setMobileMenuOpen(false); }}>
                        <Settings size={14} /> Workspace Settings
                      </Link>
                      <div className="topbar-menu-divider" />
                      <button id="logout-btn" onClick={handleLogout} className="topbar-menu-item danger">
                        <LogOut size={14} /> Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main id="main-content" ref={mainRef} tabIndex={-1} className="page-content" style={{ outline: 'none' }}>{children}</main>
        </div>
      </div>

      {/* Command Palette */}
      {cmdOpen && (
        <CommandPaletteV2
          navItems={visibleNavItems}
          onClose={() => setCmdOpen(false)}
          onNavigate={(href) => { setCmdOpen(false); goTo(href); }}
          hasPermission={hasPermission}
          onToggleTheme={() => { toggleTheme(); setCmdOpen(false); }}
          themeLabel={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          onSignOut={() => { setCmdOpen(false); handleLogout(); }}
        />
      )}

      {/* Alerts Drawer */}
      {alertsOpen && (
        <AlertsDrawer open={alertsOpen} onClose={() => setAlertsOpen(false)} />
      )}
    </>
  );
}

// -- Premium Command Palette V2 ------------------------------------
interface CmdEntry {
  key: string;
  group: 'Navigation' | 'Quick Actions' | 'Commands';
  label: string;
  desc?: string;
  icon: React.ElementType;
  run: () => void;
}

function CommandPaletteV2({
  navItems,
  onClose,
  onNavigate,
  hasPermission,
  onToggleTheme,
  themeLabel,
  onSignOut,
}: {
  navItems: NavItem[];
  onClose: () => void;
  onNavigate: (href: string) => void;
  hasPermission: (permissions?: string[]) => boolean;
  onToggleTheme: () => void;
  themeLabel: string;
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => {
      if (previous && document.contains(previous)) previous.focus();
    };
  }, []);

  const QUICK_ACTIONS_CMD = [
    { label: 'New Lead',    desc: 'Create a CRM lead',   href: '/crm?new=true',      icon: Users,        permissions: ['leads.create'] },
    { label: 'New Client',  desc: 'Add a client account', href: '/clients?new=true', icon: Building2,    permissions: ['clients.create'] },
    { label: 'New Quote',   desc: 'Draft a quote',       href: '/quotes/create',     icon: FileText,     permissions: ['quotes.create'] },
    { label: 'New Invoice', desc: 'Create an invoice',   href: '/invoices/create',   icon: Receipt,      permissions: ['invoices.create'] },
    { label: 'New Project', desc: 'Start a new project', href: '/projects?new=true', icon: FolderKanban, permissions: ['projects.create'] },
    { label: 'New Task',    desc: 'Add a task',          href: '/tasks?new=true',    icon: CheckSquare,  permissions: ['tasks.create'] },
    { label: 'New Expense', desc: 'Log an expense',      href: '/expenses?new=true', icon: CreditCard,   permissions: undefined as string[] | undefined },
  ];

  const q = query.trim().toLowerCase();
  const matches = (...texts: (string | undefined)[]) => !q || texts.some((t) => t?.toLowerCase().includes(q));

  const entries: CmdEntry[] = [
    ...navItems
      .filter((n) => matches(n.label))
      .map((n): CmdEntry => ({ key: `nav:${n.href}`, group: 'Navigation', label: n.label, icon: n.icon, run: () => onNavigate(n.href) })),
    ...QUICK_ACTIONS_CMD
      .filter((a) => hasPermission(a.permissions) && matches(a.label, a.desc))
      .map((a): CmdEntry => ({ key: `act:${a.href}`, group: 'Quick Actions', label: a.label, desc: a.desc, icon: a.icon, run: () => onNavigate(a.href) })),
    ...([
      { key: 'cmd:theme', group: 'Commands', label: themeLabel, desc: 'Change the colour theme', icon: Sun, run: onToggleTheme },
      { key: 'cmd:profile', group: 'Commands', label: 'Profile & Account', desc: 'Your details and password', icon: User, run: () => onNavigate('/settings/profile') },
      { key: 'cmd:signout', group: 'Commands', label: 'Sign Out', desc: 'End this session', icon: LogOut, run: onSignOut },
    ] as CmdEntry[]).filter((c) => matches(c.label, c.desc)),
  ];

  // Keep the highlighted row valid as the result list changes.
  useEffect(() => { setActiveIndex(0); }, [query]);
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-cmd-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (entries.length ? (i + 1) % entries.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(Math.max(0, entries.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      entries[activeIndex]?.run();
    }
  };

  let lastGroup = '';

  return (
    <div className="cmdk-overlay" onClick={onClose}>
      <div
        className="cmdk-modal-v2"
        role="dialog"
        aria-modal="true"
        aria-label="Search pages and actions"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="cmdk-search-row">
          <Command size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search pages and actions…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="cmdk-search-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-results"
            aria-activedescendant={entries[activeIndex] ? `cmdk-opt-${activeIndex}` : undefined}
            aria-label="Search pages and actions"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="topbar-kbd">ESC</kbd>
        </div>

        <div className="cmdk-results" id="cmdk-results" role="listbox" ref={listRef}>
          {entries.length === 0 && (
            <div className="cmdk-empty">
              No pages or actions match &ldquo;{query}&rdquo;. Try a shorter word.
            </div>
          )}
          {entries.map((entry, idx) => {
            const Icon = entry.icon;
            const showGroup = entry.group !== lastGroup;
            lastGroup = entry.group;
            return (
              <div key={entry.key}>
                {showGroup && <div className="cmdk-group-label">{entry.group}</div>}
                <button
                  type="button"
                  id={`cmdk-opt-${idx}`}
                  data-cmd-index={idx}
                  role="option"
                  aria-selected={idx === activeIndex}
                  tabIndex={-1}
                  className={cn('cmdk-item', idx === activeIndex && 'active')}
                  onMouseMove={() => setActiveIndex(idx)}
                  onClick={entry.run}
                >
                  <span className="cmdk-item-icon"><Icon size={14} /></span>
                  <span className="cmdk-item-label">
                    {entry.label}
                    {entry.desc && <span className="cmdk-item-desc" style={{ display: 'block' }}>{entry.desc}</span>}
                  </span>
                  <ArrowRight size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="cmdk-footer">
          <span className="cmdk-footer-hint"><kbd className="topbar-kbd">↑↓</kbd> Navigate</span>
          <span className="cmdk-footer-hint"><kbd className="topbar-kbd">↵</kbd> Open</span>
          <span className="cmdk-footer-hint"><kbd className="topbar-kbd">ESC</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}

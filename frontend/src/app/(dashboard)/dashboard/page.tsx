'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { reports, attendanceApi, DashboardBriefing, TeamAttendanceEntry } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { formatCurrency } from '@/lib/utils';
import {
  Users,
  Clock,
  UserPlus,
  Banknote,
  CheckSquare,
  ListTodo,
  Sun,
  AlertCircle,
  FolderOpen,
  Sparkles,
  Receipt,
  CalendarClock,
  CheckCircle2,
  LogIn,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Check,
} from 'lucide-react';

import AICommandCenter from '@/components/dashboard/AICommandCenter';
import AttentionRequired from '@/components/dashboard/AttentionRequired';
import FinancialOverview from '@/components/dashboard/FinancialOverview';
import ProjectHealth from '@/components/dashboard/ProjectHealth';
import SalesPipeline from '@/components/dashboard/SalesPipeline';
import TeamPerformance from '@/components/dashboard/TeamPerformance';
import TopClients from '@/components/dashboard/TopClients';
import WhosInToday from '@/components/dashboard/WhosInToday';
import ActivityFeed from '@/components/dashboard/ActivityFeed';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';

import { toArr } from '@/components/dashboard/shared';
import { useWorkspace } from '@/providers/WorkspaceProvider';
import { QUICK_CREATE_ACTIONS } from '@/components/layout/AppShell';

/** Converts a numeric series into smooth cubic-bezier line & area SVG paths on a 388x74 viewBox. */
function buildSmoothAreaSvg(values: number[]) {
  if (values.length < 2) return null;
  const w = 388;
  const h = 74;
  const padTop = 10;
  const padBottom = 12;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;

  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: padTop + (1 - (v - min) / range) * (h - padTop - padBottom),
  }));

  let line = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    line += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }

  return {
    line,
    area: `${line} L${w},${h} L0,${h} Z`,
  };
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { activeProjectId } = useWorkspace();

  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const newMenuRef = useRef<HTMLDivElement>(null);

  const todayKeyDate = new Date().toISOString().slice(0, 10);
  const storageKey = user ? `creativals_today_done:${user.id}:${todayKeyDate}` : null;
  const [doneKeys, setDoneKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = localStorage.getItem(storageKey);
      setDoneKeys(raw ? JSON.parse(raw) : []);
    } catch {
      setDoneKeys([]);
    }
  }, [storageKey]);

  const toggleDone = useCallback((key: string) => {
    setDoneKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
      }
      return next;
    });
  }, [storageKey]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) setNewMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const perms = user?.permissions || [];
  const roles = (user?.roles || []).map((r: any) => (typeof r === 'string' ? r : r?.name || ''));
  const isAdmin = roles.includes('founder') || roles.includes('director');
  const hasPermission = (required?: string[]) => {
    if (!user) return false;
    if (isAdmin) return true;
    if (!required || required.length === 0) return true;
    return perms.some((p) => required.includes(p));
  };

  const canViewFinancial = perms.includes('reports.view_financial') || isAdmin;
  const canViewSales = perms.includes('reports.view_sales') || isAdmin;
  const canViewTeamAttendance = perms.includes('attendance.view_all') || isAdmin;

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: dashboardData = {}, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'summary', activeProjectId],
    queryFn: async () => {
      const d = (await reports.getDashboardSummary(activeProjectId ? { project_id: activeProjectId } : undefined)).data;
      if (d.financial_trends)                d.financial_trends = toArr(d.financial_trends);
      if (d.this_month_revenue?.top_clients) d.this_month_revenue.top_clients = toArr(d.this_month_revenue.top_clients);
      if (d.this_month_expenses?.categories) d.this_month_expenses.categories = toArr(d.this_month_expenses.categories);
      if (d.team_performance)                d.team_performance = toArr(d.team_performance);
      if (d.project_health)                  d.project_health = toArr(d.project_health);
      if (d.alerts_list)                     d.alerts_list = toArr(d.alerts_list);
      return d;
    },
    enabled: !!user,
  });

  const briefingQuery = useQuery<DashboardBriefing>({
    queryKey: ['dashboard', 'briefing', activeProjectId],
    queryFn: async () => {
      const res = await reports.getDashboardBriefing(activeProjectId ? { project_id: activeProjectId } : undefined);
      return res.data;
    },
    enabled: !!user && canViewFinancial,
  });

  const presenceQuery = useQuery({
    queryKey: ['dashboard', 'presence'],
    queryFn: async () => {
      const res = await attendanceApi.team();
      return (res.data as unknown as TeamAttendanceEntry[]) || [];
    },
    enabled: !!user && canViewTeamAttendance,
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  // ── Derived values ───────────────────────────────────────────────────────
  const now = new Date();
  const prevMonthName = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('en-IN', { month: 'long' });

  const trends: any[] = dashboardData.financial_trends || [];
  const currentMonthTrend = trends.length > 0 ? trends[trends.length - 1] : null;
  const prevMonthTrend = trends.length > 1 ? trends[trends.length - 2] : null;

  const revenueSummary = dashboardData.this_month_revenue?.summary;
  const thisMonthInvoiced = revenueSummary?.total_invoiced || 0;
  const lastMonthInvoiced = dashboardData.last_month_revenue?.summary?.total_invoiced || 0;

  const thisMonthCollected = currentMonthTrend?.collections ?? revenueSummary?.total_collected ?? 0;
  const lastMonthCollected = prevMonthTrend?.collections ?? dashboardData.last_month_revenue?.summary?.total_collected ?? 0;

  // Prefer Collected when collection records exist; otherwise clearly label Invoiced
  const showCollected = thisMonthCollected > 0 || lastMonthCollected > 0 || !thisMonthInvoiced;
  const heroValue = showCollected ? thisMonthCollected : thisMonthInvoiced;
  const heroPrev = showCollected ? lastMonthCollected : lastMonthInvoiced;
  const heroDiff = heroPrev > 0 ? ((heroValue - heroPrev) / heroPrev) * 100 : 0;
  const heroLabel = showCollected ? 'Collected this month' : 'Invoiced this month';

  const heroSparkSeries = trends.map((t: any) => (showCollected ? (t.collections ?? t.revenue ?? 0) : (t.revenue ?? 0)));
  const sparkPaths = buildSmoothAreaSvg(heroSparkSeries.length > 1 ? heroSparkSeries : [0, 0]);

  const topClients = dashboardData.this_month_revenue?.top_clients || [];
  const projectsSummary = dashboardData.projects_summary;
  const utilisationSummary = dashboardData.this_month_utilisation?.summary;
  const pipelineSummary = dashboardData.this_month_pipeline?.summary;
  const salesPipeline = dashboardData.sales_pipeline;
  const mySummary = dashboardData.my_summary;
  const arCounts = dashboardData.attention_required?.counts || {};

  // ── Today: the short list of things that need this person ───────────────
  type TodayItem = {
    key: string;
    icon: React.ElementType;
    tone: 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'pink';
    title: string;
    sub: string;
    href: string;
    action: string;
    primary?: boolean;
  };
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const today: TodayItem[] = [];

  if (mySummary && !mySummary.attendance_today) {
    today.push({
      key: 'clock-in',
      icon: LogIn,
      tone: 'success',
      title: 'Clock in for today',
      sub: 'Team · your attendance has not started',
      href: '/attendance',
      action: 'Clock in',
      primary: true,
    });
  }
  if ((arCounts.approvals || 0) > 0) {
    const approvalsHref = perms.includes('timesheets.approve') || isAdmin ? '/timesheets/approvals'
      : perms.includes('expenses.approve') ? '/expenses' : '/quotes';
    today.push({
      key: 'approvals',
      icon: Clock,
      tone: 'pink',
      title: `${plural(arCounts.approvals, 'approval waiting', 'approvals waiting')}`,
      sub: 'Quotes, expenses and timesheets you can sign off',
      href: approvalsHref,
      action: 'Review',
      primary: today.length === 0,
    });
  }
  if ((arCounts.invoices || 0) > 0) {
    today.push({
      key: 'invoices',
      icon: Receipt,
      tone: 'warning',
      title: `Follow up on ${plural(arCounts.invoices, 'overdue invoice', 'overdue invoices')}`,
      sub: `Money · ${formatCurrency(arCounts.invoices_amount || 0)} outstanding`,
      href: '/invoices',
      action: 'Open list',
      primary: today.length === 0,
    });
  }
  (mySummary?.overdue_tasks || []).slice(0, 3).forEach((task: any) => {
    today.push({
      key: `task-${task.id}`,
      icon: CheckSquare,
      tone: 'info',
      title: task.title,
      sub: `Projects · was due ${new Date(task.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
      href: '/tasks',
      action: 'Open',
    });
  });
  if (mySummary && mySummary.open_tasks_count - (mySummary.overdue_tasks_count || 0) > 0) {
    const rest = mySummary.open_tasks_count - (mySummary.overdue_tasks_count || 0);
    today.push({
      key: 'open-tasks',
      icon: ListTodo,
      tone: 'info',
      title: `${plural(rest, 'open task', 'open tasks')} assigned to you`,
      sub: 'Projects · not yet due',
      href: '/tasks',
      action: 'See tasks',
    });
  }
  if ((arCounts.projects || 0) > 0) {
    today.push({
      key: 'projects',
      icon: CalendarClock,
      tone: 'warning',
      title: `${plural(arCounts.projects, 'project is', 'projects are')} past the end date`,
      sub: 'Projects · check timelines',
      href: '/projects',
      action: 'Open',
    });
  }
  if ((arCounts.leads || 0) > 0) {
    today.push({
      key: 'leads',
      icon: UserPlus,
      tone: 'success',
      title: `${plural(arCounts.leads, 'lead has', 'leads have')} gone quiet`,
      sub: 'Sales · no update in 14 days',
      href: '/crm',
      action: 'Open',
    });
  }
  if ((arCounts.payroll || 0) > 0) {
    today.push({
      key: 'payroll',
      icon: Banknote,
      tone: 'accent',
      title: `${plural(arCounts.payroll, 'payroll run is', 'payroll runs are')} awaiting sign-off`,
      sub: 'Money · draft or submitted',
      href: '/payroll',
      action: 'Review',
    });
  }

  const TODAY_LIMIT = 6;
  const todaySlice = today.slice(0, TODAY_LIMIT);
  const todayMore = today.length - todaySlice.length;

  // Sort unchecked items first, checked items neatly at the bottom
  const todaySorted = [
    ...todaySlice.filter((item) => !doneKeys.includes(item.key)),
    ...todaySlice.filter((item) => doneKeys.includes(item.key)),
  ];
  const doneCount = todaySlice.filter((item) => doneKeys.includes(item.key)).length;
  const remainingCount = todaySlice.length - doneCount;
  const progressPct = todaySlice.length > 0 ? Math.round((doneCount / todaySlice.length) * 100) : 0;

  // ── 2x2 Side Stat Tiles ──────────────────────────────────────────────────
  type SideTile = {
    key: string;
    label: string;
    value: string | number;
    tone: 'warning' | 'success' | 'info' | 'pink' | 'accent';
    icon: React.ElementType;
    href: string;
    help?: string;
  };
  const sideTiles: SideTile[] = [];

  if (revenueSummary) {
    const outstanding = arCounts.invoices_amount ?? revenueSummary.total_outstanding ?? 0;
    sideTiles.push({
      key: 'outstanding',
      label: 'Outstanding',
      value: formatCurrency(outstanding),
      tone: 'warning',
      icon: Receipt,
      href: '/invoices',
      help: 'Total unpaid invoice balance pending collection.',
    });
  }
  if (salesPipeline || pipelineSummary) {
    const pipelineVal = salesPipeline?.pipeline_value ?? pipelineSummary?.pipeline_value ?? 0;
    sideTiles.push({
      key: 'pipeline',
      label: 'Pipeline',
      value: formatCurrency(pipelineVal),
      tone: 'success',
      icon: Users,
      href: '/crm',
      help: 'Estimated value of open leads in the CRM pipeline.',
    });
  }
  if (projectsSummary) {
    const activeCount = projectsSummary.active_count || 0;
    const overdueCount = projectsSummary.overdue_count || 0;
    const onTrack = Math.max(0, activeCount - overdueCount);
    sideTiles.push({
      key: 'projects',
      label: 'Projects on track',
      value: `${onTrack} of ${activeCount}`,
      tone: 'info',
      icon: FolderOpen,
      href: '/projects',
      help: 'Running projects currently within their target end date.',
    });
  }
  if (utilisationSummary) {
    sideTiles.push({
      key: 'hours',
      label: 'Logged this month',
      value: `${Math.round(utilisationSummary.total_logged_hours || 0)} h`,
      tone: 'pink',
      icon: Clock,
      href: '/timesheets',
      help: `${utilisationSummary.avg_utilisation_pct?.toFixed(0) || 0}% team utilisation this month.`,
    });
  }

  // Fallback tiles for standard employees without finance/sales access
  if (sideTiles.length === 0 && mySummary) {
    sideTiles.push({
      key: 'my-tasks',
      label: 'My open tasks',
      value: mySummary.open_tasks_count,
      tone: 'accent',
      icon: ListTodo,
      href: '/tasks',
    });
    sideTiles.push({
      key: 'my-hours',
      label: 'Logged this month',
      value: `${Math.round(mySummary.hours_this_month)} h`,
      tone: 'pink',
      icon: Clock,
      href: '/timesheets',
    });
    sideTiles.push({
      key: 'my-attendance',
      label: 'Today',
      value: mySummary.attendance_today?.clocked_in
        ? 'Clocked in'
        : mySummary.attendance_today
          ? 'Clocked out'
          : 'Not started',
      tone: 'success',
      icon: Sun,
      href: '/attendance',
    });
    if (mySummary.overdue_tasks_count > 0) {
      sideTiles.push({
        key: 'my-overdue',
        label: 'Overdue tasks',
        value: mySummary.overdue_tasks_count,
        tone: 'warning',
        icon: AlertCircle,
        href: '/tasks',
      });
    }
  }

  const visibleTiles = sideTiles.slice(0, 4);

  // ── Header ───────────────────────────────────────────────────────────────
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (user?.name || '').split(' ')[0] || 'there';
  const todayLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED !== 'false';
  const allowedCreateActions = QUICK_CREATE_ACTIONS.filter((a) => hasPermission(a.permissions));

  return (
    <div className="home">
      <header className="home-head">
        <div>
          <p className="home-date">{todayLabel}</p>
          <h1 className="home-title">{greeting}, {firstName}</h1>
        </div>
        <div className="home-head-actions">
          {aiEnabled && (
            <Link href="/ai" className="btn home-btn-ghost">
              <Sparkles size={15} /> Ask AI
            </Link>
          )}
          {allowedCreateActions.length > 0 && (
            <div ref={newMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setNewMenuOpen((p) => !p)}
                aria-haspopup="menu"
                aria-expanded={newMenuOpen}
              >
                <Plus size={16} strokeWidth={2.5} /> New
              </button>
              {newMenuOpen && (
                <div className="quick-create-menu" role="menu">
                  <div className="quick-create-section-label">Create new</div>
                  {allowedCreateActions.map((action) => {
                    const Icon = action.icon;
                    return (
                      <Link
                        key={action.href}
                        href={action.href}
                        className="quick-create-item"
                        role="menuitem"
                        onClick={() => setNewMenuOpen(false)}
                      >
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 9,
                            background: action.color + '18',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={14} style={{ color: action.color }} />
                        </span>
                        {action.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {isError && (
        <div className="home-error" role="alert">
          <span><AlertCircle size={15} /> We couldn&apos;t load your summary.</span>
          <button onClick={() => refetch()} className="btn btn-secondary btn-sm">Try again</button>
        </div>
      )}

      <div className="home-grid">
        {/* Today */}
        <section className="card home-today" aria-labelledby="home-today-title">
          <div className="home-today-head">
            <h2 id="home-today-title">Today</h2>
            <span className="home-today-sub">
              {todaySlice.length === 0
                ? 'Nothing needs you right now'
                : remainingCount === 0
                  ? 'Everything checked off'
                  : `${plural(remainingCount, 'thing needs', 'things need')} you`}
            </span>
            {todaySlice.length > 0 && (
              <span className="home-progress" aria-label={`${doneCount} of ${todaySlice.length} done`}>
                {doneCount} of {todaySlice.length} done
                <span className="home-progress-track">
                  <span className="home-progress-fill" style={{ width: `${progressPct}%` }} />
                </span>
              </span>
            )}
          </div>

          {todaySlice.length === 0 ? (
            <div className="home-clear">
              <span className="home-ic tone-success"><CheckCircle2 size={22} /></span>
              <div>
                <strong>You&apos;re all caught up</strong>
                <p>No approvals, overdue work or follow-ups are waiting on you.</p>
              </div>
            </div>
          ) : (
            <ul className="home-list">
              {todaySorted.map((item) => {
                const Icon = item.icon;
                const isDone = doneKeys.includes(item.key);
                return (
                  <li key={item.key}>
                    <div className={`home-row${isDone ? ' is-done' : ''}`}>
                      <button
                        type="button"
                        className={`home-check${isDone ? ' done' : ''}`}
                        onClick={() => toggleDone(item.key)}
                        aria-label={isDone ? `Mark "${item.title}" not done` : `Mark "${item.title}" done`}
                        aria-pressed={isDone}
                      >
                        {isDone && <Check size={14} strokeWidth={3} />}
                      </button>
                      <Link href={item.href} className="home-row-link">
                        <span className={`home-ic ${isDone ? 'tone-muted' : `tone-${item.tone}`}`}>
                          <Icon size={19} />
                        </span>
                        <span className="home-row-text">
                          <span className="home-row-title">{item.title}</span>
                          {!isDone && <span className="home-row-sub">{item.sub}</span>}
                        </span>
                        {!isDone && (
                          <span className={`home-act${item.primary ? ' primary' : ''}`}>{item.action}</span>
                        )}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {todayMore > 0 && (
            <p className="home-more">and {todayMore} more in the details below</p>
          )}
        </section>

        {/* Numbers */}
        <div className="home-side">
          {canViewFinancial && revenueSummary && (
            <Link href="/reports/revenue" className="card home-money" aria-label={heroLabel}>
              <p className="home-label">{heroLabel}</p>
              <p className="home-big">{formatCurrency(heroValue)}</p>
              <p className={`home-delta ${heroDiff >= 0 ? 'up' : 'down'}`}>
                {heroDiff >= 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                {Math.abs(heroDiff).toFixed(0)}% vs {prevMonthName}
              </p>
              {sparkPaths && (
                <svg viewBox="0 0 388 74" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="homeSpark" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
                      <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={sparkPaths.area} fill="url(#homeSpark)" />
                  <path d={sparkPaths.line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              )}
            </Link>
          )}

          {visibleTiles.length > 0 && (
            <div className="home-tiles">
              {visibleTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <Link key={tile.key} href={tile.href} className="card home-tile" title={tile.help}>
                    <span className={`home-ic sm tone-${tile.tone}`}><Icon size={17} /></span>
                    <p className="home-tile-num">{tile.value}</p>
                    <p className="home-label">{tile.label}</p>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Briefing */}
      <AICommandCenter
        briefing={briefingQuery.data}
        isLoading={briefingQuery.isLoading}
        isError={briefingQuery.isError}
        onRetry={() => briefingQuery.refetch()}
        dashboardData={dashboardData}
        canViewFinancial={canViewFinancial}
        isProjectScoped={!!activeProjectId}
      />

      <h2 className="home-section">The details</h2>

      <div className="dash-grid-2" style={{ gridTemplateColumns: canViewFinancial ? 'repeat(2, minmax(0, 1fr))' : '1fr' }}>
        <AttentionRequired attentionData={dashboardData.attention_required || {}} />
        <FinancialOverview trends={trends} canViewFinancial={canViewFinancial} />
      </div>

      <div className="dash-grid-3">
        <ProjectHealth
          projects={dashboardData.project_health || []}
          projectsSummary={projectsSummary}
        />
        <SalesPipeline
          salesPipeline={salesPipeline}
          canViewSales={canViewSales}
          isProjectScoped={!!activeProjectId}
        />
        <TeamPerformance teamPerformance={dashboardData.team_performance || []} canViewFinancial={canViewFinancial} />
      </div>

      <div className="dash-grid-3">
        <TopClients
          topClients={topClients}
          projects={dashboardData.project_health || []}
          canViewFinancial={canViewFinancial}
        />
        <WhosInToday
          presenceData={presenceQuery.data}
          isLoading={presenceQuery.isLoading}
          isError={presenceQuery.isError}
          onRetry={() => presenceQuery.refetch()}
          canViewTeamAttendance={canViewTeamAttendance}
          isProjectScoped={!!activeProjectId}
        />
        <ActivityFeed alertsList={dashboardData.alerts_list || []} />
      </div>
    </div>
  );
}

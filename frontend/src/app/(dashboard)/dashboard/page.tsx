'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { reports, attendanceApi, DashboardBriefing, TeamAttendanceEntry } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { formatCurrency } from '@/lib/utils';
import {
  TrendingUp,
  Users,
  DollarSign,
  Briefcase,
  Clock,
  Award,
  CreditCard,
  UserPlus,
  Banknote,
  Layers,
  FileCheck,
  CheckSquare,
  ListTodo,
  Sun,
  ShieldCheck,
  AlertCircle,
  FolderOpen,
  Sparkles,
  Receipt,
  CalendarClock,
  CheckCircle2,
  LogIn,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';

// Imports of new V2 components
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

import { toArr, KpiCard } from '@/components/dashboard/shared';

import { useWorkspace } from '@/providers/WorkspaceProvider';

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { activeProjectId } = useWorkspace();
  const now = new Date();
  const currentMonthName = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const perms = user?.permissions || [];
  const canViewFinancial = perms.includes('reports.view_financial');
  const canViewTeamAttendance = perms.includes('attendance.view_all');

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: dashboardData = {}, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'summary', activeProjectId],
    queryFn: async () => {
      const d = (await reports.getDashboardSummary(activeProjectId ? { project_id: activeProjectId } : undefined)).data;
      if (d.financial_trends)                   d.financial_trends = toArr(d.financial_trends);
      if (d.this_month_revenue?.top_clients)     d.this_month_revenue.top_clients = toArr(d.this_month_revenue.top_clients);
      if (d.this_month_expenses?.categories)     d.this_month_expenses.categories = toArr(d.this_month_expenses.categories);
      if (d.team_performance)                    d.team_performance = toArr(d.team_performance);
      if (d.project_health)                      d.project_health = toArr(d.project_health);
      if (d.alerts_list)                         d.alerts_list = toArr(d.alerts_list);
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
  const trends: any[] = dashboardData.financial_trends || [];
  const currentMonthTrend = trends.length > 0 ? trends[trends.length - 1] : null;

  const revenueSummary = dashboardData.this_month_revenue?.summary;
  const thisMonthRevenue = revenueSummary?.total_invoiced || 0;
  const lastMonthRevenue = dashboardData.last_month_revenue?.summary?.total_invoiced || 0;
  const revDiff = lastMonthRevenue > 0 ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100 : 0;
  const expenses = dashboardData.this_month_expenses?.summary?.total_approved || 0;
  const payrollThisMonth = currentMonthTrend?.payroll || 0;
  
  const netProfit = thisMonthRevenue - expenses - payrollThisMonth;
  const margin = thisMonthRevenue > 0 ? (netProfit / thisMonthRevenue) * 100 : 0;
  const outstanding = revenueSummary?.total_outstanding || 0;
  const invoiceCount = revenueSummary?.invoice_count || 0;
  const topClients = dashboardData.this_month_revenue?.top_clients || [];

  const projectsSummary = dashboardData.projects_summary;
  const utilisationSummary = dashboardData.this_month_utilisation?.summary;
  const pipelineSummary = dashboardData.this_month_pipeline?.summary;
  const salesPipeline = dashboardData.sales_pipeline;
  const mySummary = dashboardData.my_summary;
  const arCounts = dashboardData.attention_required?.counts || {};

  const revenueSpark = trends.map((t: any) => t.revenue);
  const profitSpark = trends.map((t: any) => t.profit);

  // ── KPI cards configuration ──────────────────────────────────────────────
  const kpis: KpiCard[] = [];
  if (revenueSummary) {
    kpis.push({
      label: 'Revenue', value: formatCurrency(thisMonthRevenue),
      trend: revDiff >= 0 ? 'up' : 'down', badge: `${revDiff >= 0 ? '+' : ''}${revDiff.toFixed(1)}%`, sub: 'vs last month',
      icon: DollarSign, color: '#7c3aed', sparklineData: revenueSpark.length > 1 ? revenueSpark : undefined,
      help: 'Total amount invoiced to clients this month (billed, not necessarily collected yet). The badge compares it with last month; the small line is the real 6-month history.',
    });
    kpis.push({
      label: 'Net Profit', value: formatCurrency(netProfit),
      trend: netProfit >= 0 ? 'up' : 'down', badge: `${margin.toFixed(0)}% margin`, sub: 'rev − expenses − payroll',
      icon: Award, color: '#10b981', sparklineData: profitSpark.length > 1 ? profitSpark : undefined,
      help: 'This month\'s revenue minus approved expenses minus payroll cost — the same formula as the Margins table. The badge shows profit as a percentage of revenue.',
    });
    kpis.push({
      label: 'Outstanding', value: formatCurrency(outstanding),
      trend: outstanding > 0 ? 'down' : 'up', badge: `${invoiceCount} billed`, sub: 'pending collection',
      icon: CreditCard, color: '#f59e0b',
      help: 'Money billed on invoices issued this month that clients haven\'t paid yet. The badge is the number of invoices issued this month. Chase overdue ones under Attention Required.',
    });
  }
  if (dashboardData.active_clients_count !== undefined) {
    kpis.push({
      label: 'Active Clients', value: dashboardData.active_clients_count,
      trend: 'flat', badge: activeProjectId ? 'contracts live (Org-wide)' : 'contracts live', sub: 'in engagement',
      icon: Users, color: '#3b82f6',
      help: 'Total number of clients with active contracts/workorders in the agency.',
    });
  }
  if (pipelineSummary) {
    kpis.push({
      label: 'Pipeline Value', value: formatCurrency(pipelineSummary.pipeline_value || 0),
      trend: 'flat', badge: activeProjectId ? `${pipelineSummary.pending_leads || 0} open leads (Org-wide)` : `${pipelineSummary.pending_leads || 0} open leads`, sub: 'sales opportunities',
      icon: TrendingUp, color: '#3b82f6',
      help: 'The estimated financial value of all open deals/opportunities in the CRM pipeline.',
    });
  }
  if (projectsSummary) {
    kpis.push({
      label: 'Active Projects', value: projectsSummary.active_count || 0,
      trend: (projectsSummary.overdue_count || 0) > 0 ? 'down' : 'up',
      badge: `${projectsSummary.overdue_count || 0} overdue`, sub: activeProjectId ? 'project scope' : 'in progress',
      icon: Briefcase, color: '#7c3aed',
      help: 'Projects currently in progress. The badge shows how many have passed their end date.',
    });
  }
  if (utilisationSummary) {
    kpis.push({
      label: 'Team Utilisation', value: `${utilisationSummary.avg_utilisation_pct?.toFixed(0)}%`,
      trend: utilisationSummary.avg_utilisation_pct >= 75 ? 'up' : 'down',
      badge: `${Math.round(utilisationSummary.total_logged_hours)}h logged`, sub: 'vs capacity',
      icon: Clock, color: '#10b981',
      help: 'Average billable/logged hours divided by expected hours across all active staff this month.',
    });
  }

  // Fallback for standard employees with no financial/CRM visibility
  if (kpis.length === 0 && mySummary) {
    kpis.push({
      label: 'My Open Tasks', value: mySummary.open_tasks_count,
      trend: 'flat', badge: `${mySummary.overdue_tasks_count} overdue`, sub: 'assigned to you',
      icon: ListTodo, color: '#7c3aed',
      help: 'Tasks assigned to you that aren\'t completed yet. The badge counts how many are past their due date.',
    });
    kpis.push({
      label: 'My Hours This Month', value: `${Math.round(mySummary.hours_this_month)}h`,
      trend: 'flat', badge: 'timesheets', sub: 'logged so far',
      icon: Clock, color: '#10b981',
      help: 'Hours you\'ve logged on timesheets this month (drafts included, rejected entries excluded).',
    });
    kpis.push({
      label: 'Today', value: mySummary.attendance_today?.clocked_in ? 'Clocked In' : (mySummary.attendance_today ? 'Clocked Out' : 'Not Clocked In'),
      trend: 'flat', badge: mySummary.attendance_today?.status || '—', sub: 'attendance',
      icon: Sun, color: '#f59e0b',
      help: 'Your attendance status for today. Clock in and out from the Attendance page.',
    });
  }

  // ── Today: the short list of things that need this person ───────────────
  // Every row comes from live counts the API already scopes to what this
  // user may act on, and each one links straight to where it gets done.
  type TodayItem = {
    key: string; icon: React.ElementType; tone: 'accent' | 'success' | 'warning' | 'danger' | 'info';
    title: string; sub: string; href: string; action: string; primary?: boolean;
  };
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const today: TodayItem[] = [];

  if (mySummary && !mySummary.attendance_today) {
    today.push({
      key: 'clock-in', icon: LogIn, tone: 'accent', title: 'Clock in for today',
      sub: 'Team · your attendance has not started', href: '/attendance', action: 'Clock in', primary: true,
    });
  }
  if ((arCounts.approvals || 0) > 0) {
    const approvalsHref = perms.includes('timesheets.approve') ? '/timesheets/approvals'
      : perms.includes('expenses.approve') ? '/expenses' : '/quotes';
    today.push({
      key: 'approvals', icon: CheckCircle2, tone: 'info',
      title: `${plural(arCounts.approvals, 'approval is', 'approvals are')} waiting on you`,
      sub: 'Quotes, expenses and timesheets you can sign off', href: approvalsHref, action: 'Review',
      primary: today.length === 0,
    });
  }
  if ((arCounts.invoices || 0) > 0) {
    today.push({
      key: 'invoices', icon: Receipt, tone: 'warning',
      title: `Follow up on ${plural(arCounts.invoices, 'overdue invoice', 'overdue invoices')}`,
      sub: `Money · ${formatCurrency(arCounts.invoices_amount || 0)} outstanding`, href: '/invoices', action: 'Open list',
    });
  }
  (mySummary?.overdue_tasks || []).slice(0, 3).forEach((task: any) => {
    today.push({
      key: `task-${task.id}`, icon: CheckSquare, tone: 'danger', title: task.title,
      sub: `Projects · was due ${new Date(task.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
      href: '/tasks', action: 'Open',
    });
  });
  if (mySummary && mySummary.open_tasks_count - (mySummary.overdue_tasks_count || 0) > 0) {
    const rest = mySummary.open_tasks_count - (mySummary.overdue_tasks_count || 0);
    today.push({
      key: 'open-tasks', icon: ListTodo, tone: 'accent',
      title: `${plural(rest, 'open task', 'open tasks')} assigned to you`,
      sub: 'Projects · not yet due', href: '/tasks', action: 'See tasks',
    });
  }
  if ((arCounts.projects || 0) > 0) {
    today.push({
      key: 'projects', icon: CalendarClock, tone: 'warning',
      title: `${plural(arCounts.projects, 'project is', 'projects are')} past the end date`,
      sub: 'Projects · check timelines', href: '/projects', action: 'Open',
    });
  }
  if ((arCounts.leads || 0) > 0) {
    today.push({
      key: 'leads', icon: UserPlus, tone: 'success',
      title: `${plural(arCounts.leads, 'lead has', 'leads have')} gone quiet`,
      sub: 'Sales · no update in 14 days', href: '/crm', action: 'Open',
    });
  }
  if ((arCounts.payroll || 0) > 0) {
    today.push({
      key: 'payroll', icon: Banknote, tone: 'info',
      title: `${plural(arCounts.payroll, 'payroll run is', 'payroll runs are')} awaiting sign-off`,
      sub: 'Money · draft or submitted', href: '/payroll', action: 'Review',
    });
  }

  // Keep the list short enough to act on; the rest is in the details below.
  const TODAY_LIMIT = 6;
  const todayShown = today.slice(0, TODAY_LIMIT);
  const todayMore = today.length - todayShown.length;

  // ── Header and side tiles ────────────────────────────────────────────────
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (user?.name || '').split(' ')[0] || 'there';
  const todayLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED !== 'false';

  const headline = revenueSummary ? kpis[0] : null;
  const tiles = (headline ? kpis.slice(1) : kpis).slice(0, 4);

  const spark = revenueSpark.length > 1 ? revenueSpark : null;
  let sparkLine = '';
  let sparkArea = '';
  if (spark) {
    const max = Math.max(...spark, 1);
    const min = Math.min(...spark, 0);
    const range = max - min || 1;
    const pts = spark.map((v: number, i: number) => {
      const x = (i / (spark.length - 1)) * 100;
      const y = 34 - ((v - min) / range) * 28;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    sparkLine = `M${pts.join(' L')}`;
    sparkArea = `${sparkLine} L100,40 L0,40 Z`;
  }

  return (
    <div className="home">
      <header className="home-head">
        <div>
          <p className="home-date">{todayLabel}</p>
          <h1 className="home-title">{greeting}, {firstName}</h1>
        </div>
        {aiEnabled && (
          <Link href="/ai" className="btn btn-secondary">
            <Sparkles size={15} /> Ask AI
          </Link>
        )}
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
            <span>{today.length === 0 ? 'Nothing needs you right now' : `${plural(today.length, 'thing needs', 'things need')} you`}</span>
          </div>
          {today.length === 0 ? (
            <div className="home-clear">
              <span className="home-ic tone-success"><CheckCircle2 size={22} /></span>
              <div>
                <strong>You&apos;re all caught up</strong>
                <p>No approvals, overdue work or follow-ups are waiting on you.</p>
              </div>
            </div>
          ) : (
            <ul className="home-list">
              {todayShown.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link href={item.href} className="home-row">
                      <span className={`home-ic tone-${item.tone}`}><Icon size={19} /></span>
                      <span className="home-row-text">
                        <span className="home-row-title">{item.title}</span>
                        <span className="home-row-sub">{item.sub}</span>
                      </span>
                      <span className={`home-act${item.primary ? ' primary' : ''}`}>{item.action}</span>
                    </Link>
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
          {headline && (
            <section className="card home-money" aria-label="Invoiced this month">
              <p className="home-label">Invoiced in {currentMonthName}</p>
              <p className="home-big">{headline.value}</p>
              <p className={`home-delta ${revDiff >= 0 ? 'up' : 'down'}`}>
                {revDiff >= 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                {Math.abs(revDiff).toFixed(0)}% vs last month
              </p>
              {spark && (
                <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="homeSpark" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
                      <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={sparkArea} fill="url(#homeSpark)" />
                  <path d={sparkLine} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                </svg>
              )}
            </section>
          )}
          {tiles.length > 0 && (
            <div className="home-tiles">
              {tiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <div key={tile.label} className="card home-tile" title={tile.help}>
                    <span className="home-ic sm" style={{ background: `${tile.color}1f`, color: tile.color }}><Icon size={17} /></span>
                    <p className="home-tile-num">{tile.value}</p>
                    <p className="home-label">{tile.label}</p>
                    {tile.badge && <p className="home-tile-sub">{tile.badge}</p>}
                  </div>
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
          canViewSales={perms.includes('reports.view_sales')}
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

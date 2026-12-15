'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useModal } from '@/providers/ModalProvider';
import Link from 'next/link';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { invoices as invoicesApi, payments as paymentsApi, getApiErrorMessage } from '@/lib/api';
import type { Invoice, Payment } from '@/lib/api';
import { useToast } from '@/hooks/useToast';
import {
  Plus, Search, Receipt, Eye, CheckCircle2, Send, AlertCircle,
  X, LayoutGrid, List, Trash2, CreditCard, AlertTriangle,
  Download, MoreHorizontal, Pencil, Banknote,
} from 'lucide-react';
import { formatCurrency, formatDate, getInitials } from '@/lib/utils';
import { useWorkspace } from '@/providers/WorkspaceProvider';
import { HelpIcon } from '@/components/ui/HelpIcon';
import { HowToUseGuide } from '@/components/ui/HowToUseGuide';
import { statusBadgeConfig } from '@/components/ui/StatusBadge';

const INVOICES_HOWTO = {
  overview: 'An invoice is the official bill you send a client for agreed work or services. This page lists every invoice, shows how much has been collected, and lets you record payments as money comes in.',
  sections: [
    {
      heading: 'Getting started',
      items: [
        'Click "New invoice" (top right) to build a new bill for a client.',
        'Every invoice moves through statuses: Draft → Pending Review → Pending Approval → Approved → Sent. Once money comes in it becomes Partially Paid, then Paid. If the due date passes unpaid, it shows Overdue.',
        'Use the search box to find an invoice by number, client name, or title, and the status chips to narrow the list.',
        'Switch to "Payments" to see every payment recorded, newest first.',
      ],
    },
    {
      heading: 'Recording payments & reminders',
      items: [
        'Click "Send reminder" on any sent or overdue invoice to email the client with the PDF attached.',
        'Open the ••• menu on any row and pick "Record payment" to log a full or partial payment.',
        'A payment can never be larger than the invoice\'s outstanding balance.',
      ],
    },
  ],
};

function resolveCurrencyCode(currency: any): string {
  if (!currency) return 'INR';
  if (typeof currency === 'string') return currency;
  if (typeof currency === 'object') {
    return currency.code ?? currency.currency_code ?? currency.symbol ?? 'INR';
  }
  return 'INR';
}

const INVOICE_STATUSES: Array<{ value: Invoice['status']; label: string }> = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'sent', label: 'Sent' },
  { value: 'paid', label: 'Paid' },
  { value: 'draft', label: 'Draft' },
  { value: 'partially_paid', label: 'Partially Paid' },
  { value: 'approved', label: 'Approved' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'void', label: 'Void' },
  { value: 'cancelled', label: 'Cancelled' },
];

const AVATAR_TONES = ['tone-info', 'tone-pink', 'tone-success', 'tone-warning', 'tone-accent'] as const;
function toneForName(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function formatShortDayMonth(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getLateDaysCount(due: string): number {
  return Math.floor((Date.now() - new Date(due).getTime()) / 86400000);
}

export default function InvoicesDashboard() {
  const { confirm } = useModal();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { getPagePreference, setPagePreference, isLoaded: workspaceLoaded } = useWorkspace();
  const [isInitialized, setIsInitialized] = useState(false);

  const [activeTab, setActiveTab] = useState<'invoices' | 'payments'>('invoices');
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [sendingReminderId, setSendingReminderId] = useState<number | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [remindedMap, setRemindedMap] = useState<Record<number, string>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem('creativals_invoice_reminders');
      if (raw) setRemindedMap(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    if (openMenuId !== null) {
      document.addEventListener('click', closeMenu);
      return () => document.removeEventListener('click', closeMenu);
    }
  }, [openMenuId]);

  useEffect(() => {
    if (!workspaceLoaded || isInitialized) return;
    const saved = getPagePreference<any>('invoices', null);
    if (saved) {
      if (saved.activeTab) setActiveTab(saved.activeTab);
      if (saved.viewMode) setViewMode(saved.viewMode);
      if (saved.searchQuery != null) setSearchQuery(String(saved.searchQuery));
      if (saved.statusFilter != null) setStatusFilter(String(saved.statusFilter));
    }
    setIsInitialized(true);
  }, [workspaceLoaded, isInitialized, getPagePreference]);

  useEffect(() => {
    if (!isInitialized) return;
    setPagePreference('invoices', { activeTab, viewMode, searchQuery, statusFilter });
  }, [isInitialized, activeTab, viewMode, searchQuery, statusFilter, setPagePreference]);

  // Record Payment drawer states
  const [paymentDrawerOpen, setPaymentDrawerOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState<string>(todayStr);
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'card' | 'upi' | 'cash' | 'cheque'>('bank_transfer');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentError, setPaymentError] = useState('');

  const { data, isLoading: isLoadingInvoices } = useQuery({
    queryKey: ['invoices_dashboard'],
    queryFn: async () => {
      const res = await invoicesApi.list({ per_page: 200 });
      const apiInvoices = res.data?.data || [];

      const paymentsList: Payment[] = [];
      apiInvoices.forEach((inv) => {
        if (inv.payments) {
          inv.payments.forEach((p) => {
            paymentsList.push({ ...p, invoice: inv });
          });
        }
      });
      paymentsList.sort((a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime());

      return { invoices: apiInvoices, payments: paymentsList };
    },
  });

  const allInvoices = data?.invoices || [];
  const allPayments = data?.payments || [];

  const isRowOverdue = (inv: Invoice) => {
    if (inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'void' || inv.due_amount <= 0) return false;
    return inv.status === 'overdue' || getLateDaysCount(inv.due_date) > 0;
  };

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allInvoices.filter((inv) => {
      const clientName = inv.client?.name || '';
      const matchesSearch =
        !q ||
        inv.invoice_number.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'overdue' ? isRowOverdue(inv) : inv.status === statusFilter);

      return matchesSearch && matchesStatus;
    });
  }, [allInvoices, searchQuery, statusFilter]);

  // Summary Metrics
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const collectedThisMonthPayments = allPayments
    .filter((p) => String(p.payment_date || '').startsWith(monthPrefix))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const totalCollected = allInvoices
    .filter((inv) => inv.status !== 'cancelled' && inv.status !== 'void')
    .reduce((sum, inv) => sum + Number(inv.paid_amount || 0), 0);

  const collectedCardAmount = collectedThisMonthPayments > 0 ? collectedThisMonthPayments : totalCollected;
  const collectedCardLabel = collectedThisMonthPayments > 0 ? 'Collected this month' : 'Payments collected';

  const sentAwaitingAmount = allInvoices
    .filter((inv) => ['sent', 'approved', 'partially_paid'].includes(inv.status) && !isRowOverdue(inv))
    .reduce((sum, inv) => sum + Number(inv.due_amount || 0), 0);

  const overdueList = allInvoices.filter(isRowOverdue);
  const totalOverdue = overdueList.reduce((sum, inv) => sum + Number(inv.due_amount || 0), 0);

  // Trigger Record Payment
  const openPaymentDrawer = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setPaymentAmount(invoice.due_amount);
    setPaymentDate(todayStr);
    setPaymentMethod('bank_transfer');
    setPaymentRef('');
    setPaymentNotes('');
    setPaymentError('');
    setPaymentDrawerOpen(true);
  };

  const closePaymentDrawer = () => {
    setPaymentDrawerOpen(false);
    setSelectedInvoice(null);
  };

  const recordPaymentMutation = useMutation({
    mutationFn: (vars: { invoiceId: number; data: any }) => paymentsApi.create(vars.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices_dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showToast('Payment recorded', 'success');
      closePaymentDrawer();
    },
    onError: (err: any) => {
      setPaymentError(getApiErrorMessage(err, 'Failed to record payment.'));
    },
  });

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;

    if (paymentAmount <= 0) {
      setPaymentError('Payment amount must be greater than zero.');
      return;
    }

    if (paymentAmount > selectedInvoice.due_amount) {
      setPaymentError(`Payment amount cannot exceed outstanding balance of ${formatCurrency(selectedInvoice.due_amount, selectedInvoice.currency)}`);
      return;
    }

    recordPaymentMutation.mutate({
      invoiceId: selectedInvoice.id,
      data: {
        invoice_id: selectedInvoice.id,
        amount: Number(paymentAmount),
        payment_method: paymentMethod,
        transaction_reference: paymentRef || undefined,
        payment_date: paymentDate,
        notes: paymentNotes || undefined,
      },
    });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => invoicesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices_dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showToast('Invoice deleted', 'success');
    },
    onError: (err: any) => {
      showToast(getApiErrorMessage(err, 'Failed to delete invoice.'), 'error');
    },
  });

  const handleDeleteInvoice = async (id: number) => {
    if (await confirm({ message: 'Are you sure you want to delete this invoice?', variant: 'danger' })) {
      deleteMutation.mutate(id);
    }
  };

  const handleSendReminder = async (inv: Invoice) => {
    setSendingReminderId(inv.id);
    try {
      await invoicesApi.send(inv.id);
      const next = { ...remindedMap, [inv.id]: todayStr };
      setRemindedMap(next);
      try { localStorage.setItem('creativals_invoice_reminders', JSON.stringify(next)); } catch {}
      showToast(`Reminder sent to ${inv.client?.name || inv.invoice_number}`, 'success');
    } catch (err: any) {
      showToast(getApiErrorMessage(err, 'Failed to send reminder email.'), 'error');
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleDownloadPdf = async (inv: Invoice) => {
    try {
      const res = await invoicesApi.downloadPdf(inv.id);
      const url = window.URL.createObjectURL(new Blob([res.data as any], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${inv.invoice_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(getApiErrorMessage(err, 'Failed to download PDF.'), 'error');
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Invoice #', 'Client', 'Title', 'Issue Date', 'Due Date', 'Total Amount', 'Paid Amount', 'Balance Due', 'Status'],
      ...filteredInvoices.map((inv) => [
        inv.invoice_number,
        inv.client?.name || '',
        inv.title,
        inv.issue_date,
        inv.due_date,
        String(inv.total_amount),
        String(inv.paid_amount),
        String(inv.due_amount),
        inv.status,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `invoices_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const renderStatusDotBadge = (inv: Invoice) => {
    const isPaid = inv.status === 'paid' || (inv.due_amount <= 0 && !['draft', 'void', 'cancelled'].includes(inv.status));
    if (isRowOverdue(inv)) {
      const late = Math.max(1, getLateDaysCount(inv.due_date));
      const tone = late >= 10 ? 'tone-danger' : 'tone-warning';
      return <span className={`dot-badge ${tone}`}>{late} {late === 1 ? 'day' : 'days'} late</span>;
    }
    if (isPaid) return <span className="dot-badge tone-success">Paid</span>;
    if (inv.status === 'sent') return <span className="dot-badge tone-info">Sent</span>;
    if (inv.status === 'partially_paid') return <span className="dot-badge tone-warning">Partially paid</span>;
    if (inv.status === 'approved') return <span className="dot-badge tone-accent">Approved</span>;
    if (inv.status === 'pending_review' || inv.status === 'pending_approval') {
      return <span className="dot-badge tone-warning">{statusBadgeConfig('invoice', inv.status).label}</span>;
    }
    return <span className="dot-badge tone-muted">{statusBadgeConfig('invoice', inv.status).label}</span>;
  };

  const countForStatus = (val: Invoice['status']) =>
    val === 'overdue' ? overdueList.length : allInvoices.filter((inv) => inv.status === val).length;

  return (
    <div className="calm-page">
      {/* Header */}
      <header className="calm-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <h1 className="calm-title">Invoices</h1>
          <HelpIcon
            title="Invoices"
            content={{
              what: 'An invoice is the official bill you send a client for agreed work. This page lists all invoices and payments recorded against them.',
              why: 'It is the single place to see what has been collected, what is awaiting payment, and what is overdue.',
              when: 'Create an invoice once work or a milestone is agreed, send reminders on overdue bills, and record payments as they arrive.',
            }}
          />
        </div>
        <div className="calm-head-actions">
          <HowToUseGuide moduleKey="invoices" title="How to Use" content={INVOICES_HOWTO} />
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn home-btn-ghost"
            disabled={filteredInvoices.length === 0}
          >
            <Download size={15} /> Export
          </button>
          <Link href="/invoices/create" className="btn btn-primary">
            <Plus size={16} strokeWidth={2.5} /> New invoice
          </Link>
        </div>
      </header>

      {/* 3-Card Summary Row */}
      <div className="sumrow">
        <button
          type="button"
          className={`card sum-card is-clickable${activeTab === 'invoices' && statusFilter === 'paid' ? ' is-active' : ''}`}
          onClick={() => {
            setActiveTab('invoices');
            setStatusFilter((prev) => (prev === 'paid' ? 'all' : 'paid'));
          }}
        >
          <span className="home-ic tone-success"><CheckCircle2 size={19} /></span>
          <div>
            <div className="sum-card-num">{formatCurrency(collectedCardAmount)}</div>
            <div className="sum-card-lbl">{collectedCardLabel}</div>
          </div>
        </button>

        <button
          type="button"
          className={`card sum-card is-clickable${activeTab === 'invoices' && statusFilter === 'sent' ? ' is-active' : ''}`}
          onClick={() => {
            setActiveTab('invoices');
            setStatusFilter((prev) => (prev === 'sent' ? 'all' : 'sent'));
          }}
        >
          <span className="home-ic tone-info"><Send size={19} /></span>
          <div>
            <div className="sum-card-num">{formatCurrency(sentAwaitingAmount)}</div>
            <div className="sum-card-lbl">Sent, awaiting payment</div>
          </div>
        </button>

        <button
          type="button"
          className={`card sum-card is-clickable${activeTab === 'invoices' && statusFilter === 'overdue' ? ' is-active' : ''}`}
          onClick={() => {
            setActiveTab('invoices');
            setStatusFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'));
          }}
        >
          <span className="home-ic tone-warning"><AlertCircle size={19} /></span>
          <div>
            <div className="sum-card-num">{formatCurrency(totalOverdue)}</div>
            <div className="sum-card-lbl">Overdue · {overdueList.length} {overdueList.length === 1 ? 'invoice' : 'invoices'}</div>
          </div>
        </button>
      </div>

      {/* Toolbar */}
      <div className="calm-toolbar">
        {activeTab === 'invoices' ? (
          <div className="seg" role="tablist" aria-label="Filter invoices by status">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'all'}
              className={`seg-item${statusFilter === 'all' ? ' active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All <span className="seg-count">{allInvoices.length}</span>
            </button>
            {INVOICE_STATUSES.map((s) => {
              const count = countForStatus(s.value);
              if (count === 0 && statusFilter !== s.value && !['overdue', 'sent', 'paid', 'draft'].includes(s.value)) {
                return null;
              }
              return (
                <button
                  key={s.value}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === s.value}
                  className={`seg-item${statusFilter === s.value ? ' active' : ''}`}
                  onClick={() => setStatusFilter(s.value)}
                >
                  {s.label} <span className="seg-count">{count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="seg">
            <button type="button" className="seg-item" onClick={() => setActiveTab('invoices')}>
              Invoices <span className="seg-count">{allInvoices.length}</span>
            </button>
            <button type="button" className="seg-item active" onClick={() => setActiveTab('payments')}>
              Payments received <span className="seg-count">{allPayments.length}</span>
            </button>
          </div>
        )}

        <div className="calm-toolbar-right">
          {activeTab === 'invoices' && (
            <div className="calm-search">
              <Search size={15} className="calm-search-icon" />
              <input
                type="text"
                placeholder="Find a client or invoice"
                aria-label="Find a client or invoice"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="calm-search-input"
              />
            </div>
          )}

          <div className="seg" aria-label="View mode">
            <button
              type="button"
              className={`seg-item${activeTab === 'invoices' && viewMode === 'table' ? ' active' : ''}`}
              onClick={() => { setActiveTab('invoices'); setViewMode('table'); }}
              title="List view"
              style={{ padding: '0.375rem 0.75rem' }}
            >
              <List size={15} />
            </button>
            <button
              type="button"
              className={`seg-item${activeTab === 'invoices' && viewMode === 'board' ? ' active' : ''}`}
              onClick={() => { setActiveTab('invoices'); setViewMode('board'); }}
              title="Board view"
              style={{ padding: '0.375rem 0.75rem' }}
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              className={`seg-item${activeTab === 'payments' ? ' active' : ''}`}
              onClick={() => setActiveTab('payments')}
              title="Payments log"
              style={{ padding: '0.375rem 0.75rem' }}
            >
              <Banknote size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Invoices Table View */}
      {activeTab === 'invoices' && viewMode === 'table' && (
        isLoadingInvoices ? (
          <div className="card calm-table-card">
            <SkeletonTable rows={5} cols={6} />
          </div>
        ) : filteredInvoices.length === 0 ? (
          <EmptyState
            title="No invoices found"
            description="Try adjusting your filter or search query, or create a new invoice."
            action={
              <Link href="/invoices/create" className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
                New invoice
              </Link>
            }
          />
        ) : (
          <div className="card calm-table-card">
            <div className="calm-table-scroll">
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Invoice</th>
                    <th>Due</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map((inv) => {
                    const clientName = inv.client?.name || 'Client';
                    const subtitle = inv.title || inv.items?.[0]?.service?.name || inv.items?.[0]?.description || 'Services';
                    const isPaid = inv.status === 'paid' || (inv.due_amount <= 0 && !['draft', 'void', 'cancelled'].includes(inv.status));
                    const canRemind = !isPaid && ['overdue', 'sent', 'partially_paid', 'approved'].includes(inv.status);
                    const remindedToday = remindedMap[inv.id] === todayStr;

                    return (
                      <tr key={inv.id}>
                        <td style={{ minWidth: 220 }}>
                          <Link href={`/invoices/${inv.id}`} className="who-cell">
                            <span className={`who-avatar ${toneForName(clientName)}`}>
                              {getInitials(clientName)}
                            </span>
                            <span style={{ minWidth: 0 }}>
                              <div className="who-name">{clientName}</div>
                              <div className="who-sub">{subtitle}</div>
                            </span>
                          </Link>
                        </td>
                        <td>
                          <Link href={`/invoices/${inv.id}`} style={{ color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                          {formatShortDayMonth(inv.due_date)}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
                            {formatCurrency(inv.total_amount, inv.currency)}
                          </div>
                          {!isPaid && inv.paid_amount > 0 && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {formatCurrency(inv.due_amount, inv.currency)} due
                            </div>
                          )}
                        </td>
                        <td>{renderStatusDotBadge(inv)}</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem', position: 'relative' }}>
                            {canRemind ? (
                              <button
                                type="button"
                                disabled={remindedToday || sendingReminderId === inv.id}
                                onClick={() => handleSendReminder(inv)}
                                className={`row-act${remindedToday ? '' : ' primary'}`}
                              >
                                {sendingReminderId === inv.id
                                  ? 'Sending…'
                                  : remindedToday
                                    ? 'Reminded today'
                                    : 'Send reminder'}
                              </button>
                            ) : !isPaid && inv.status !== 'cancelled' && inv.status !== 'void' ? (
                              <Link href={`/invoices/${inv.id}`} className="row-act">
                                Review
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(inv)}
                                className="row-act"
                              >
                                Download
                              </button>
                            )}

                            <button
                              type="button"
                              className="tnav-icon-btn"
                              style={{ width: 32, height: 32 }}
                              aria-label={`More actions for ${inv.invoice_number}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId((cur) => (cur === inv.id ? null : inv.id));
                              }}
                            >
                              <MoreHorizontal size={16} />
                            </button>

                            {openMenuId === inv.id && (
                              <div
                                className="topbar-user-menu"
                                role="menu"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  position: 'absolute',
                                  right: 0,
                                  top: '100%',
                                  marginTop: 6,
                                  minWidth: 190,
                                  padding: '0.375rem',
                                  zIndex: 40,
                                  textAlign: 'left',
                                }}
                              >
                                {!isPaid && inv.status !== 'cancelled' && inv.status !== 'void' && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="topbar-menu-item"
                                    onClick={() => { setOpenMenuId(null); openPaymentDrawer(inv); }}
                                  >
                                    <CreditCard size={15} /> Record payment
                                  </button>
                                )}
                                <Link
                                  href={`/invoices/${inv.id}`}
                                  role="menuitem"
                                  className="topbar-menu-item"
                                  onClick={() => setOpenMenuId(null)}
                                >
                                  <Eye size={15} /> View details
                                </Link>
                                <Link
                                  href={`/invoices/create?editId=${inv.id}`}
                                  role="menuitem"
                                  className="topbar-menu-item"
                                  onClick={() => setOpenMenuId(null)}
                                >
                                  <Pencil size={15} /> Edit invoice
                                </Link>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="topbar-menu-item"
                                  onClick={() => { setOpenMenuId(null); handleDownloadPdf(inv); }}
                                >
                                  <Download size={15} /> Download PDF
                                </button>
                                <div className="topbar-menu-divider" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="topbar-menu-item danger"
                                  onClick={() => { setOpenMenuId(null); handleDeleteInvoice(inv.id); }}
                                >
                                  <Trash2 size={15} /> Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Board View */}
      {activeTab === 'invoices' && viewMode === 'board' && (
        <div style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '1rem' }}>
          {INVOICE_STATUSES.map((col) => {
            const columnInvoices = filteredInvoices.filter((inv) => inv.status === col.value);
            return (
              <div key={col.value} className="card" style={{ display: 'flex', flexDirection: 'column', minWidth: '240px', maxHeight: '70vh', padding: '1rem', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>{col.label}</span>
                  <span style={{ fontSize: '0.75rem', background: 'var(--surface-elevated)', color: 'var(--text-secondary)', padding: '2px 8px', borderRadius: '9999px', fontWeight: 600 }}>
                    {columnInvoices.length}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', overflowY: 'auto', minHeight: '150px' }}>
                  {columnInvoices.length === 0 ? (
                    <div style={{ border: '1px dashed var(--border)', borderRadius: 'var(--radius-md)', padding: '1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Empty
                    </div>
                  ) : (
                    columnInvoices.map((inv) => {
                      const completionRate = inv.total_amount > 0 ? (inv.paid_amount / inv.total_amount) * 100 : 0;
                      return (
                        <div key={inv.id} className="card" style={{ padding: '0.875rem', background: 'var(--surface-elevated)', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 600 }}>{inv.invoice_number}</span>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatShortDayMonth(inv.due_date)}</span>
                          </div>
                          <div>
                            <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.client?.name || 'N/A'}</h4>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>{inv.title}</p>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatCurrency(inv.total_amount, inv.currency)}</span>
                            {inv.due_amount > 0 ? (
                              <span style={{ color: 'var(--warning)', fontWeight: 600 }}>{formatCurrency(inv.due_amount, inv.currency)} due</span>
                            ) : (
                              <span style={{ color: 'var(--success)', fontWeight: 600 }}>Paid</span>
                            )}
                          </div>
                          <div style={{ width: '100%', backgroundColor: 'var(--border-subtle)', height: '4px', borderRadius: '9999px', overflow: 'hidden' }}>
                            <div style={{ backgroundColor: 'var(--success)', height: '100%', width: `${Math.min(100, completionRate)}%` }} />
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem', paddingTop: '0.375rem', borderTop: '1px solid var(--border-subtle)' }}>
                            <Link href={`/invoices/${inv.id}`} className="btn btn-ghost btn-sm btn-icon" title="View details">
                              <Eye size={13} />
                            </Link>
                            {inv.due_amount > 0 && inv.status !== 'cancelled' && inv.status !== 'void' && (
                              <button type="button" onClick={() => openPaymentDrawer(inv)} className="btn btn-primary btn-sm">
                                Pay
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Payments Received Tab */}
      {activeTab === 'payments' && (
        allPayments.length === 0 ? (
          <EmptyState
            title="No recorded payments"
            description="Any transactions logged through Record payment will appear here in chronological order."
          />
        ) : (
          <div className="card calm-table-card">
            <div className="calm-table-scroll">
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Invoice</th>
                    <th>Client</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Date</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {allPayments.map((pay) => (
                    <tr key={pay.id}>
                      <td style={{ fontWeight: 600, color: 'var(--success)' }}>{pay.payment_number}</td>
                      <td>
                        {pay.invoice ? (
                          <Link href={`/invoices/${pay.invoice_id}`} style={{ color: 'var(--accent)', fontWeight: 600 }}>
                            {pay.invoice.invoice_number}
                          </Link>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>#{pay.invoice_id}</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 500 }}>{pay.invoice?.client?.name || 'N/A'}</td>
                      <td style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                        {pay.payment_method.replace('_', ' ')}
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {pay.transaction_reference || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{formatDate(pay.payment_date)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--success)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrency(pay.amount, pay.invoice?.currency || 'INR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Record Payment Drawer */}
      {paymentDrawerOpen && selectedInvoice && (
        <>
          <div className="overlay" style={{ zIndex: 50 }} onClick={closePaymentDrawer} />
          <div
            style={{
              position: 'fixed', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: '420px',
              background: 'var(--surface)', borderLeft: '1px solid var(--border-subtle)', zIndex: 100,
              display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-lg)', animation: 'slideInRight var(--transition-slow)',
            }}
          >
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '1.0625rem', fontWeight: 600 }}>Record client payment</h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {selectedInvoice.invoice_number} · {selectedInvoice.client?.name}
                </p>
              </div>
              <button onClick={closePaymentDrawer} className="btn btn-icon btn-secondary" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {paymentError && (
                <div style={{ padding: '0.75rem 1rem', background: 'var(--danger-subtle)', borderRadius: 'var(--radius-md)', fontSize: '0.8125rem', color: 'var(--danger)', display: 'flex', gap: '0.5rem' }}>
                  <AlertTriangle style={{ width: '1rem', height: '1rem', flexShrink: 0 }} />
                  <span>{paymentError}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', padding: '0.875rem', background: 'var(--surface-elevated)', borderRadius: 'var(--radius-md)' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Total billed</span>
                  <p style={{ fontSize: '0.9375rem', fontWeight: 600 }}>{formatCurrency(selectedInvoice.total_amount, selectedInvoice.currency)}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--warning)', fontWeight: 500 }}>Outstanding</span>
                  <p style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--warning)' }}>{formatCurrency(selectedInvoice.due_amount, selectedInvoice.currency)}</p>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Amount ({resolveCurrencyCode(selectedInvoice.currency)})</label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 600 }}>
                    {resolveCurrencyCode(selectedInvoice.currency)}
                  </div>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    max={selectedInvoice.due_amount}
                    value={paymentAmount || ''}
                    onChange={(e) => setPaymentAmount(Number(e.target.value))}
                    className="form-input"
                    style={{ paddingLeft: '3.5rem' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentAmount(selectedInvoice.due_amount)}
                  style={{ color: 'var(--accent)', fontSize: '0.78125rem', fontWeight: 600, alignSelf: 'flex-start', marginTop: '2px' }}
                >
                  Pay full balance
                </button>
              </div>

              <div className="form-group">
                <label className="form-label">Payment date</label>
                <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="form-input" />
              </div>

              <div className="form-group">
                <label className="form-label">Payment method</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)} className="form-input">
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="upi">UPI / Net Banking</option>
                  <option value="card">Credit/Debit Card</option>
                  <option value="cash">Cash Payment</option>
                  <option value="cheque">Cheque Payment</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Transaction reference (optional)</label>
                <input
                  type="text"
                  placeholder="UTR / Cheque # / Txn ID"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Notes (optional)</label>
                <textarea
                  rows={3}
                  placeholder="Memo or bank clearance detail"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="form-input"
                  style={{ resize: 'none' }}
                />
              </div>

              <div style={{ paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: 'auto' }}>
                <button type="button" onClick={closePaymentDrawer} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={recordPaymentMutation.isPending}>
                  {recordPaymentMutation.isPending ? 'Saving…' : 'Record payment'}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import { useState, useMemo } from 'react'; 
import { SkeletonTable } from '@/components/ui/Skeleton'; 
import { EmptyState } from '@/components/ui/EmptyState'; 
import { useModal } from '@/providers/ModalProvider'; 
import { useToast } from '@/hooks/useToast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check, X, AlertOctagon, Filter, ThumbsUp, ThumbsDown, Clock, CheckCircle, XCircle
} from 'lucide-react';
import {
  timesheets as timesheetsApi,
  projects as projectsApi,
  users as usersApi,
  Timesheet, Project, User
} from '@/lib/api';
import { formatDate, getInitials } from '@/lib/utils';
import { HelpIcon } from '@/components/ui/HelpIcon';
import { HowToUseGuide } from '@/components/ui/HowToUseGuide';

const APPROVALS_HOWTO = {
  overview: 'This is the PM approval queue for team-logged hours. Review each submitted entry and approve or reject it — approved hours become billable actuals on the project; rejected ones go back to the employee as drafts to fix.',
  sections: [
    {
      heading: 'Reviewing entries',
      items: [
        'The queue defaults to "Pending Approval" — everything waiting on a decision, regardless of when it was logged.',
        'Use the filters (employee, project, status, date range) to narrow down what you\'re looking at.',
      ],
    },
    {
      heading: 'Approving & rejecting',
      items: [
        'Approve single entries with the check icon, or select several with the checkboxes and use "Bulk Approve".',
        'Rejecting requires a short reason — the employee sees it and can re-log the entry.',
      ],
    },
  ],
};

export default function TimesheetApprovalsPage() {
  const { confirm, prompt } = useModal();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // Selection state for checkboxes
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modals state
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionNotes, setRejectionNotes] = useState('');

  // Filters state
  const [userFilter, setUserFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('submitted'); // Default to pending approvals
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  // ============================================================
  // Queries
  // ============================================================

  const { data: timesheets = [], isLoading, isError: timesheetsError } = useQuery<Timesheet[]>({
    queryKey: ['allTimesheetsForApprovals'],
    queryFn: async () => {
      const res = await timesheetsApi.list({ all: 1 });
      return Array.isArray(res.data) ? res.data : (Array.isArray((res.data as any)?.data) ? (res.data as any).data : []);
    }
  });

  const { data: projects = [], isError: projectsError } = useQuery<Project[]>({
    queryKey: ['projects', 'picker'],
    queryFn: async () => {
      const res = await projectsApi.list({ per_page: 200 });
      return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
    }
  });

  const { data: users = [], isError: usersError } = useQuery<User[]>({
    queryKey: ['users', 'picker'],
    queryFn: async () => {
      const res = await usersApi.list({ per_page: 200 });
      return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
    }
  });

  const loadError = timesheetsError || projectsError || usersError;

  // ============================================================
  // Mutations
  // ============================================================

  const approveMutation = useMutation({
    mutationFn: (id: number) => timesheetsApi.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allTimesheetsForApprovals'] });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, notes }: { id: number; notes: string }) => timesheetsApi.reject(id, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allTimesheetsForApprovals'] });
    }
  });

  const bulkApproveMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      for (const id of ids) {
        await timesheetsApi.approve(id);
      }
    },
    onSuccess: () => {
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['allTimesheetsForApprovals'] });
      showToast('Selected entries approved successfully.', 'info');
    }
  });

  const bulkRejectMutation = useMutation({
    mutationFn: async ({ ids, notes }: { ids: number[]; notes: string }) => {
      for (const id of ids) {
        await timesheetsApi.reject(id, notes);
      }
    },
    onSuccess: () => {
      setSelectedIds([]);
      setRejectionNotes('');
      setShowRejectModal(false);
      queryClient.invalidateQueries({ queryKey: ['allTimesheetsForApprovals'] });
      showToast('Selected entries rejected.', 'info');
    }
  });

  // ============================================================
  // Handlers & Selection
  // ============================================================

  const toggleSelectAll = (filteredItems: Timesheet[]) => {
    // Only select items that are in 'submitted' status since other statuses can't be actioned
    const actionableItems = filteredItems.filter(t => t.status === 'submitted');
    
    if (selectedIds.length === actionableItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(actionableItems.map(t => t.id));
    }
  };

  const toggleSelectItem = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    if (await confirm({ message: `Approve all ${selectedIds.length} selected timesheet logs?`, variant: 'info' })) {
      bulkApproveMutation.mutate(selectedIds);
    }
  };

  const handleBulkRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || !rejectionNotes.trim()) return;
    bulkRejectMutation.mutate({ ids: selectedIds, notes: rejectionNotes.trim() });
  };

  const handleSingleApprove = async (id: number) => {
    if (await confirm({ message: 'Approve this timesheet entry?', variant: 'info' })) {
      approveMutation.mutate(id);
    }
  };

  const handleSingleReject = async (id: number) => {
    const notes = await prompt({ title: 'Reject timesheet', message: 'Enter reason for rejection:', required: true, confirmLabel: 'Reject' });
    if (notes === null) return; // user cancelled prompt
    if (!notes.trim()) {
      showToast('Rejection notes are required.', 'info');
      return;
    }
    rejectMutation.mutate({ id, notes: notes.trim() });
  };

  // ============================================================
  // Filtering & Metrics
  // ============================================================

  const filteredTimesheets = useMemo(() => {
    return timesheets.filter(entry => {
      if (userFilter && entry.user_id !== parseInt(userFilter)) return false;
      if (projectFilter && entry.project_id !== parseInt(projectFilter)) return false;
      if (statusFilter && entry.status !== statusFilter) return false;
      
      if (startDateFilter && entry.date < startDateFilter) return false;
      if (endDateFilter && entry.date > endDateFilter) return false;

      return true;
    });
  }, [timesheets, userFilter, projectFilter, statusFilter, startDateFilter, endDateFilter]);

  // Metric summaries
  const stats = useMemo(() => {
    const pending = timesheets.filter(t => t.status === 'submitted').length;
    const approved = timesheets.filter(t => t.status === 'approved').length;
    const rejected = timesheets.filter(t => t.status === 'rejected').length;
    return { pending, approved, rejected };
  }, [timesheets]);

  return (
    <div className="calm-page" style={{ height: '100%', overflow: 'hidden' }}>
      
      {/* ── Page Header ── */}
      <header className="calm-head" style={{ flexShrink: 0 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <h1 className="calm-title">Timesheet approvals</h1>
            <HelpIcon title="Timesheet Approvals" content={{
              what: 'The queue of hours your team has submitted, waiting on your decision.',
              why: 'Approving locks the entry in as billable/actual hours for the project; rejecting sends it back to the employee to correct.',
              when: 'Review regularly — old unapproved entries here delay accurate project profitability and payroll figures.',
            }} />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
            Audit team hours and approve or reject submitted entries.
          </p>
        </div>
        <HowToUseGuide moduleKey="timesheet-approvals" title="How Timesheet Approvals Work" content={APPROVALS_HOWTO} />
      </header>

      {loadError && (
        <div className="home-error" role="alert" style={{ flexShrink: 0 }}>
          <span><AlertOctagon size={16} /> Couldn&apos;t load approval data. Check your connection and refresh the page.</span>
        </div>
      )}

      {/* ── Summary Cards ── */}
      <div className="sumrow" style={{ flexShrink: 0 }}>
        <button
          type="button"
          className={`card sum-card is-clickable${statusFilter === 'submitted' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'submitted' ? '' : 'submitted'))}
        >
          <span className="home-ic tone-accent"><Clock size={19} /></span>
          <div>
            <div className="sum-card-num">{stats.pending}</div>
            <div className="sum-card-lbl">Pending approval</div>
          </div>
        </button>

        <button
          type="button"
          className={`card sum-card is-clickable${statusFilter === 'approved' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'approved' ? '' : 'approved'))}
        >
          <span className="home-ic tone-success"><CheckCircle size={19} /></span>
          <div>
            <div className="sum-card-num">{stats.approved}</div>
            <div className="sum-card-lbl">Approved</div>
          </div>
        </button>

        <button
          type="button"
          className={`card sum-card is-clickable${statusFilter === 'rejected' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'rejected' ? '' : 'rejected'))}
        >
          <span className="home-ic tone-danger"><XCircle size={19} /></span>
          <div>
            <div className="sum-card-num">{stats.rejected}</div>
            <div className="sum-card-lbl">Rejected</div>
          </div>
        </button>
      </div>

      {/* ── Filters ── */}
      <div className="card" style={{ padding: '0.875rem 1.125rem', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap', alignItems: 'center' }}>
          
          <Filter size={15} style={{ color: 'var(--text-muted)' }} />

          {/* User selector */}
          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="form-input"
            style={{ width: '160px', height: '38px', borderRadius: '999px', padding: '0 0.875rem', fontSize: '0.8125rem' }}
          >
            <option value="">All employees</option>
            {users.map(u => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>

          {/* Project selector */}
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="form-input"
            style={{ width: '185px', height: '38px', borderRadius: '999px', padding: '0 0.875rem', fontSize: '0.8125rem' }}
          >
            <option value="">All projects</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="form-input"
            style={{ width: '150px', height: '38px', borderRadius: '999px', padding: '0 0.875rem', fontSize: '0.8125rem' }}
          >
            <option value="">All statuses</option>
            <option value="submitted">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="draft">Drafts</option>
          </select>

          {/* Date range filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            <span>From:</span>
            <input
              type="date"
              value={startDateFilter}
              onChange={(e) => setStartDateFilter(e.target.value)}
              className="form-input"
              style={{ width: '135px', height: '36px', padding: '0 0.5rem', fontSize: '0.75rem' }}
            />
            <span>To:</span>
            <input
              type="date"
              value={endDateFilter}
              onChange={(e) => setEndDateFilter(e.target.value)}
              className="form-input"
              style={{ width: '135px', height: '36px', padding: '0 0.5rem', fontSize: '0.75rem' }}
            />
          </div>

          {/* Reset button */}
          {(userFilter || projectFilter || statusFilter !== 'submitted' || startDateFilter || endDateFilter) && (
            <button
              onClick={() => {
                setUserFilter('');
                setProjectFilter('');
                setStatusFilter('submitted');
                setStartDateFilter('');
                setEndDateFilter('');
              }}
              style={{ color: 'var(--danger)', fontSize: '0.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px', padding: '0.5rem' }}
            >
              <X size={12} /> Clear Filters
            </button>
          )}

        </div>
      </div>

      {/* ── Bulk Actions Header ── */}
      {selectedIds.length > 0 && (
        <div style={{
          background: 'var(--accent-subtle)',
          border: '1px solid var(--accent)',
          borderRadius: 'var(--radius-sm)',
          padding: '0.625rem 1rem',
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
          animation: 'slideDown 0.15s ease'
        }}>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {selectedIds.length} timesheet logs selected for processing
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={handleBulkApprove}
              className="btn btn-primary btn-sm"
              style={{ background: 'var(--success)', borderColor: 'var(--success)' }}
            >
              <ThumbsUp size={12} />
              Bulk Approve
            </button>
            <button
              onClick={() => setShowRejectModal(true)}
              className="btn btn-danger btn-sm"
            >
              <ThumbsDown size={12} />
              Bulk Reject
            </button>
          </div>
        </div>
      )}

      {/* ── Approvals Table ── */}
      <div style={{ flex: 1, overflowY: 'auto', marginBottom: '1rem', minHeight: 0 }}>
        {isLoading ? (
          <div className="data-table-wrap">
            <SkeletonTable rows={5} cols={8} />
          </div>
        ) : filteredTimesheets.length === 0 ? (
          <EmptyState
            title="Nothing here"
            description={
              statusFilter === 'submitted'
                ? 'No timesheet logs are waiting on your approval right now.'
                : 'No timesheet logs match the selected filters.'
            }
          />
        ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {statusFilter === 'submitted' && (
                  <th style={{ width: '40px', padding: '0.75rem 1rem' }}>
                    <input
                      type="checkbox"
                      checked={filteredTimesheets.length > 0 && selectedIds.length === filteredTimesheets.filter(t => t.status === 'submitted').length}
                      onChange={() => toggleSelectAll(filteredTimesheets)}
                      style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
                    />
                  </th>
                )}
                <th>Employee</th>
                <th>Date Logged</th>
                <th>Project</th>
                <th>Task Scope / Desc</th>
                <th style={{ textAlign: 'center' }}>Hours</th>
                <th>Type</th>
                <th>Submitted</th>
                <th>Status</th>
                {statusFilter === 'submitted' && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filteredTimesheets.map((entry) => {
                let statusColor = 'badge-muted';
                if (entry.status === 'approved') statusColor = 'badge-success';
                if (entry.status === 'submitted') statusColor = 'badge-info';
                if (entry.status === 'rejected') statusColor = 'badge-danger';

                const isSelected = selectedIds.includes(entry.id);

                return (
                  <tr key={entry.id} style={{ background: isSelected ? 'rgba(124,58,237, 0.05)' : 'transparent' }}>
                    {statusFilter === 'submitted' && (
                      <td style={{ padding: '0.875rem 1rem' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectItem(entry.id)}
                          style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
                        />
                      </td>
                    )}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div className="avatar avatar-sm">
                          {getInitials(entry.user_name || entry.user?.name || 'User')}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{entry.user_name || entry.user?.name || 'Unknown'}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{entry.user?.email || ''}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: '0.8125rem' }}>{formatDate(entry.date)}</td>
                    <td style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                      {entry.project_name || entry.project?.name || `Project #${entry.project_id}`}
                    </td>
                    <td>
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 500 }}>{entry.task_title || entry.task?.title || 'General Scope'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px', whiteSpace: 'pre-wrap' }}>{entry.description || '—'}</div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700, fontFamily: 'monospace' }}>{entry.hours} hrs</td>
                    <td>
                      <span className={`badge ${entry.billable ? 'badge-success' : 'badge-muted'}`} style={{ fontSize: '0.55rem', padding: '1px 4px' }}>
                        {entry.billable ? 'Billable' : 'Non-Billable'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {entry.submitted_at ? formatDate(entry.submitted_at) : '—'}
                    </td>
                    <td>
                      <span className={`badge ${statusColor}`}>
                        {entry.status}
                      </span>
                      {entry.status === 'rejected' && entry.rejected_notes && (
                        <div style={{ fontSize: '0.6875rem', color: 'var(--danger)', marginTop: '2px', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          Reason: {entry.rejected_notes}
                        </div>
                      )}
                    </td>
                    
                    {/* Action buttons */}
                    {statusFilter === 'submitted' && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.375rem', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => handleSingleApprove(entry.id)}
                            style={{ padding: '0.375rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--success-subtle)', color: 'var(--success)', borderRadius: 'var(--radius-sm)' }}
                            className="hover:opacity-80"
                            title="Approve"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={() => handleSingleReject(entry.id)}
                            style={{ padding: '0.375rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--danger-subtle)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)' }}
                            className="hover:opacity-80"
                            title="Reject"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* ============================================================
          BULK REJECT WITH NOTES MODAL
          ============================================================ */}
      {showRejectModal && (
        <div className="overlay">
          <div className="modal" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Bulk Reject Logs</h3>
              <button onClick={() => setShowRejectModal(false)} style={{ color: 'var(--text-muted)' }}><X size={16} /></button>
            </div>
            
            <form onSubmit={handleBulkRejectSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  You are rejecting {selectedIds.length} timesheet log entries. Provide rejection explanation details below. The users will be prompted to re-log.
                </p>

                <div className="form-group">
                  <label className="form-label">Reason Notes *</label>
                  <textarea
                    required
                    placeholder="Provide detailed reasons for rejection..."
                    value={rejectionNotes}
                    onChange={(e) => setRejectionNotes(e.target.value)}
                    className="form-input"
                    style={{ minHeight: '80px', resize: 'vertical', fontSize: '0.875rem' }}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowRejectModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}>
                  Reject Entries
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface Column {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  render?: (val: any, row: any) => React.ReactNode;
}

interface ReportTableProps {
  columns: Column[];
  data: any[];
  pageSize?: number;
}

export default function ReportTable({ columns, data = [], pageSize = 10 }: ReportTableProps) {
  const [sortKey, setSortKey] = useState<string>('');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
    setCurrentPage(1);
  };

  // 1. Sort data
  const sortedData = Array.isArray(data) ? [...data] : [];
  if (sortKey) {
    const isBlank = (v: any) => v === undefined || v === null || v === '';
    sortedData.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      // Blank cells always sink to the bottom, whichever way you sort.
      if (isBlank(valA) && isBlank(valB)) return 0;
      if (isBlank(valA)) return 1;
      if (isBlank(valB)) return -1;

      // Amounts often arrive as strings ("1200.50") — compare them as numbers
      // so 900 does not sort above 1200.
      const numA = typeof valA === 'number' ? valA : Number(valA);
      const numB = typeof valB === 'number' ? valB : Number(valB);
      if (!isNaN(numA) && !isNaN(numB)) {
        return sortAsc ? numA - numB : numB - numA;
      }
      const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
      return sortAsc ? cmp : -cmp;
    });
  }

  // 2. Paginate data
  const totalItems = sortedData.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  // A filter can shrink the data under the current page; step back instead
  // of showing an empty table.
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedData = sortedData.slice(startIndex, startIndex + pageSize);

  return (
    <div className="data-table-wrap" style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
      <div style={{ overflowX: 'auto', width: '100%' }}>
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  tabIndex={col.sortable !== false ? 0 : undefined}
                  aria-sort={col.sortable === false ? undefined : sortKey === col.key ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                  title={col.sortable !== false ? `Sort by ${col.label}` : undefined}
                  onClick={() => col.sortable !== false && handleSort(col.key)}
                  onKeyDown={(e) => {
                    if (col.sortable !== false && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleSort(col.key);
                    }
                  }}
                  style={{
                    cursor: col.sortable !== false ? 'pointer' : 'default',
                    textAlign: col.align || 'left',
                    userSelect: 'none'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    justifyContent: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start'
                  }}>
                    <span>{col.label}</span>
                    {col.sortable !== false && (
                      sortKey === col.key
                        ? (sortAsc
                          ? <ArrowUp size={12} style={{ color: 'var(--accent)' }} />
                          : <ArrowDown size={12} style={{ color: 'var(--accent)' }} />)
                        : <ArrowUpDown size={12} style={{ opacity: 0.4 }} />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  Nothing to show for this period. Try a wider date range.
                </td>
              </tr>
            ) : (
              paginatedData.map((row, rIdx) => (
                <tr key={rIdx}>
                  {columns.map((col) => {
                    const value = row[col.key];
                    return (
                      <td
                        key={col.key}
                        style={{
                          textAlign: col.align || 'left',
                          fontSize: '0.8125rem'
                        }}
                      >
                        {col.render ? col.render(value, row) : value !== null && value !== undefined && value !== '' ? String(value) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.75rem 1rem',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface-elevated)',
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
          flexWrap: 'wrap',
          gap: '0.5rem'
        }}>
          <div>
            Showing <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{startIndex + 1}</span> to{' '}
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{Math.min(startIndex + pageSize, totalItems)}</span> of{' '}
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{totalItems}</span> rows
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={() => setCurrentPage(currentPage - 1)}
              disabled={currentPage === 1}
              aria-label="Previous page"
              title="Previous page"
              className="btn btn-secondary btn-sm btn-icon"
              style={{ padding: '0.25rem' }}
            >
              <ChevronLeft size={14} />
            </button>
            <span>
              Page <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{currentPage}</span> of{' '}
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{totalPages}</span>
            </span>
            <button
              onClick={() => setCurrentPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              aria-label="Next page"
              title="Next page"
              className="btn btn-secondary btn-sm btn-icon"
              style={{ padding: '0.25rem' }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import React from 'react';

const STYLES = {
  UP: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  DEGRADED: 'bg-amber-100 text-amber-800 ring-amber-600/25',
  DOWN: 'bg-red-100 text-red-800 ring-red-600/20',
  PENDING: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  OPEN: 'bg-red-100 text-red-800 ring-red-600/20',
  RESOLVED: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
};

const LABELS = {
  UP: 'Up',
  DEGRADED: 'Degraded',
  DOWN: 'Down',
  PENDING: 'Pending',
  OPEN: 'Open',
  RESOLVED: 'Resolved',
};

export default function StatusBadge({ status }) {
  const key = (status || 'PENDING').toUpperCase();
  const classes = STYLES[key] || STYLES.PENDING;
  return (
    <span
      data-testid={`status-badge-${key.toLowerCase()}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {LABELS[key] || status}
    </span>
  );
}

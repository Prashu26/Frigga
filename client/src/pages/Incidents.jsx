import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { incidentsApi } from '../api/incidents.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ErrorBanner, { apiErrorMessage } from '../components/ui/ErrorBanner.jsx';
import { SkeletonRow } from '../components/ui/Skeleton.jsx';

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function formatDuration(sec, openSince) {
  let total = sec;
  if (total == null && openSince) {
    total = Math.max(0, Math.floor((Date.now() - new Date(openSince).getTime()) / 1000));
  }
  if (total == null) return '—';
  if (total < 60) return `${total}s`;
  const m = Math.floor(total / 60);
  if (m < 60) return `${m}m ${total % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'RESOLVED', label: 'Resolved' },
];

export default function Incidents() {
  const [statusFilter, setStatusFilter] = useState('');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await incidentsApi.list({
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 100,
      });
      setItems(data.items || []);
      setTotal(data.total ?? (data.items || []).length);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load incidents.'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Incidents</h1>
          <p className="text-sm text-slate-500">Outages opened by the monitor state machine, and how they resolved.</p>
        </div>
        <button type="button" onClick={load} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      <ErrorBanner message={error} />

      <div className="mt-4 flex items-center gap-2" role="group" aria-label="Incident status filter">
        {FILTERS.map((f) => (
          <button
            key={f.value || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(f.value)}
            aria-pressed={statusFilter === f.value}
            data-testid={`incident-filter-${f.value || 'ALL'}`}
            className={statusFilter === f.value
              ? 'rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm'
              : 'rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50'}
          >
            {f.label}
          </button>
        ))}
        <span className="ml-2 text-sm text-slate-500" data-testid="incident-count">{total === 1 ? '1 incident' : `${total} incidents`}</span>
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="space-y-2">
            <SkeletonRow /><SkeletonRow /><SkeletonRow />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No incidents found"
            description={statusFilter === 'OPEN'
              ? 'No incidents are currently open. Everything is healthy.'
              : 'No incidents match this filter yet.'}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Monitor</th>
                  <th className="px-4 py-3 font-medium">Started</th>
                  <th className="px-4 py-3 font-medium">Resolved</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Root cause</th>
                </tr>
              </thead>
              <tbody>
                {items.map((inc) => {
                  const monitor = inc.monitorId && typeof inc.monitorId === 'object' ? inc.monitorId : null;
                  const monitorId = monitor?._id || inc.monitorId;
                  return (
                    <tr key={inc._id} className="border-t border-slate-100" data-testid={`incident-row-${inc._id}`}>
                      <td className="px-4 py-3"><StatusBadge status={inc.status} /></td>
                      <td className="px-4 py-3">
                        {monitor ? (
                          <Link to={`/monitors/${monitorId}`} className="font-medium text-indigo-600 hover:text-indigo-500">{monitor.name}</Link>
                        ) : '—'}
                        {monitor?.url && <span className="block max-w-[260px] truncate text-xs text-slate-400">{monitor.url}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(inc.startedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{inc.resolvedAt ? formatTime(inc.resolvedAt) : 'Still open'}</td>
                      <td className="px-4 py-3 text-slate-700">{formatDuration(inc.durationSec, inc.status === 'OPEN' ? inc.startedAt : null)}</td>
                      <td className="max-w-[260px] px-4 py-3 text-slate-600" title={inc.rootCause || ''}>{inc.rootCause || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

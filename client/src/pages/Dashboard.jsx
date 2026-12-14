import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock3, Pause, Play,
  Plus, RefreshCw, Search, Siren, Trash2, Pencil,
} from 'lucide-react';
import { monitorsApi } from '../api/monitors.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ErrorBanner, { apiErrorMessage } from '../components/ui/ErrorBanner.jsx';
import { SkeletonCard } from '../components/ui/Skeleton.jsx';
import MonitorForm from '../components/modals/MonitorForm.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'UP', label: 'Up' },
  { value: 'DEGRADED', label: 'Degraded' },
  { value: 'DOWN', label: 'Down' },
];

function KpiCard({ label, value, testId, icon, accent }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid={testId}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <span className={accent}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value ?? '—'}</p>
    </div>
  );
}

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [monitors, setMonitors] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null); // monitor pending deletion
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryData, listData] = await Promise.all([
        monitorsApi.summary(),
        monitorsApi.list({
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          limit: 100,
        }),
      ]);
      if (!mountedRef.current) return;
      setSummary(summaryData);
      setMonitors(listData.items || []);
      setTotal(listData.total ?? (listData.items || []).length);
    } catch (err) {
      if (mountedRef.current) setError(apiErrorMessage(err, 'Could not load monitors.'));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const uptimeLabel = useMemo(() => {
    if (!summary || summary.uptime24hPct == null) return '—';
    return `${Number(summary.uptime24hPct).toFixed(1)}%`;
  }, [summary]);

  async function runAction(id, fn) {
    setBusyId(id);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Action failed.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveMonitor(payload) {
    if (editing?._id) {
      await monitorsApi.update(editing._id, payload);
    } else {
      await monitorsApi.create(payload);
    }
    setEditing(null);
    await load();
  }

  const showEmpty = !loading && monitors.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Monitors</h1>
          <p className="text-sm text-slate-500">Live health of the endpoints you care about.</p>
        </div>
        <button
          type="button"
          onClick={() => { setEditing(null); setFormOpen(true); }}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> New monitor
        </button>
      </div>

      <ErrorBanner message={error} />

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard label="Total monitors" value={summary?.totalMonitors} testId="kpi-total" icon={<Activity className="h-4 w-4" />} accent="text-indigo-500" />
        <KpiCard label="Up" value={summary?.up} testId="kpi-up" icon={<CheckCircle2 className="h-4 w-4" />} accent="text-emerald-500" />
        <KpiCard label="Degraded" value={summary?.degraded} testId="kpi-degraded" icon={<AlertTriangle className="h-4 w-4" />} accent="text-amber-500" />
        <KpiCard label="Down" value={summary?.down} testId="kpi-down" icon={<Siren className="h-4 w-4" />} accent="text-red-500" />
        <KpiCard label="24h uptime" value={uptimeLabel} testId="kpi-uptime" icon={<Clock3 className="h-4 w-4" />} accent="text-slate-400" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/15" data-testid="kpi-active-incidents">
          <Siren className="h-3.5 w-3.5" aria-hidden="true" />
          {(summary?.activeIncidents ?? 0) === 1
            ? '1 active incident'
            : `${summary?.activeIncidents ?? 0} active incidents`}
        </span>
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search monitors…"
            aria-label="Search monitors"
            data-testid="search-input"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          data-testid="status-filter"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          aria-label="Filter by status"
        >
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button type="button" onClick={load} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard /><SkeletonCard /><SkeletonCard />
          </div>
        ) : showEmpty ? (
          <EmptyState
            title="No monitors yet"
            description={total === 0 && !search && !statusFilter
              ? 'Create your first monitor to start probing an endpoint. Try the built-in mock targets to see every state.'
              : 'No monitors match your search or filter. Try clearing them.'}
            action={(
              <button type="button" onClick={() => setFormOpen(true)} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500">
                <Plus className="h-4 w-4" aria-hidden="true" /> New monitor
              </button>
            )}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="monitor-grid">
            {monitors.map((m) => {
              const id = m._id;
              const busy = busyId === id;
              return (
                <article key={id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid={`monitor-card-${id}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/monitors/${id}`} className="truncate text-base font-semibold text-slate-900 hover:text-indigo-600">
                        {m.name}
                      </Link>
                      <p className="truncate text-xs text-slate-500" title={`${m.method || 'GET'} ${m.url}`}>{m.method || 'GET'} · {m.url}</p>
                    </div>
                    <StatusBadge status={m.currentStatus} />
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-500">
                    <div>
                      <dt className="font-medium">Last checked</dt>
                      <dd className="mt-0.5 text-slate-700">{formatTime(m.lastCheckedAt)}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">Interval</dt>
                      <dd className="mt-0.5 text-slate-700">every {m.intervalSec ?? 60}s</dd>
                    </div>
                    {m.isPaused && <p className="col-span-2 font-medium text-amber-600">Paused</p>}
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button type="button" disabled={busy} onClick={() => runAction(id, () => monitorsApi.checkNow(id))} className="flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Check now
                    </button>
                    {m.isPaused ? (
                      <button type="button" disabled={busy} onClick={() => runAction(id, () => monitorsApi.resume(id))} className="flex items-center gap-1 rounded-md border border-emerald-300 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
                        <Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => runAction(id, () => monitorsApi.pause(id))} className="flex items-center gap-1 rounded-md border border-amber-300 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50">
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => { setEditing(m); setFormOpen(true); }} className="flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button type="button" disabled={busy} onClick={() => setConfirmDelete(m)} className="flex items-center gap-1 rounded-md border border-red-300 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                    <Link to={`/monitors/${id}`} className="ml-auto flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500">
                      Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <MonitorForm
        open={formOpen}
        initialValues={editing}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSubmit={handleSaveMonitor}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete ? `Delete "${confirmDelete.name}"?` : 'Delete monitor'}
        message={confirmDelete
          ? `This permanently deletes the monitor ${confirmDelete.name} (${confirmDelete.url}), along with its check history and incidents. This cannot be undone.`
          : ''}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        busy={busyId != null && confirmDelete != null && busyId === confirmDelete._id}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          await runAction(target._id, () => monitorsApi.remove(target._id));
        }}
      />
    </div>
  );
}

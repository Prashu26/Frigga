import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { monitorsApi } from '../api/monitors.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ErrorBanner, { apiErrorMessage } from '../components/ui/ErrorBanner.jsx';
import { SkeletonRow } from '../components/ui/Skeleton.jsx';

// Recharts is heavy (~half the bundle) and only needed on this page —
// lazy-load it so the dashboard bundle stays lean.
const LatencyChart = lazy(() => import('../components/charts/LatencyChart.jsx'));

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function formatDuration(sec, openSince) {
  if (sec == null && openSince) {
    sec = Math.max(0, Math.floor((Date.now() - new Date(openSince).getTime()) / 1000));
  }
  if (sec == null) return '—';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${sec % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export default function MonitorDetail() {
  const { id } = useParams();
  const [range, setRange] = useState('24h');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await monitorsApi.analytics(id, range);
      setAnalytics(data);
    } catch (err) {
      if (err?.response?.status === 404) {
        setError('Monitor not found.');
      } else {
        setError(apiErrorMessage(err, 'Could not load monitor details.'));
      }
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  }, [id, range]);

  useEffect(() => {
    load();
  }, [load]);

  const monitor = analytics?.monitor;
  const series = analytics?.series || [];
  const recentLogs = analytics?.recentLogs || [];
  const incidents = analytics?.incidents || [];
  const counts = analytics?.statusCounts || { UP: 0, DEGRADED: 0, DOWN: 0 };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to monitors
      </Link>

      <ErrorBanner message={error} />

      {loading ? (
        <div className="mt-6 space-y-3">
          <SkeletonRow /><SkeletonRow /><SkeletonRow />
        </div>
      ) : analytics ? (
        <>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-slate-900">{monitor?.name}</h1>
                <StatusBadge status={monitor?.currentStatus} />
              </div>
              <p className="mt-1 break-all text-sm text-slate-500">
                {monitor?.method} · {monitor?.url} · expected {monitor?.expectedStatus} · every {monitor?.intervalSec}s
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex overflow-hidden rounded-lg border border-slate-300 text-sm" role="group" aria-label="Time range">
                {['24h', '7d'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    aria-pressed={range === r}
                    data-testid={`range-${r}`}
                    className={range === r ? 'bg-indigo-600 px-3 py-1.5 font-medium text-white' : 'bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50'}
                  >
                    {r === '24h' ? '24h' : '7d'}
                  </button>
                ))}
              </div>
              <button type="button" onClick={load} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="stat-uptime">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Uptime ({range})</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.uptimePct == null ? '—' : `${Number(analytics.uptimePct).toFixed(1)}%`}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="stat-checks">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Checks</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.totalChecks ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="stat-breakdown">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Up / Degraded / Down</p>
              <p className="mt-2 text-lg font-bold text-slate-900">
                <span className="text-emerald-600">{counts.UP || 0}</span>
                {' / '}
                <span className="text-amber-600">{counts.DEGRADED || 0}</span>
                {' / '}
                <span className="text-red-600">{counts.DOWN || 0}</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="stat-threshold">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Latency threshold</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.latencyThresholdMs ?? monitor?.latencyThresholdMs ?? '—'}<span className="text-sm font-medium text-slate-500"> ms</span></p>
            </div>
          </div>

          <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Response time</h2>
            <Suspense fallback={<div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500" data-testid="latency-chart-loading">Loading chart…</div>}>
              <LatencyChart series={series} thresholdMs={analytics.latencyThresholdMs ?? monitor?.latencyThresholdMs} />
            </Suspense>
          </section>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Recent checks</h2>
              {recentLogs.length === 0 ? (
                <EmptyState title="No checks yet" description="Checks will appear here once the scheduler probes this monitor." />
              ) : (
                <div className="max-h-[420px] overflow-y-auto overflow-x-auto" data-testid="recent-checks-scroll">
                  <table className="min-w-full text-left text-sm">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                        <th className="pb-2 pr-3 font-medium">Time</th>
                        <th className="pb-2 pr-3 font-medium">Status</th>
                        <th className="pb-2 pr-3 font-medium">HTTP</th>
                        <th className="pb-2 pr-3 font-medium">ms</th>
                        <th className="pb-2 font-medium">Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentLogs.map((log) => (
                        <tr key={log._id} className="border-b border-slate-50">
                          <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{formatTime(log.checkedAt)}</td>
                          <td className="py-2 pr-3"><StatusBadge status={log.status} /></td>
                          <td className="py-2 pr-3 text-slate-700">{log.httpStatus ?? '—'}</td>
                          <td className="py-2 pr-3 text-slate-700">{log.responseTimeMs ?? '—'}</td>
                          <td className="max-w-[180px] truncate py-2 text-red-600" title={log.errorMessage || ''}>{log.errorMessage || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Incident history</h2>
              {incidents.length === 0 ? (
                <EmptyState title="No incidents" description="This monitor has never crossed its failure threshold." />
              ) : (
                <ul className="space-y-3">
                  {incidents.map((inc) => (
                    <li key={inc._id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={inc.status} />
                        <span className="text-xs text-slate-500">{formatDuration(inc.durationSec, inc.status === 'OPEN' ? inc.startedAt : null)}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        Started {formatTime(inc.startedAt)}
                        {inc.resolvedAt ? ` · Resolved ${formatTime(inc.resolvedAt)}` : ' · Still open'}
                      </p>
                      {inc.rootCause && <p className="mt-1 text-xs text-slate-700">{inc.rootCause}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

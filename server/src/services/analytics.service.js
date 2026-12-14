import { Monitor } from '../models/Monitor.js';
import { CheckLog } from '../models/CheckLog.js';
import { Incident } from '../models/Incident.js';
import { countOpenIncidents } from './incident.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

async function uptimeFor(monitorIds, since) {
  if (!monitorIds.length) return { pct: null, total: 0, up: 0 };
  const [total, healthy] = await Promise.all([
    CheckLog.countDocuments({ monitorId: { $in: monitorIds }, checkedAt: { $gte: since } }),
    CheckLog.countDocuments({
      monitorId: { $in: monitorIds },
      status: { $in: ['UP', 'DEGRADED'] },
      checkedAt: { $gte: since },
    }),
  ]);
  return { pct: total === 0 ? null : (healthy / total) * 100, total, up: healthy };
}

export async function getDashboardSummary(userId) {
  const monitors = await Monitor.find({ userId }).select('_id currentStatus');
  const counts = { total: monitors.length, UP: 0, DEGRADED: 0, DOWN: 0, PENDING: 0 };
  for (const m of monitors) counts[m.currentStatus] = (counts[m.currentStatus] || 0) + 1;

  const monitorIds = monitors.map((m) => m._id);
  const since = new Date(Date.now() - DAY_MS);
  const [uptime, activeIncidents] = await Promise.all([
    uptimeFor(monitorIds, since),
    countOpenIncidents(userId),
  ]);

  return {
    totalMonitors: counts.total,
    up: counts.UP,
    degraded: counts.DEGRADED,
    down: counts.DOWN,
    pending: counts.PENDING,
    uptime24hPct: uptime.pct === null ? null : Math.round(uptime.pct * 100) / 100,
    activeIncidents,
  };
}

export async function getMonitorAnalytics(userId, monitorId, range = '24h') {
  const monitor = await Monitor.findOne({ _id: monitorId, userId });
  if (!monitor) return null;

  const spanMs = range === '7d' ? 7 * DAY_MS : DAY_MS;
  const since = new Date(Date.now() - spanMs);
  const bucketMs = range === '7d' ? 60 * 60 * 1000 : 15 * 60 * 1000;

  const [logs, uptime, incidents] = await Promise.all([
    CheckLog.find({ monitorId, checkedAt: { $gte: since } }).sort({ checkedAt: 1 }),
    uptimeFor([monitor._id], since),
    Incident.find({ monitorId }).sort({ startedAt: -1 }).limit(50),
  ]);

  // Bucket latency points for the chart (avg response time per bucket).
  const buckets = new Map();
  for (const log of logs) {
    if (typeof log.responseTimeMs !== 'number') continue;
    const bucketStart = Math.floor(log.checkedAt.getTime() / bucketMs) * bucketMs;
    const entry = buckets.get(bucketStart) || { sum: 0, count: 0, max: 0 };
    entry.sum += log.responseTimeMs;
    entry.count += 1;
    entry.max = Math.max(entry.max, log.responseTimeMs);
    buckets.set(bucketStart, entry);
  }
  const series = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ts, { sum, count, max }]) => ({
      time: new Date(ts).toISOString(),
      avgResponseTimeMs: Math.round(sum / count),
      maxResponseTimeMs: max,
      checks: count,
    }));

  const statusCounts = { UP: 0, DEGRADED: 0, DOWN: 0 };
  for (const log of logs) statusCounts[log.status] = (statusCounts[log.status] || 0) + 1;

  return {
    monitor,
    range,
    uptimePct: uptime.pct === null ? null : Math.round(uptime.pct * 100) / 100,
    totalChecks: logs.length,
    statusCounts,
    latencyThresholdMs: monitor.latencyThresholdMs,
    series,
    recentLogs: logs.slice(-50).reverse(),
    incidents,
  };
}

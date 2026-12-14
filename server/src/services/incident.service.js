import { Incident } from '../models/Incident.js';

/**
 * Open an incident for a monitor unless one is already open.
 * Returns the existing open incident when present, so callers never
 * create duplicates while a monitor stays DOWN.
 */
export async function openIncident(monitor, rootCause) {
  const existing = await Incident.findOne({ monitorId: monitor._id, status: 'OPEN' });
  if (existing) {
    existing.failedChecksCount += 1;
    if (rootCause) existing.rootCause = rootCause;
    await existing.save();
    return existing;
  }
  return Incident.create({
    monitorId: monitor._id,
    userId: monitor.userId,
    status: 'OPEN',
    startedAt: new Date(),
    rootCause: rootCause || 'Monitor entered DOWN state',
    failedChecksCount: monitor.consecutiveFailures || 1,
  });
}

/**
 * Resolve every open incident for a monitor (there should be at most one,
 * but resolving all keeps the invariant safe).
 */
export async function resolveOpenIncidents(monitorId, resolvedAt = new Date()) {
  const open = await Incident.find({ monitorId, status: 'OPEN' });
  for (const incident of open) {
    incident.status = 'RESOLVED';
    incident.resolvedAt = resolvedAt;
    incident.durationSec = Math.max(
      0,
      Math.round((resolvedAt.getTime() - incident.startedAt.getTime()) / 1000),
    );
    await incident.save();
  }
  return open;
}

export async function listIncidents(userId, { status, monitorId, page = 1, limit = 50 } = {}) {
  const filter = { userId };
  if (status) filter.status = status;
  if (monitorId) filter.monitorId = monitorId;
  const [items, total] = await Promise.all([
    Incident.find(filter)
      .populate('monitorId', 'name url')
      .sort({ startedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Incident.countDocuments(filter),
  ]);
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function countOpenIncidents(userId) {
  return Incident.countDocuments({ userId, status: 'OPEN' });
}

export async function getIncidentHistoryForMonitor(monitorId, limit = 50) {
  return Incident.find({ monitorId }).sort({ startedAt: -1 }).limit(limit);
}

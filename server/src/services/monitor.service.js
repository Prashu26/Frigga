import { Monitor } from '../models/Monitor.js';
import { CheckLog } from '../models/CheckLog.js';
import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/AppError.js';
import { assertUrlAllowed } from '../utils/ssrfGuard.js';

function allowPrivateUrls() {
  return process.env.ALLOW_PRIVATE_URLS === 'true';
}

async function assertMonitorUrlAllowed(url) {
  try {
    await assertUrlAllowed(url, allowPrivateUrls());
  } catch (err) {
    // Standardised 400 VALIDATION_ERROR with a per-field detail (see README §7).
    throw AppError.validation(err.message, [{ path: 'url', message: err.message }]);
  }
}

export async function createMonitor(userId, data) {
  await assertMonitorUrlAllowed(data.url);
  const monitor = await Monitor.create({
    userId,
    name: data.name,
    url: data.url,
    method: data.method ?? 'GET',
    expectedStatus: data.expectedStatus ?? 200,
    timeoutMs: data.timeoutMs ?? 5000,
    latencyThresholdMs: data.latencyThresholdMs ?? 1000,
    intervalSec: data.intervalSec ?? 60,
    failureThreshold: data.failureThreshold ?? 2,
    isPaused: false,
    currentStatus: 'PENDING',
    consecutiveFailures: 0,
    nextCheckAt: new Date(),
  });
  return monitor;
}

export async function listMonitors(userId, { status, search, page = 1, limit = 50 } = {}) {
  const filter = { userId };
  if (status) filter.currentStatus = status;
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: re }, { url: re }];
  }
  const [items, total] = await Promise.all([
    Monitor.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Monitor.countDocuments(filter),
  ]);
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getMonitor(userId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, userId });
  if (!monitor) throw AppError.notFound('Monitor not found');
  return monitor;
}

export async function updateMonitor(userId, monitorId, data) {
  const monitor = await getMonitor(userId, monitorId);
  const patch = { ...data };
  if (patch.url && patch.url !== monitor.url) {
    await assertMonitorUrlAllowed(patch.url);
  }
  delete patch._id;
  delete patch.userId;
  Object.assign(monitor, patch);
  // A URL/behaviour change should be re-checked promptly.
  if (patch.url || patch.intervalSec) {
    monitor.nextCheckAt = new Date();
    if (monitor.currentStatus === 'DOWN' && patch.url) {
      monitor.consecutiveFailures = 0;
    }
  }
  await monitor.save();
  return monitor;
}

export async function deleteMonitor(userId, monitorId) {
  const monitor = await getMonitor(userId, monitorId);
  // Cascade: remove dependent rows first so no orphan CheckLogs/Incidents
  // survive (an orphan OPEN incident could never resolve and would inflate
  // the dashboard's activeIncidents count forever).
  await Promise.all([
    CheckLog.deleteMany({ monitorId: monitor._id }),
    Incident.deleteMany({ monitorId: monitor._id }),
  ]);
  await monitor.deleteOne();
  return { deleted: true };
}

export async function setPaused(userId, monitorId, isPaused) {
  const monitor = await getMonitor(userId, monitorId);
  monitor.isPaused = isPaused;
  if (!isPaused) {
    monitor.nextCheckAt = new Date();
  }
  await monitor.save();
  return monitor;
}

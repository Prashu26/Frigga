import axios from 'axios';
import { CheckLog } from '../models/CheckLog.js';
import { assertUrlAllowed } from '../utils/ssrfGuard.js';
import { openIncident, resolveOpenIncidents } from './incident.service.js';
import { logger } from '../config/logger.js';

function allowPrivateUrls() {
  return process.env.ALLOW_PRIVATE_URLS === 'true';
}

/**
 * Perform a single HTTP probe against a monitor URL.
 * Returns { httpStatus, responseTimeMs, errorMessage } — never throws for
 * network-level failures; those come back as errorMessage instead.
 */
export async function performProbe(monitor) {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), monitor.timeoutMs);
  try {
    const response = await axios({
      url: monitor.url,
      method: monitor.method || 'GET',
      signal: controller.signal,
      timeout: monitor.timeoutMs,
      maxRedirects: 5,
      validateStatus: () => true, // classify ourselves below
      headers: { 'User-Agent': 'PulseWatch/1.0' },
    });
    return {
      httpStatus: response.status,
      responseTimeMs: Date.now() - startedAt,
      errorMessage: null,
    };
  } catch (err) {
    const responseTimeMs = Date.now() - startedAt;
    if (err.code === 'ECONNABORTED' || err.name === 'CanceledError' || err.name === 'AbortError') {
      return { httpStatus: null, responseTimeMs, errorMessage: `Request timed out after ${monitor.timeoutMs}ms` };
    }
    return {
      httpStatus: err.response?.status ?? null,
      responseTimeMs,
      errorMessage: err.message || 'Request failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Classify a probe outcome into a check status.
 * - Network error or status mismatch            -> DOWN
 * - Expected status but latency over threshold  -> DEGRADED
 * - Expected status within latency threshold    -> UP
 */
export function classify(monitor, probe) {
  if (!probe.errorMessage && probe.httpStatus === monitor.expectedStatus) {
    return probe.responseTimeMs > monitor.latencyThresholdMs ? 'DEGRADED' : 'UP';
  }
  return 'DOWN';
}

function rootCauseFor(monitor, probe) {
  if (probe.errorMessage) return probe.errorMessage;
  return `Expected HTTP ${monitor.expectedStatus}, got ${probe.httpStatus}`;
}

/**
 * Probe one monitor and apply the full state machine:
 * - DOWN (error or status mismatch): increment consecutiveFailures; when it
 *   reaches failureThreshold, mark monitor DOWN and open an incident.
 * - UP / DEGRADED: reset consecutiveFailures and resolve any open incident.
 * Always writes a CheckLog and advances nextCheckAt by intervalSec.
 */
export async function probeMonitor(monitor) {
  const checkedAt = new Date();
  let probe;

  try {
    await assertUrlAllowed(monitor.url, allowPrivateUrls());
    probe = await performProbe(monitor);
  } catch (err) {
    // SSRF block or other pre-flight failure — record as a DOWN check.
    probe = { httpStatus: null, responseTimeMs: 0, errorMessage: err.message };
  }

  const status = classify(monitor, probe);

  // A DOWN caused purely by a status mismatch (e.g. 503) has no transport
  // errorMessage — store the human-readable reason so the log/UI Error
  // column is informative instead of blank.
  if (status === 'DOWN' && !probe.errorMessage) {
    probe.errorMessage = rootCauseFor(monitor, probe);
  }

  await CheckLog.create({
    monitorId: monitor._id,
    status,
    httpStatus: probe.httpStatus,
    responseTimeMs: probe.responseTimeMs,
    errorMessage: probe.errorMessage,
    checkedAt,
  });

  monitor.lastCheckedAt = checkedAt;
  monitor.nextCheckAt = new Date(checkedAt.getTime() + (monitor.intervalSec || 60) * 1000);

  if (status === 'DOWN') {
    monitor.consecutiveFailures = (monitor.consecutiveFailures || 0) + 1;
    if (monitor.consecutiveFailures >= (monitor.failureThreshold || 2)) {
      monitor.currentStatus = 'DOWN';
      await monitor.save();
      await openIncident(monitor, rootCauseFor(monitor, probe));
    } else {
      // Below threshold: keep previous status (PENDING/UP/DEGRADED) but
      // surface the failure streak; status flips only at threshold.
      await monitor.save();
    }
  } else {
    monitor.consecutiveFailures = 0;
    monitor.currentStatus = status;
    await monitor.save();
    await resolveOpenIncidents(monitor._id, checkedAt);
  }

  logger.debug(
    { monitorId: String(monitor._id), status, httpStatus: probe.httpStatus, ms: probe.responseTimeMs },
    'probe complete',
  );

  return { status, probe, monitor };
}

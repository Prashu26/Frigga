import { Monitor } from '../models/Monitor.js';
import { probeMonitor } from '../services/probe.service.js';
import { logger } from '../config/logger.js';

const TICK_INTERVAL_MS = Number(process.env.SCHEDULER_TICK_MS || 5000);
const MAX_CONCURRENCY = 10;

let timer = null;
let isRunning = false;

/**
 * Run one scheduling pass: find due monitors and probe them with a bounded
 * concurrency pool.
 *
 * Overlap guard: if a previous tick is still running, this tick returns
 * immediately (returns `null` so callers/tests can detect the skip).
 */
export async function tick() {
  if (isRunning) {
    logger.debug('Scheduler tick skipped — previous tick still running');
    return null;
  }
  isRunning = true;
  const startedAt = Date.now();
  try {
    const due = await Monitor.find({
      isPaused: false,
      nextCheckAt: { $lte: new Date() },
    }).sort({ nextCheckAt: 1 }).limit(200);

    if (due.length === 0) {
      return { probed: 0, durationMs: Date.now() - startedAt };
    }

    let cursor = 0;
    let probed = 0;
    const worker = async () => {
      while (cursor < due.length) {
        const monitor = due[cursor];
        cursor += 1;
        try {
          await probeMonitor(monitor);
          probed += 1;
        } catch (err) {
          logger.error({ err, monitorId: String(monitor._id) }, 'probe failed unexpectedly');
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(MAX_CONCURRENCY, due.length) }, () => worker()),
    );

    const durationMs = Date.now() - startedAt;
    logger.info({ probed, durationMs }, 'scheduler tick complete');
    return { probed, durationMs };
  } finally {
    isRunning = false;
  }
}

/**
 * Start the background polling interval. Never arms when NODE_ENV==='test'
 * (tests drive tick() manually), and is a no-op if already running.
 */
export function startScheduler() {
  if (process.env.NODE_ENV === 'test') {
    logger.info('Scheduler auto-start disabled in test environment');
    return false;
  }
  if (timer) return true;

  // First tick shortly after boot so fresh monitors get checked promptly.
  setTimeout(() => {
    tick().catch((err) => logger.error({ err }, 'scheduler tick failed'));
  }, 1000).unref?.();

  timer = setInterval(() => {
    tick().catch((err) => logger.error({ err }, 'scheduler tick failed'));
  }, TICK_INTERVAL_MS);
  timer.unref?.();

  logger.info({ intervalMs: TICK_INTERVAL_MS, concurrency: MAX_CONCURRENCY }, 'scheduler started');
  return true;
}

export function stopScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function isSchedulerRunning() {
  return timer !== null;
}

export function _isTickRunning() {
  return isRunning;
}

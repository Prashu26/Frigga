import '../config/envFile.js'; // loads repo-root .env (see config/envFile.js)
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Monitor } from '../models/Monitor.js';
import { CheckLog } from '../models/CheckLog.js';
import { Incident } from '../models/Incident.js';
import { DEMO_CREDENTIALS } from '../services/auth.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_URL = process.env.SEED_BASE_URL || `http://localhost:${process.env.PORT || 4000}`;

function jitter(base, spread) {
  return Math.max(1, Math.round(base + (Math.random() * 2 - 1) * spread));
}

async function ensureDemoUser() {
  const existing = await User.findOne({ email: DEMO_CREDENTIALS.email });
  if (existing) return existing;
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
  const passwordHash = await bcrypt.hash(DEMO_CREDENTIALS.password, rounds);
  return User.create({
    name: DEMO_CREDENTIALS.name,
    email: DEMO_CREDENTIALS.email,
    passwordHash,
  });
}

/**
 * Build a synthetic 24h check history for a monitor. Idempotent: callers
 * only invoke this when the monitor has no logs yet.
 */
function buildHistory(monitor, profile, now = Date.now()) {
  const logs = [];
  const stepMs = 5 * 60 * 1000; // a check every 5 minutes of history
  for (let t = now - DAY_MS; t <= now; t += stepMs) {
    let status = 'UP';
    let httpStatus = 200;
    let responseTimeMs = jitter(profile.upMs, profile.spread);
    let errorMessage;

    if (profile.downWindow && t >= profile.downWindow.from && t <= profile.downWindow.to) {
      status = 'DOWN';
      httpStatus = 503;
      responseTimeMs = jitter(180, 60);
      errorMessage = 'Expected HTTP 200, got 503';
    } else if (profile.degradedWindows?.some((w) => t >= w.from && t <= w.to)) {
      status = 'DEGRADED';
      responseTimeMs = jitter(profile.slowMs, 120);
    } else if (profile.flaky && Math.random() < 0.18) {
      status = 'DOWN';
      httpStatus = 500;
      responseTimeMs = jitter(120, 40);
      errorMessage = 'Expected HTTP 200, got 500';
    }

    logs.push({
      monitorId: monitor._id,
      status,
      httpStatus,
      responseTimeMs,
      errorMessage,
      checkedAt: new Date(t),
    });
  }
  return logs;
}

async function ensureMonitor(user, spec, now) {
  const existing = await Monitor.findOne({ userId: user._id, url: spec.url });
  if (existing) return { monitor: existing, created: false };

  const monitor = await Monitor.create({
    userId: user._id,
    name: spec.name,
    url: spec.url,
    method: 'GET',
    expectedStatus: spec.expectedStatus ?? 200,
    timeoutMs: 5000,
    latencyThresholdMs: spec.latencyThresholdMs ?? 1000,
    intervalSec: spec.intervalSec ?? 60,
    failureThreshold: spec.failureThreshold ?? 2,
    isPaused: false,
    currentStatus: spec.currentStatus,
    consecutiveFailures: spec.consecutiveFailures ?? 0,
    lastCheckedAt: new Date(),
    nextCheckAt: spec.nextCheckAt ?? new Date(Date.now() + 60_000),
  });

  const logs = buildHistory(monitor, spec.history, now);
  await CheckLog.insertMany(logs);

  if (spec.incident) {
    await Incident.create({
      monitorId: monitor._id,
      userId: user._id,
      status: spec.incident.status,
      startedAt: spec.incident.startedAt,
      resolvedAt: spec.incident.resolvedAt,
      durationSec: spec.incident.durationSec,
      rootCause: spec.incident.rootCause,
      failedChecksCount: spec.incident.failedChecksCount,
    });
  }

  // A historical resolved incident for the flaky monitor, for timeline variety.
  if (spec.resolvedIncident) {
    await Incident.create({
      monitorId: monitor._id,
      userId: user._id,
      status: 'RESOLVED',
      startedAt: spec.resolvedIncident.startedAt,
      resolvedAt: spec.resolvedIncident.resolvedAt,
      durationSec: spec.resolvedIncident.durationSec,
      rootCause: spec.resolvedIncident.rootCause,
      failedChecksCount: spec.resolvedIncident.failedChecksCount,
    });
  }

  return { monitor, created: true };
}

export async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required to run the seed');
  const dbName = process.env.SEED_DB_NAME || 'pulsewatch';

  // Reuse an existing connection (tests, embedded use); only open/close our
  // own when run standalone from the CLI.
  const ownsConnection = mongoose.connection.readyState !== 1;
  if (ownsConnection) {
    await mongoose.connect(uri, { dbName });
  }

  const user = await ensureDemoUser();
  const now = Date.now();

  const specs = [
    {
      name: 'Mock — Healthy API',
      url: `${BASE_URL}/api/mock/healthy`,
      currentStatus: 'UP',
      history: { upMs: 85, spread: 40 },
    },
    {
      name: 'Mock — Slow API',
      url: `${BASE_URL}/api/mock/slow`,
      currentStatus: 'DEGRADED',
      latencyThresholdMs: 1000,
      history: {
        upMs: 1520,
        spread: 140,
        slowMs: 1500,
        degradedWindows: [{ from: now - DAY_MS, to: now }],
      },
    },
    {
      name: 'Mock — Down API',
      url: `${BASE_URL}/api/mock/down`,
      expectedStatus: 200,
      currentStatus: 'DOWN',
      consecutiveFailures: 3,
      history: {
        upMs: 90,
        spread: 40,
        downWindow: { from: now - 2 * 60 * 60 * 1000, to: now },
      },
      incident: {
        status: 'OPEN',
        startedAt: new Date(now - 2 * 60 * 60 * 1000),
        rootCause: 'Expected HTTP 200, got 503',
        failedChecksCount: 3,
      },
    },
    {
      name: 'Mock — Flaky API',
      url: `${BASE_URL}/api/mock/flaky`,
      currentStatus: 'UP',
      history: { upMs: 110, spread: 50, flaky: true },
      resolvedIncident: {
        startedAt: new Date(now - 6 * 60 * 60 * 1000),
        resolvedAt: new Date(now - 5.8 * 60 * 60 * 1000),
        durationSec: 12 * 60,
        rootCause: 'Expected HTTP 200, got 500',
        failedChecksCount: 2,
      },
    },
  ];

  for (const spec of specs) {
    const { monitor, created } = await ensureMonitor(user, spec, now);
    console.log(`${created ? 'seeded' : 'exists'}  ${monitor.name} (${monitor.currentStatus})`);
  }

  if (ownsConnection) {
    await mongoose.connection.close();
  }
  return user;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  seed()
    .then(() => {
      console.log(`Demo seed complete — login: ${DEMO_CREDENTIALS.email} / ${DEMO_CREDENTIALS.password}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

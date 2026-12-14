import mongoose from 'mongoose';
import { Monitor } from '../../src/models/Monitor.js';
import { User } from '../../src/models/User.js';
import {
  startScheduler,
  stopScheduler,
  isSchedulerRunning,
  tick,
  _isTickRunning,
} from '../../src/workers/scheduler.js';

beforeAll(async () => {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: 'pulsewatch-test' });
  }
});

afterAll(async () => {
  stopScheduler();
  await mongoose.disconnect();
});

describe('scheduler safeguards', () => {
  it('never auto-starts when NODE_ENV=test', () => {
    stopScheduler();
    const started = startScheduler();
    expect(started).toBe(false);
    expect(isSchedulerRunning()).toBe(false);
  });

  it('tick() with no due monitors probes nothing and releases the lock', async () => {
    await Monitor.deleteMany({});
    const result = await tick();
    expect(result).not.toBeNull();
    expect(result.probed).toBe(0);
    expect(_isTickRunning()).toBe(false);
  });

  it('a concurrent tick() is skipped (returns null) while one is running', async () => {
    // A due monitor against an unroutable-but-slow target keeps tick #1 busy:
    // connect to a reserved TEST-NET address with a long timeout.
    const user = await User.create({
      name: 'Sched',
      email: `sched${Date.now()}@example.com`,
      passwordHash: 'x'.repeat(20),
    });
    await Monitor.create({
      userId: user._id,
      name: 'Slow target',
      url: 'http://192.0.2.1:81/slow', // TEST-NET-1, unroutable
      method: 'GET',
      expectedStatus: 200,
      timeoutMs: 3000,
      latencyThresholdMs: 1000,
      intervalSec: 60,
      failureThreshold: 2,
      isPaused: false,
      currentStatus: 'PENDING',
      nextCheckAt: new Date(Date.now() - 1000),
    });

    const first = tick();
    // tick #1 sets the lock synchronously before awaiting; #2 must skip.
    const second = await tick();
    expect(second).toBeNull();

    // Let tick #1 finish on its own (probe times out at 3s / connect fails faster).
    const firstResult = await first;
    expect(firstResult).not.toBeNull();
    expect(_isTickRunning()).toBe(false);
  }, 15000);

  it('only probes due, unpaused monitors', async () => {
    await Monitor.deleteMany({});
    await CheckLogProbeCleanup();
    const user = await User.create({
      name: 'Due',
      email: `due${Date.now()}@example.com`,
      passwordHash: 'x'.repeat(20),
    });
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 60 * 60 * 1000);

    await Monitor.create({
      userId: user._id,
      name: 'Due unpaused',
      url: 'http://127.0.0.1:1/down', // connection refused fast -> DOWN check written
      method: 'GET', expectedStatus: 200, timeoutMs: 1000, latencyThresholdMs: 1000,
      intervalSec: 60, failureThreshold: 2, isPaused: false,
      currentStatus: 'PENDING', nextCheckAt: past,
    });
    await Monitor.create({
      userId: user._id,
      name: 'Paused',
      url: 'http://127.0.0.1:1/down',
      method: 'GET', expectedStatus: 200, timeoutMs: 1000, latencyThresholdMs: 1000,
      intervalSec: 60, failureThreshold: 2, isPaused: true,
      currentStatus: 'PENDING', nextCheckAt: past,
    });
    await Monitor.create({
      userId: user._id,
      name: 'Not due yet',
      url: 'http://127.0.0.1:1/down',
      method: 'GET', expectedStatus: 200, timeoutMs: 1000, latencyThresholdMs: 1000,
      intervalSec: 60, failureThreshold: 2, isPaused: false,
      currentStatus: 'PENDING', nextCheckAt: future,
    });

    const result = await tick();
    expect(result.probed).toBe(1);
  });

  async function CheckLogProbeCleanup() {
    const { CheckLog } = await import('../../src/models/CheckLog.js');
    await CheckLog.deleteMany({});
  }
});

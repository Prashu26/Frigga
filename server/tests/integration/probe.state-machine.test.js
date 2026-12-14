import { agent } from '../helpers.js';
import { CheckLog } from '../../src/models/CheckLog.js';
import { Incident } from '../../src/models/Incident.js';
import { Monitor } from '../../src/models/Monitor.js';
import { User } from '../../src/models/User.js';
import { probeMonitor } from '../../src/services/probe.service.js';

// The probe hits the app's own mock endpoints over real HTTP, so we need a
// listening server on an ephemeral port (supertest doesn't expose one).
let server;
let baseUrl;

beforeAll(async () => {
  const { createApp } = await import('../../src/app.js');
  const app = createApp();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function makeMonitor(overrides = {}) {
  const user = await User.create({
    name: 'Probe',
    email: `probe${Date.now()}${Math.random()}@example.com`,
    passwordHash: 'x'.repeat(24),
  });
  return Monitor.create({
    userId: user._id,
    name: 'Probe target',
    url: `${baseUrl}/api/mock/healthy`,
    method: 'GET',
    expectedStatus: 200,
    timeoutMs: 5000,
    latencyThresholdMs: 1000,
    intervalSec: 60,
    failureThreshold: 2,
    isPaused: false,
    currentStatus: 'PENDING',
    consecutiveFailures: 0,
    nextCheckAt: new Date(),
    ...overrides,
  });
}

describe('probe state machine', () => {
  it('UP on /api/mock/healthy: resets counter, stamps CheckLog, advances nextCheckAt', async () => {
    const monitor = await makeMonitor({ url: `${baseUrl}/api/mock/healthy` });
    const before = monitor.nextCheckAt.getTime();

    const { status } = await probeMonitor(monitor);

    expect(status).toBe('UP');
    expect(monitor.currentStatus).toBe('UP');
    expect(monitor.consecutiveFailures).toBe(0);
    expect(monitor.nextCheckAt.getTime()).toBeGreaterThanOrEqual(before + 60_000 - 5_000);

    const logs = await CheckLog.find({ monitorId: monitor._id });
    expect(logs).toHaveLength(1);
    expect(logs[0].status).toBe('UP');
    expect(logs[0].httpStatus).toBe(200);
    expect(typeof logs[0].responseTimeMs).toBe('number');
  });

  it('DEGRADED on /api/mock/slow (latency over threshold, still resolves incidents)', async () => {
    const monitor = await makeMonitor({ url: `${baseUrl}/api/mock/slow` });

    const { status, probe } = await probeMonitor(monitor);

    expect(probe.httpStatus).toBe(200);
    expect(probe.responseTimeMs).toBeGreaterThan(1000); // slow endpoint delays 1500ms
    expect(status).toBe('DEGRADED');
    expect(monitor.currentStatus).toBe('DEGRADED');
    expect(monitor.consecutiveFailures).toBe(0);
  });

  it('DOWN by status mismatch stores a reason on the CheckLog errorMessage', async () => {
    const monitor = await makeMonitor({ url: `${baseUrl}/api/mock/down` });

    const { status } = await probeMonitor(monitor);

    expect(status).toBe('DOWN');
    const log = await CheckLog.findOne({ monitorId: monitor._id }).sort({ checkedAt: -1 });
    expect(log.httpStatus).toBe(503);
    expect(log.errorMessage).toBe('Expected HTTP 200, got 503');
  });

  it('below failureThreshold: consecutiveFailures grows but status/incident unchanged', async () => {
    const monitor = await makeMonitor({
      url: `${baseUrl}/api/mock/down`,
      failureThreshold: 3,
    });

    const first = await probeMonitor(monitor);
    expect(first.status).toBe('DOWN'); // check result is DOWN...
    expect(monitor.currentStatus).toBe('PENDING'); // ...but monitor hasn't flipped yet
    expect(monitor.consecutiveFailures).toBe(1);
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);

    await probeMonitor(monitor);
    expect(monitor.consecutiveFailures).toBe(2);
    expect(monitor.currentStatus).toBe('PENDING');
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);
  });

  it('at threshold: monitor DOWN + exactly one OPEN incident (no duplicates on repeat)', async () => {
    const monitor = await makeMonitor({
      url: `${baseUrl}/api/mock/down`,
      failureThreshold: 2,
    });

    await probeMonitor(monitor);
    await probeMonitor(monitor); // reaches threshold

    expect(monitor.currentStatus).toBe('DOWN');
    let incidents = await Incident.find({ monitorId: monitor._id });
    expect(incidents).toHaveLength(1);
    expect(incidents[0].status).toBe('OPEN');
    expect(incidents[0].rootCause).toMatch(/503|Expected HTTP 200/);
    expect(incidents[0].failedChecksCount).toBeGreaterThanOrEqual(2);

    await probeMonitor(monitor); // still down — must NOT open a second incident
    incidents = await Incident.find({ monitorId: monitor._id });
    expect(incidents).toHaveLength(1);
    expect(incidents[0].status).toBe('OPEN');
  });

  it('recovery: UP auto-resolves the incident and resets the counter', async () => {
    const monitor = await makeMonitor({
      url: `${baseUrl}/api/mock/down`,
      failureThreshold: 2,
    });
    await probeMonitor(monitor);
    await probeMonitor(monitor);
    expect(monitor.currentStatus).toBe('DOWN');
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'OPEN' })).toBe(1);

    // Point the monitor at the healthy endpoint and probe again.
    monitor.url = `${baseUrl}/api/mock/healthy`;
    const { status } = await probeMonitor(monitor);

    expect(status).toBe('UP');
    expect(monitor.currentStatus).toBe('UP');
    expect(monitor.consecutiveFailures).toBe(0);

    const incident = await Incident.findOne({ monitorId: monitor._id });
    expect(incident.status).toBe('RESOLVED');
    expect(incident.resolvedAt).toBeTruthy();
    expect(incident.durationSec).toBeGreaterThanOrEqual(0);
  });

  it('recovery via DEGRADED also auto-resolves', async () => {
    const monitor = await makeMonitor({
      url: `${baseUrl}/api/mock/down`,
      failureThreshold: 1,
    });
    await probeMonitor(monitor);
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'OPEN' })).toBe(1);

    monitor.url = `${baseUrl}/api/mock/slow`;
    const { status } = await probeMonitor(monitor);
    expect(status).toBe('DEGRADED');
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'OPEN' })).toBe(0);
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'RESOLVED' })).toBe(1);
  });

  it('check-now endpoint drives the same state machine over HTTP', async () => {
    const { registerTestUser } = await import('../helpers.js');
    const { token } = await registerTestUser();
    const created = await agent
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'E2E', url: `${baseUrl}/api/mock/healthy` });
    const id = created.body.data.monitor._id;

    const res = await agent
      .post(`/api/monitors/${id}/check-now`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('UP');
    expect(await CheckLog.countDocuments({ monitorId: id })).toBe(1);
  });
});

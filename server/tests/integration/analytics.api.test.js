import { agent, registerTestUser } from '../helpers.js';
import { Monitor } from '../../src/models/Monitor.js';
import { CheckLog } from '../../src/models/CheckLog.js';
import { Incident } from '../../src/models/Incident.js';

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const HOUR_MS = 3600_000;

async function makeMonitor(userId, overrides = {}) {
  return Monitor.create({
    userId,
    name: 'Analytics target',
    url: 'http://127.0.0.1:4000/api/health',
    method: 'GET',
    expectedStatus: 200,
    timeoutMs: 5000,
    latencyThresholdMs: 1000,
    intervalSec: 60,
    failureThreshold: 2,
    isPaused: false,
    currentStatus: 'UP',
    consecutiveFailures: 0,
    nextCheckAt: new Date(),
    ...overrides,
  });
}

async function insertLog(monitorId, { status = 'UP', responseTimeMs = 100, checkedAt, httpStatus = 200, errorMessage } = {}) {
  return CheckLog.create({ monitorId, status, responseTimeMs, checkedAt, httpStatus, errorMessage });
}

describe('analytics API', () => {
  describe('GET /api/monitors/summary', () => {
    it('counts statuses, computes 24h uptime with DEGRADED healthy, and counts active incidents', async () => {
      const { token, user } = await registerTestUser();
      const up = await makeMonitor(user.id, { name: 'Up', currentStatus: 'UP' });
      const degraded = await makeMonitor(user.id, { name: 'Deg', currentStatus: 'DEGRADED' });
      const down = await makeMonitor(user.id, { name: 'Down', currentStatus: 'DOWN' });
      await makeMonitor(user.id, { name: 'Pend', currentStatus: 'PENDING' });

      const now = Date.now();
      await insertLog(up._id, { status: 'UP', checkedAt: new Date(now - 1000) });
      await insertLog(degraded._id, { status: 'DEGRADED', checkedAt: new Date(now - 2000) });
      await insertLog(down._id, { status: 'DOWN', checkedAt: new Date(now - 3000), httpStatus: 503 });
      await insertLog(down._id, { status: 'DOWN', checkedAt: new Date(now - 4000), httpStatus: 503 });
      // Outside the 24h window — must not affect uptime24hPct.
      await insertLog(up._id, { status: 'DOWN', checkedAt: new Date(now - 25 * HOUR_MS), httpStatus: 503 });

      await Incident.create({ monitorId: down._id, userId: user.id, status: 'OPEN' });
      await Incident.create({ monitorId: down._id, userId: user.id, status: 'RESOLVED', resolvedAt: new Date(), durationSec: 60 });

      const res = await agent.get('/api/monitors/summary').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        totalMonitors: 4,
        up: 1,
        degraded: 1,
        down: 1,
        pending: 1,
        activeIncidents: 1,
      });
      // (1 UP + 1 DEGRADED) / 4 checks in-window = 50%
      expect(res.body.data.uptime24hPct).toBe(50);
    });

    it('uptime24hPct is null when there are no checks', async () => {
      const { token, user } = await registerTestUser();
      await makeMonitor(user.id, { currentStatus: 'PENDING' });

      const res = await agent.get('/api/monitors/summary').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.data.uptime24hPct).toBeNull();
      expect(res.body.data.activeIncidents).toBe(0);
    });

    it('is owner-scoped: another user sees no monitors', async () => {
      const a = await registerTestUser();
      const b = await registerTestUser();
      await makeMonitor(a.user.id, { currentStatus: 'UP' });

      const res = await agent.get('/api/monitors/summary').set(auth(b.token));
      expect(res.body.data.totalMonitors).toBe(0);
      expect(res.body.data.uptime24hPct).toBeNull();
    });
  });

  describe('GET /api/monitors/:id/analytics', () => {
    it('24h: uptime, counts, bucketed series, capped newest-first logs, incidents, threshold', async () => {
      const { token, user } = await registerTestUser();
      const monitor = await makeMonitor(user.id);
      const now = Date.now();

      // 55 logs in the last 2 hours => recentLogs must cap at 50, newest first.
      const docs = [];
      for (let i = 0; i < 55; i += 1) {
        docs.push({
          monitorId: monitor._id,
          status: i % 5 === 0 ? 'DOWN' : 'UP',
          httpStatus: i % 5 === 0 ? 503 : 200,
          responseTimeMs: 100 + i,
          checkedAt: new Date(now - i * 60_000),
          errorMessage: i % 5 === 0 ? 'Expected HTTP 200, got 503' : undefined,
        });
      }
      await CheckLog.insertMany(docs);
      await Incident.create({ monitorId: monitor._id, userId: user.id, status: 'OPEN', rootCause: 'boom' });

      const res = await agent.get(`/api/monitors/${monitor._id}/analytics?range=24h`).set(auth(token));
      expect(res.status).toBe(200);
      const data = res.body.data;

      expect(data.range).toBe('24h');
      expect(data.totalChecks).toBe(55);
      expect(data.statusCounts.UP + data.statusCounts.DOWN + data.statusCounts.DEGRADED).toBe(55);
      expect(data.uptimePct).toBeCloseTo((44 / 55) * 100, 1);
      expect(data.latencyThresholdMs).toBe(1000);

      expect(Array.isArray(data.series)).toBe(true);
      expect(data.series.length).toBeGreaterThan(0);
      for (const point of data.series) {
        expect(typeof point.avgResponseTimeMs).toBe('number');
        expect(typeof point.maxResponseTimeMs).toBe('number');
        expect(typeof point.checks).toBe('number');
      }
      // Series is time-ordered ascending.
      const times = data.series.map((p) => new Date(p.time).getTime());
      expect(times).toEqual([...times].sort((x, y) => x - y));

      expect(data.recentLogs).toHaveLength(50);
      const logTimes = data.recentLogs.map((l) => new Date(l.checkedAt).getTime());
      expect(logTimes).toEqual([...logTimes].sort((x, y) => y - x));

      expect(data.incidents).toHaveLength(1);
      expect(data.incidents[0].status).toBe('OPEN');
    });

    it('7d: hourly buckets and only the 7-day window included', async () => {
      const { token, user } = await registerTestUser();
      const monitor = await makeMonitor(user.id);
      const now = Date.now();

      await insertLog(monitor._id, { status: 'UP', responseTimeMs: 120, checkedAt: new Date(now - 1 * HOUR_MS) });
      await insertLog(monitor._id, { status: 'UP', responseTimeMs: 240, checkedAt: new Date(now - 3 * HOUR_MS) });
      await insertLog(monitor._id, { status: 'DOWN', checkedAt: new Date(now - 6 * 24 * HOUR_MS) });
      // 8 days ago — outside the 7d window.
      await insertLog(monitor._id, { status: 'DOWN', checkedAt: new Date(now - 8 * 24 * HOUR_MS) });

      const res = await agent.get(`/api/monitors/${monitor._id}/analytics?range=7d`).set(auth(token));
      expect(res.status).toBe(200);
      const data = res.body.data;

      expect(data.range).toBe('7d');
      expect(data.totalChecks).toBe(3);
      // 1-hour buckets: the three in-window logs fall in distinct hours.
      expect(data.series).toHaveLength(3);
      for (const point of data.series) {
        expect(point.checks).toBe(1);
        const t = new Date(point.time).getTime();
        expect(t % HOUR_MS).toBe(0); // aligned to the hour boundary
      }
    });

    it("another user's monitor -> 404; unknown monitor -> 404; bad range -> 400", async () => {
      const a = await registerTestUser();
      const b = await registerTestUser();
      const mine = await makeMonitor(a.user.id);

      const foreign = await agent.get(`/api/monitors/${mine._id}/analytics`).set(auth(b.token));
      expect(foreign.status).toBe(404);

      const unknown = new Monitor({})._id;
      const missing = await agent.get(`/api/monitors/${unknown}/analytics`).set(auth(a.token));
      expect(missing.status).toBe(404);

      const badRange = await agent
        .get(`/api/monitors/${mine._id}/analytics?range=30d`)
        .set(auth(a.token));
      expect(badRange.status).toBe(400);
      expect(badRange.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});

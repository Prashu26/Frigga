import { agent, registerTestUser } from '../helpers.js';
import { Monitor } from '../../src/models/Monitor.js';
import { CheckLog } from '../../src/models/CheckLog.js';
import { Incident } from '../../src/models/Incident.js';

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('monitors API', () => {
  it('create applies defaults (GET / 200 / 60s / 5000ms / threshold 2)', async () => {
    const { token, user } = await registerTestUser();
    const res = await agent
      .post('/api/monitors')
      .set(auth(token))
      .send({ name: 'API', url: 'http://127.0.0.1:4000/api/health' });

    expect(res.status).toBe(201);
    const m = res.body.data.monitor;
    expect(m.method).toBe('GET');
    expect(m.expectedStatus).toBe(200);
    expect(m.intervalSec).toBe(60);
    expect(m.timeoutMs).toBe(5000);
    expect(m.latencyThresholdMs).toBe(1000);
    expect(m.failureThreshold).toBe(2);
    expect(m.currentStatus).toBe('PENDING');
    expect(m.userId).toBe(user.id);
  });

  it('rejects bad enum/range values with 400 VALIDATION_ERROR', async () => {
    const { token } = await registerTestUser();
    const cases = [
      { name: 'X', url: 'http://127.0.0.1/', method: 'DELETE' },
      { name: 'X', url: 'http://127.0.0.1/', intervalSec: 45 },
      { name: 'X', url: 'http://127.0.0.1/', timeoutMs: 99999 },
      { name: 'X', url: 'ftp://127.0.0.1/file' },
      { name: 'X', url: 'not-a-url' },
    ];
    for (const body of cases) {
      const res = await agent.post('/api/monitors').set(auth(token)).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('latencyThresholdMs 50 -> 400 VALIDATION_ERROR (min is 100, not 500)', async () => {
    const { token } = await registerTestUser();
    const res = await agent
      .post('/api/monitors')
      .set(auth(token))
      .send({
        name: 'Latency',
        url: 'http://127.0.0.1:4000/api/health',
        latencyThresholdMs: 50,
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = (res.body.error.details || []).map((d) => d.path);
    expect(paths).toContain('latencyThresholdMs');
  });

  it('latencyThresholdMs 100 (the minimum) -> created', async () => {
    const { token } = await registerTestUser();
    const res = await agent
      .post('/api/monitors')
      .set(auth(token))
      .send({
        name: 'LatencyMin',
        url: 'http://127.0.0.1:4000/api/health',
        latencyThresholdMs: 100,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.monitor.latencyThresholdMs).toBe(100);
  });

  it('SSRF URL create -> 400 when private URLs disallowed', async () => {
    // helpers set ALLOW_PRIVATE_URLS=true for the whole suite; flip it here.
    const prev = process.env.ALLOW_PRIVATE_URLS;
    process.env.ALLOW_PRIVATE_URLS = 'false';
    try {
      const { token } = await registerTestUser();
      const res = await agent
        .post('/api/monitors')
        .set(auth(token))
        .send({ name: 'Metadata', url: 'http://169.254.169.254/latest/meta-data/' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details[0].path).toBe('url');
      expect(res.body.error.message).toMatch(/private or reserved/);
      expect(await Monitor.countDocuments()).toBe(0);
    } finally {
      process.env.ALLOW_PRIVATE_URLS = prev;
    }
  });

  it('is user-scoped: another user gets 404', async () => {
    const a = await registerTestUser();
    const b = await registerTestUser();
    const created = await agent
      .post('/api/monitors')
      .set(auth(a.token))
      .send({ name: 'Mine', url: 'http://127.0.0.1:4000/api/health' });
    const id = created.body.data.monitor._id;

    const res = await agent.get(`/api/monitors/${id}`).set(auth(b.token));
    expect(res.status).toBe(404);
  });

  it('pause sets isPaused; resume clears it', async () => {
    const { token } = await registerTestUser();
    const created = await agent
      .post('/api/monitors')
      .set(auth(token))
      .send({ name: 'Pausable', url: 'http://127.0.0.1:4000/api/health' });
    const id = created.body.data.monitor._id;

    const paused = await agent.post(`/api/monitors/${id}/pause`).set(auth(token)).send({});
    expect(paused.body.data.monitor.isPaused).toBe(true);

    const resumed = await agent.post(`/api/monitors/${id}/resume`).set(auth(token)).send({});
    expect(resumed.body.data.monitor.isPaused).toBe(false);
    expect(new Date(resumed.body.data.monitor.nextCheckAt).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('delete cascades to CheckLogs and Incidents (activeIncidents drops to 0)', async () => {
    const { token, user } = await registerTestUser();
    const created = await agent
      .post('/api/monitors')
      .set(auth(token))
      .send({ name: 'Doomed', url: 'http://127.0.0.1:4000/api/mock/down', failureThreshold: 1 });
    const id = created.body.data.monitor._id;

    // Force a DOWN probe so the monitor has logs and an OPEN incident.
    const check = await agent.post(`/api/monitors/${id}/check-now`).set(auth(token)).send({});
    expect(check.body.data.status).toBe('DOWN');
    expect(await CheckLog.countDocuments({ monitorId: id })).toBeGreaterThan(0);
    expect(await Incident.countDocuments({ monitorId: id, status: 'OPEN' })).toBe(1);

    const summaryBefore = await agent.get('/api/monitors/summary').set(auth(token));
    expect(summaryBefore.body.data.activeIncidents).toBe(1);

    const del = await agent.delete(`/api/monitors/${id}`).set(auth(token));
    expect(del.status).toBe(200);

    expect(await CheckLog.countDocuments({ monitorId: id })).toBe(0);
    expect(await Incident.countDocuments({ monitorId: id })).toBe(0);
    expect(await Monitor.countDocuments({ userId: user.id })).toBe(0);

    const summaryAfter = await agent.get('/api/monitors/summary').set(auth(token));
    expect(summaryAfter.body.data.activeIncidents).toBe(0);
  });

  it('invalid ObjectId param -> 400', async () => {
    const { token } = await registerTestUser();
    const res = await agent.get('/api/monitors/not-an-id').set(auth(token));
    expect(res.status).toBe(400);
  });

  it('all monitor routes require auth', async () => {
    const res = await agent.get('/api/monitors');
    expect(res.status).toBe(401);
  });

  it('list filters by status and search', async () => {
    const { token } = await registerTestUser();
    await agent.post('/api/monitors').set(auth(token)).send({ name: 'Alpha API', url: 'http://127.0.0.1:4000/api/health' });
    await agent.post('/api/monitors').set(auth(token)).send({ name: 'Beta API', url: 'http://127.0.0.1:4000/api/mock/down' });

    const all = await agent.get('/api/monitors').set(auth(token));
    expect(all.body.data.total).toBe(2);

    const searched = await agent.get('/api/monitors?search=Alpha').set(auth(token));
    expect(searched.body.data.total).toBe(1);
    expect(searched.body.data.items[0].name).toBe('Alpha API');

    const pending = await agent.get('/api/monitors?status=PENDING').set(auth(token));
    expect(pending.body.data.total).toBe(2);

    const down = await agent.get('/api/monitors?status=DOWN').set(auth(token));
    expect(down.body.data.total).toBe(0);
  });
});

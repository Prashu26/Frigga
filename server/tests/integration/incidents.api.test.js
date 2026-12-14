import { agent, registerTestUser } from '../helpers.js';
import { Monitor } from '../../src/models/Monitor.js';
import { Incident } from '../../src/models/Incident.js';

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('GET /api/incidents', () => {
  it('lists owner-scoped incidents with status filter + pagination shape', async () => {
    const a = await registerTestUser();
    const b = await registerTestUser();

    const monitorA = await Monitor.create({
      userId: a.user.id, name: 'Monitor Alpha', url: 'http://127.0.0.1:4000/api/health',
      currentStatus: 'DOWN', nextCheckAt: new Date(),
    });
    const monitorB = await Monitor.create({
      userId: b.user.id, name: 'Monitor Beta', url: 'http://127.0.0.1:4000/api/health',
      currentStatus: 'DOWN', nextCheckAt: new Date(),
    });

    await Incident.create({
      monitorId: monitorA._id, userId: a.user.id, status: 'OPEN',
      rootCause: 'Expected HTTP 200, got 503', failedChecksCount: 3,
    });
    await Incident.create({
      monitorId: monitorA._id, userId: a.user.id, status: 'RESOLVED',
      startedAt: new Date(Date.now() - 3600_000),
      resolvedAt: new Date(Date.now() - 3000_000),
      durationSec: 600, rootCause: 'timeout', failedChecksCount: 2,
    });
    await Incident.create({
      monitorId: monitorB._id, userId: b.user.id, status: 'OPEN',
      rootCause: 'other user incident', failedChecksCount: 1,
    });

    const all = await agent.get('/api/incidents').set(auth(a.token));
    expect(all.status).toBe(200);
    expect(all.body.data.total).toBe(2); // B's incident not visible
    expect(all.body.data.page).toBe(1);
    expect(all.body.data.totalPages).toBeGreaterThanOrEqual(1);

    const open = await agent.get('/api/incidents?status=OPEN').set(auth(a.token));
    expect(open.body.data.total).toBe(1);
    expect(open.body.data.items[0].status).toBe('OPEN');

    const unauthenticated = await agent.get('/api/incidents');
    expect(unauthenticated.status).toBe(401);
  });
});

describe('mock endpoints', () => {
  it('/api/mock/healthy -> 200 fast', async () => {
    const start = Date.now();
    const res = await agent.get('/api/mock/healthy');
    expect(Date.now() - start).toBeLessThan(1000);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
  });

  it('/api/mock/slow -> 200 after ~1500ms', async () => {
    const start = Date.now();
    const res = await agent.get('/api/mock/slow');
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(1400);
    expect(res.status).toBe(200);
  }, 10000);

  it('/api/mock/down -> 503', async () => {
    const res = await agent.get('/api/mock/down');
    expect(res.status).toBe(503);
  });

  it('/api/mock/flaky -> 200 or 500 with a status body either way', async () => {
    const res = await agent.get('/api/mock/flaky');
    expect([200, 500]).toContain(res.status);
    expect(res.body.status).toMatch(/flaky/);
  });

  it('/api/health -> ok', async () => {
    const res = await agent.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

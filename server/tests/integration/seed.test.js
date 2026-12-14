import { agent } from '../helpers.js';
import { User } from '../../src/models/User.js';
import { Monitor } from '../../src/models/Monitor.js';
import { CheckLog } from '../../src/models/CheckLog.js';
import { Incident } from '../../src/models/Incident.js';
import { seed } from '../../src/scripts/seed.js';

// seed() reuses the worker's existing Mongoose connection (same test DB), so
// no reconnect dance is needed — it only opens/closes its own connection
// when run standalone from the CLI.
describe('seed idempotency', () => {
  it('running seed twice leaves one demo user and four monitors', async () => {
    process.env.SEED_DB_NAME = 'pulsewatch-test';
    await seed();

    expect(await User.countDocuments({ email: 'demo@pulsewatch.dev' })).toBe(1);
    const demo = await User.findOne({ email: 'demo@pulsewatch.dev' });
    expect(await Monitor.countDocuments({ userId: demo._id })).toBe(4);
    expect(await CheckLog.countDocuments()).toBeGreaterThan(100); // 24h backfill
    expect(
      await Incident.countDocuments({ userId: demo._id, status: 'OPEN' }),
    ).toBeGreaterThanOrEqual(1);

    await seed();

    expect(await User.countDocuments({ email: 'demo@pulsewatch.dev' })).toBe(1);
    expect(await Monitor.countDocuments({ userId: demo._id })).toBe(4);
  });

  it('final backfilled log lands inside the intended window', async () => {
    process.env.SEED_DB_NAME = 'pulsewatch-test';
    await seed();

    const demo = await User.findOne({ email: 'demo@pulsewatch.dev' });
    const down = await Monitor.findOne({ userId: demo._id, name: 'Mock — Down API' });
    const slow = await Monitor.findOne({ userId: demo._id, name: 'Mock — Slow API' });
    expect(down).toBeTruthy();
    expect(slow).toBeTruthy();

    const latestDown = await CheckLog.findOne({ monitorId: down._id }).sort({ checkedAt: -1 });
    expect(latestDown.status).toBe('DOWN');
    expect(latestDown.httpStatus).toBe(503);

    const latestSlow = await CheckLog.findOne({ monitorId: slow._id }).sort({ checkedAt: -1 });
    expect(latestSlow.status).toBe('DEGRADED');
    expect(latestSlow.responseTimeMs).toBeGreaterThan(slow.latencyThresholdMs);
  });

  it('demo login works after seeding', async () => {
    process.env.SEED_DB_NAME = 'pulsewatch-test';
    await seed();

    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'demo@pulsewatch.dev', password: 'demo1234' });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
  });
});

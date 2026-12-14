import { agent, registerTestUser } from '../helpers.js';
import { User } from '../../src/models/User.js';

describe('POST /api/auth/register', () => {
  it('registers and returns a token, storing a hashed password', async () => {
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'supersecret1' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('ada@example.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({ email: 'ada@example.com' });
    expect(stored.passwordHash).not.toBe('supersecret1');
    expect(stored.passwordHash.length).toBeGreaterThan(20);
  });

  it('duplicate email -> 409 CONFLICT', async () => {
    await agent
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'dup@example.com', password: 'supersecret1' });
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Ada 2', email: 'dup@example.com', password: 'supersecret1' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('short password -> 400 VALIDATION_ERROR with field details', async () => {
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'short@example.com', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.some((d) => d.path === 'password')).toBe(true);
  });

  it('invalid email -> 400 VALIDATION_ERROR', async () => {
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'not-an-email', password: 'supersecret1' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.some((d) => d.path === 'email')).toBe(true);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    const { user } = await registerTestUser({ email: 'login@example.com', password: 'password123' });
    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.id).toBe(user.id);
  });

  it('wrong password -> 401', async () => {
    await registerTestUser({ email: 'wp@example.com', password: 'password123' });
    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'wp@example.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('unknown email -> 401 (same message, no user enumeration)', async () => {
    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever123' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('without a token -> 401', async () => {
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('with a token -> profile', async () => {
    const { token, user } = await registerTestUser();
    const res = await agent.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(user.id);
  });

  it('with a garbage token -> 401', async () => {
    const res = await agent.get('/api/auth/me').set('Authorization', 'Bearer garbage');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/demo', () => {
  it('creates the demo account on first call and logs in', async () => {
    const res1 = await agent.post('/api/auth/demo').send({});
    expect(res1.status).toBe(200);
    expect(res1.body.data.demo).toBe(true);
    expect(res1.body.data.user.email).toBe('demo@pulsewatch.dev');

    const res2 = await agent.post('/api/auth/demo').send({});
    expect(res2.status).toBe(200);
    expect(res2.body.data.user.id).toBe(res1.body.data.user.id);
    expect(await User.countDocuments({ email: 'demo@pulsewatch.dev' })).toBe(1);
  });
});

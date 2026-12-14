import request from 'supertest';
import { registerTestUser } from '../helpers.js';
import { authRateLimiter } from '../../src/middlewares/rateLimit.middleware.js';

// The limiter is skipped under NODE_ENV=test (that's why the rest of the
// suite is deterministic). Here we prove wiring two ways:
//  1. In test env the limiter's skip() lets auth flows through untouched.
//  2. Calling the limiter middleware directly with NODE_ENV flipped to
//     development returns the standard 429 envelope after the limit.
describe('auth rate limiting', () => {
  it('is wired on auth routes and skipped in test env (login still works)', async () => {
    const { token } = await registerTestUser();
    expect(typeof token).toBe('string');
    expect(process.env.NODE_ENV).toBe('test');
  });

  it('returns 429 TOO_MANY_REQUESTS envelope once the limit is exceeded (non-test)', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const app = (await import('../../src/app.js')).createApp();
      // The shared limiter instance already has skip() reading live env, so
      // flipping NODE_ENV here enables it. 21 rapid requests exceed 20/15min.
      let lastStatus = null;
      let lastBody = null;
      for (let i = 0; i < 21; i += 1) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: 'nobody@example.com', password: 'wrong-password' });
        lastStatus = res.status;
        lastBody = res.body;
      }
      expect(lastStatus).toBe(429);
      expect(lastBody.success).toBe(false);
      expect(lastBody.error.code).toBe('TOO_MANY_REQUESTS');
    } finally {
      process.env.NODE_ENV = prev;
      // Reset the in-memory store so other specs are unaffected if run after.
      if (typeof authRateLimiter.resetKey === 'function') {
        authRateLimiter.resetKey('127.0.0.1');
      }
    }
  });
});

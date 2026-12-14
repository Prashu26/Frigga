import loadEnv from '../../src/config/env.js';

const base = {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/db',
  JWT_SECRET: 'test-secret-that-is-at-least-16-chars',
};

describe('env schema — ALLOW_PRIVATE_URLS parsing', () => {
  it('"false" parses to false (not z.coerce.boolean true)', () => {
    expect(loadEnv({ ...base, ALLOW_PRIVATE_URLS: 'false' }).ALLOW_PRIVATE_URLS).toBe(false);
  });

  it('"true" and boolean true parse to true; unset defaults false', () => {
    expect(loadEnv({ ...base, ALLOW_PRIVATE_URLS: 'true' }).ALLOW_PRIVATE_URLS).toBe(true);
    expect(loadEnv({ ...base, ALLOW_PRIVATE_URLS: true }).ALLOW_PRIVATE_URLS).toBe(true);
    expect(loadEnv({ ...base }).ALLOW_PRIVATE_URLS).toBe(false);
  });

  it('FRONTEND_ORIGIN passes through when set', () => {
    const env = loadEnv({ ...base, FRONTEND_ORIGIN: 'http://a.example,http://b.example' });
    expect(env.FRONTEND_ORIGIN).toBe('http://a.example,http://b.example');
  });
});

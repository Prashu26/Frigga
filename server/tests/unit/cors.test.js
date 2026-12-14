import { corsOrigin } from '../../src/app.js';

function call(origin) {
  return new Promise((resolve) => {
    corsOrigin(origin, (err, allowed) => resolve({ err, allowed }));
  });
}

const prevNodeEnv = process.env.NODE_ENV;
const prevOrigin = process.env.FRONTEND_ORIGIN;

afterEach(() => {
  process.env.NODE_ENV = prevNodeEnv;
  if (prevOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
  else process.env.FRONTEND_ORIGIN = prevOrigin;
});

describe('CORS origin policy', () => {
  it('allowlisted origin passes; others denied', async () => {
    process.env.FRONTEND_ORIGIN = 'http://localhost:5173, https://app.example.com';
    expect((await call('http://localhost:5173')).allowed).toBe(true);
    expect((await call('https://app.example.com')).allowed).toBe(true);
    const denied = await call('https://evil.example.com');
    expect(denied.err).toBeInstanceOf(Error);
    expect(denied.allowed).toBeUndefined();
  });

  it('no explicit origin (non-browser) always passes', async () => {
    process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
    expect((await call(undefined)).allowed).toBe(true);
    delete process.env.FRONTEND_ORIGIN;
    process.env.NODE_ENV = 'production';
    expect((await call(undefined)).allowed).toBe(true);
  });

  it('development + unset reflects any origin', async () => {
    delete process.env.FRONTEND_ORIGIN;
    process.env.NODE_ENV = 'development';
    expect((await call('http://localhost:5173')).allowed).toBe(true);
  });

  it('production + unset denies cross-origin silently (no throw to 500 path)', async () => {
    delete process.env.FRONTEND_ORIGIN;
    process.env.NODE_ENV = 'production';
    const { err, allowed } = await call('https://evil.example.com');
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('Not allowed by CORS');
    expect(allowed).toBeUndefined();
  });
});

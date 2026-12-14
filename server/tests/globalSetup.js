import { MongoMemoryServer } from 'mongodb-memory-server';

// Jest globalSetup (main process): boot one in-memory MongoDB for the whole
// suite and hand its URI to workers via process.env, which Jest forks inherit.
export default async function globalSetup() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-16-chars';
  process.env.JWT_EXPIRES_IN = '24h';
  process.env.BCRYPT_SALT_ROUNDS = '4'; // fast hashing in tests
  process.env.ALLOW_PRIVATE_URLS = 'true'; // mock endpoints live on localhost

  const mongod = await MongoMemoryServer.create();
  globalThis.__MONGOD__ = mongod;
  process.env.MONGODB_URI = mongod.getUri();
}

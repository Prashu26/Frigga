import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Monitor } from '../src/models/Monitor.js';
import { CheckLog } from '../src/models/CheckLog.js';
import { Incident } from '../src/models/Incident.js';

export const app = createApp();
export const agent = request(app);

beforeAll(async () => {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: 'pulsewatch-test' });
  }
});

afterAll(async () => {
  await mongoose.disconnect();
});

export async function clearDb() {
  await Promise.all([
    User.deleteMany({}),
    Monitor.deleteMany({}),
    CheckLog.deleteMany({}),
    Incident.deleteMany({}),
  ]);
}

beforeEach(async () => {
  await clearDb();
});

/** Register a throwaway user and return { user, token }. */
export async function registerTestUser(overrides = {}) {
  const suffix = Math.random().toString(36).slice(2, 10);
  const body = {
    name: 'Test User',
    email: `user${suffix}@example.com`,
    password: 'password123',
    ...overrides,
  };
  const res = await agent.post('/api/auth/register').send(body);
  if (res.status !== 201) {
    throw new Error(`registerTestUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.data; // { user, token }
}

export { mongoose };

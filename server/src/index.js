import './config/envFile.js'; // loads repo-root .env (see config/envFile.js)
import loadEnv from './config/env.js';
import { connectDB } from './config/db.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { startScheduler, stopScheduler } from './workers/scheduler.js';

const env = loadEnv(process.env);
logger.info({ env: env.NODE_ENV, port: env.PORT }, 'starting PulseWatch server');

await connectDB();

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info(`PulseWatch API listening on http://localhost:${env.PORT}`);
});

// Scheduler auto-start is guarded inside startScheduler(): it never arms
// when NODE_ENV === 'test'.
if (env.NODE_ENV !== 'test') {
  startScheduler();
}

async function shutdown(signal) {
  logger.info(`${signal} received — shutting down`);
  stopScheduler();
  server.close(async () => {
    const mongoose = (await import('mongoose')).default;
    await mongoose.connection.close();
    process.exit(0);
  });
  // Force-exit if connections hang.
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

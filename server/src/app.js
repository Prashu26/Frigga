import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { errorMiddleware, notFoundHandler } from './middlewares/error.middleware.js';
import { logger } from './config/logger.js';
import authRoutes from './routes/auth.routes.js';
import monitorRoutes from './routes/monitor.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import healthRoutes from './routes/health.routes.js';
import mockRoutes from './routes/mock.routes.js';

/**
 * CORS origin policy.
 *
 * - FRONTEND_ORIGIN set (comma-separated allowlist): only those origins are
 *   reflected; everything else is denied.
 * - Unset + NODE_ENV=development: reflect the request origin (local dev).
 * - Unset + NODE_ENV=production: deny cross-origin requests (your recorded
 *   decision) — no reflected Access-Control-Allow-Origin. Same-origin and
 *   no-Origin (non-browser) requests are unaffected either way.
 */
export function corsOrigin(origin, callback) {
  const allowlist = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowlist.length > 0) {
    if (!origin || allowlist.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  }
  if (process.env.NODE_ENV !== 'production') {
    return callback(null, true);
  }
  if (!origin) return callback(null, true);
  return callback(new Error('Not allowed by CORS'));
}

/**
 * Build the Express app without binding a port or touching the DB/scheduler,
 * so tests can import and exercise it via supertest.
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Request logging (skip in test to keep output clean).
  if (process.env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        logger.info(
          { method: req.method, url: req.originalUrl, status: res.statusCode, ms: Date.now() - start },
          'request',
        );
      });
      next();
    });
  }

  app.use('/api/auth', authRoutes);
  app.use('/api/monitors', monitorRoutes);
  app.use('/api/incidents', incidentRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/mock', mockRoutes);

  app.use(notFoundHandler);
  app.use(errorMiddleware);

  return app;
}

export default createApp;

import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { logger } from '../config/logger.js';

function sendError(res, statusCode, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(statusCode).json({ success: false, error });
}

export function notFoundHandler(req, res, next) {
  return next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Central error handler. Always responds with the envelope:
 * { success: false, error: { code, message, details? } }
 * Handles AppError, ZodError, Mongoose ValidationError/CastError and duplicate-key (11000).
 */
// eslint-disable-next-line no-unused-vars
export function errorMiddleware(err, req, res, next) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) logger.error({ err }, err.message);
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.entries(err.errors || {}).map(([path, e]) => ({
      path,
      message: e.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err && err.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', `Invalid ${err.path || 'id'}: ${err.value}`);
  }

  if (err && err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return sendError(res, 409, 'DUPLICATE_KEY', `A record with this ${field} already exists`);
  }

  if (err && err.name === 'JsonWebTokenError') {
    return sendError(res, 401, 'UNAUTHORIZED', 'Invalid or expired token');
  }
  if (err && err.name === 'TokenExpiredError') {
    return sendError(res, 401, 'UNAUTHORIZED', 'Token has expired');
  }

  if (err && err.message === 'Not allowed by CORS') {
    return sendError(res, 403, 'FORBIDDEN', 'Origin not allowed by CORS');
  }

  logger.error({ err }, 'Unhandled error');
  const isProd = process.env.NODE_ENV === 'production';
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    isProd ? 'Internal server error' : err.message || 'Internal server error',
  );
}

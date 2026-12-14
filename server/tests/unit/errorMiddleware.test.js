import mongoose from 'mongoose';
import { errorMiddleware } from '../../src/middlewares/error.middleware.js';
import { Monitor } from '../../src/models/Monitor.js';

function mockRes() {
  const res = {};
  res.statusCode = null;
  res.body = null;
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

describe('errorMiddleware — Mongoose ValidationError branch', () => {
  it('maps a real model ValidationError to 400 VALIDATION_ERROR with details', async () => {
    // latencyThresholdMs 50 violates the model minimum (100): producing this
    // error via validate() exercises the exact class the middleware branches on.
    const doc = new Monitor({
      userId: new mongoose.Types.ObjectId(),
      name: 'X',
      url: 'http://example.com/',
      latencyThresholdMs: 50,
    });
    let validationError = null;
    try {
      await doc.validate();
    } catch (err) {
      validationError = err;
    }
    expect(validationError).toBeInstanceOf(mongoose.Error.ValidationError);

    const res = mockRes();
    errorMiddleware(validationError, {}, res, () => {});

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.some((d) => d.path === 'latencyThresholdMs')).toBe(true);
  });

  it('never falls through to 500 for a ValidationError-shaped error', () => {
    const err = new mongoose.Error.ValidationError(
      new Monitor({ userId: new mongoose.Types.ObjectId(), name: 'X', url: 'http://example.com/' }),
    );
    err.errors = { name: { message: 'Path `name` is required.' } };
    const res = mockRes();
    errorMiddleware(err, {}, res, () => {});
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([{ path: 'name', message: 'Path `name` is required.' }]);
  });
});

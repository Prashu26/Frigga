import { classify } from '../../src/services/probe.service.js';

const monitor = {
  expectedStatus: 200,
  latencyThresholdMs: 1000,
};

describe('probe.classify', () => {
  it('UP when expected status and within latency threshold', () => {
    expect(
      classify(monitor, { httpStatus: 200, responseTimeMs: 120, errorMessage: null }),
    ).toBe('UP');
  });

  it('DEGRADED when expected status but latency over threshold', () => {
    expect(
      classify(monitor, { httpStatus: 200, responseTimeMs: 1500, errorMessage: null }),
    ).toBe('DEGRADED');
  });

  it('DOWN on status mismatch', () => {
    expect(
      classify(monitor, { httpStatus: 503, responseTimeMs: 40, errorMessage: null }),
    ).toBe('DOWN');
    expect(
      classify(monitor, { httpStatus: 404, responseTimeMs: 40, errorMessage: null }),
    ).toBe('DOWN');
  });

  it('DOWN on network error even with null status', () => {
    expect(
      classify(monitor, { httpStatus: null, responseTimeMs: 5000, errorMessage: 'Request timed out after 5000ms' }),
    ).toBe('DOWN');
  });

  it('DOWN when errorMessage is set even if status matches (defensive)', () => {
    expect(
      classify(monitor, { httpStatus: 200, responseTimeMs: 10, errorMessage: 'socket hang up' }),
    ).toBe('DOWN');
  });

  it('respects custom expectedStatus', () => {
    expect(
      classify({ expectedStatus: 201, latencyThresholdMs: 500 }, { httpStatus: 201, responseTimeMs: 100, errorMessage: null }),
    ).toBe('UP');
    expect(
      classify({ expectedStatus: 201, latencyThresholdMs: 500 }, { httpStatus: 200, responseTimeMs: 100, errorMessage: null }),
    ).toBe('DOWN');
  });

  it('boundary: responseTimeMs exactly at threshold is UP, 1ms over is DEGRADED', () => {
    expect(
      classify(monitor, { httpStatus: 200, responseTimeMs: 1000, errorMessage: null }),
    ).toBe('UP');
    expect(
      classify(monitor, { httpStatus: 200, responseTimeMs: 1001, errorMessage: null }),
    ).toBe('DEGRADED');
  });
});

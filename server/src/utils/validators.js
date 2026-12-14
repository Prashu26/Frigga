import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().toLowerCase().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export const demoSchema = z.object({});

// NOTE: z.enum() in Zod v3 only validates *strings* — numeric values like
// 30/60/300 must go through coerce + refine instead.
const intervalSecField = z.coerce
  .number()
  .int()
  .refine((v) => [30, 60, 300].includes(v), {
    message: 'intervalSec must be one of 30, 60, 300',
  });

const monitorBase = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  url: z
    .string()
    .trim()
    .url('URL must be a valid URL')
    .refine(
      (value) => {
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Only http:// and https:// URLs are allowed' },
    ),
  method: z.enum(['GET', 'HEAD', 'POST']).optional().default('GET'),
  expectedStatus: z.coerce.number().int().min(100).max(599).optional().default(200),
  timeoutMs: z.coerce.number().int().min(500).max(15000).optional().default(5000),
  latencyThresholdMs: z.coerce.number().int().min(100).optional().default(1000),
  intervalSec: intervalSecField.optional().default(60),
  failureThreshold: z.coerce.number().int().min(1).max(10).optional().default(2),
};

export const createMonitorSchema = z.object(monitorBase);

export const updateMonitorSchema = z.object({
  name: monitorBase.name.optional(),
  url: z.string().trim().url('URL must be a valid URL').optional(),
  method: z.enum(['GET', 'HEAD', 'POST']).optional(),
  expectedStatus: z.coerce.number().int().min(100).max(599).optional(),
  timeoutMs: z.coerce.number().int().min(500).max(15000).optional(),
  latencyThresholdMs: z.coerce.number().int().min(100).optional(),
  intervalSec: z.preprocess(
    (v) => (typeof v === 'string' ? Number(v) : v),
    z.enum([30, 60, 300]),
  ).optional(),
  failureThreshold: z.coerce.number().int().min(1).max(10).optional(),
  isPaused: z.boolean().optional(),
});

export const monitorIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid monitor id'),
});

export const listMonitorsQuerySchema = z.object({
  status: z.enum(['PENDING', 'UP', 'DEGRADED', 'DOWN']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const listIncidentsQuerySchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED']).optional(),
  monitorId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid monitor id').optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const analyticsQuerySchema = z.object({
  range: z.enum(['24h', '7d']).optional().default('24h'),
});

export const logsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});

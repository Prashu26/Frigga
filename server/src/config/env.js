import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().url(),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('24h'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().min(4).max(16).default(12),
  // z.coerce.boolean() maps ANY non-empty string (incl. "false") to true.
  // Only boolean true / the string "true" count as true.
  ALLOW_PRIVATE_URLS: z
    .preprocess((v) => v === true || v === 'true', z.boolean())
    .default(false),
  FRONTEND_ORIGIN: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export default function loadEnv(rawEnv) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
    throw new Error(
      `Invalid environment configuration: ${JSON.stringify(details, null, 2)}`,
    );
  }
  return parsed.data;
}

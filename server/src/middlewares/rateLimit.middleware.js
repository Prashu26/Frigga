import rateLimit from 'express-rate-limit';

/**
 * Auth rate limiter: 20 requests per 15 minutes per IP on register/login/demo.
 * Skipped entirely under NODE_ENV=test so the suite stays deterministic;
 * outside tests a breach returns the standard error envelope with 429.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many requests, please try again later.',
      },
    });
  },
});

export default authRateLimiter;

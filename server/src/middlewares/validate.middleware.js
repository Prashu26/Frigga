import { ZodError } from 'zod';

/**
 * Validate req.body / req.query / req.params against a Zod schema.
 * Parsed (coerced) values replace the raw ones on the request.
 * Usage: validate({ body: registerSchema }) or validate(registerSchema) for body.
 */
export function validate(schemas) {
  const normalized =
    schemas && typeof schemas === 'object' && !('safeParse' in schemas)
      ? schemas
      : { body: schemas };

  return (req, res, next) => {
    try {
      if (normalized.body) req.body = normalized.body.parse(req.body ?? {});
      if (normalized.query) req.query = normalized.query.parse(req.query ?? {});
      if (normalized.params) req.params = normalized.params.parse(req.params ?? {});
      return next();
    } catch (err) {
      if (err instanceof ZodError) return next(err);
      return next(err);
    }
  };
}

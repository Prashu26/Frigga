export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    if (details !== undefined) this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

AppError.badRequest = (message = 'Bad request', details) =>
  new AppError(message, 400, 'BAD_REQUEST', details);

AppError.unauthorized = (message = 'Unauthorized') =>
  new AppError(message, 401, 'UNAUTHORIZED');

AppError.forbidden = (message = 'Forbidden') =>
  new AppError(message, 403, 'FORBIDDEN');

AppError.notFound = (message = 'Not found') =>
  new AppError(message, 404, 'NOT_FOUND');

AppError.conflict = (message = 'Conflict', details) =>
  new AppError(message, 409, 'CONFLICT', details);

AppError.validation = (message = 'Validation failed', details) =>
  new AppError(message, 400, 'VALIDATION_ERROR', details);

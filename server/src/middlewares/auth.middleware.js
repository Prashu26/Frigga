import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../services/auth.service.js';

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(AppError.unauthorized('Authentication token required'));
  }
  const payload = verifyToken(token);
  if (!payload) {
    return next(AppError.unauthorized('Invalid or expired token'));
  }
  req.user = { id: payload.sub, email: payload.email };
  return next();
}

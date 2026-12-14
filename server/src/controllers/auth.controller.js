import * as authService from '../services/auth.service.js';

export async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function demo(req, res, next) {
  try {
    const result = await authService.demoLogin();
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    return res.json({ success: true, data: { user } });
  } catch (err) {
    return next(err);
  }
}

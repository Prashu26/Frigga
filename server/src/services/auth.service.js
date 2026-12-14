import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export const DEMO_CREDENTIALS = {
  name: 'Demo User',
  email: 'demo@pulsewatch.dev',
  password: 'demo1234',
};

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  const expiresIn = process.env.JWT_EXPIRES_IN || '24h';
  return jwt.sign({ sub: String(user._id), email: user.email }, secret, { expiresIn });
}

function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email, createdAt: user.createdAt };
}

async function hashPassword(password) {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
  return bcrypt.hash(password, rounds);
}

export async function register({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw AppError.conflict('An account with this email already exists');
  }
  const passwordHash = await hashPassword(password);
  const user = await User.create({ name, email, passwordHash });
  return { user: publicUser(user), token: signToken(user) };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email });
  if (!user) {
    throw AppError.unauthorized('Invalid email or password');
  }
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw AppError.unauthorized('Invalid email or password');
  }
  return { user: publicUser(user), token: signToken(user) };
}

/**
 * One-click demo login. Only works for the seeded demo account, so the
 * button can never be abused to mint sessions for arbitrary users.
 */
export async function demoLogin() {
  let user = await User.findOne({ email: DEMO_CREDENTIALS.email });
  if (!user) {
    const passwordHash = await hashPassword(DEMO_CREDENTIALS.password);
    user = await User.create({
      name: DEMO_CREDENTIALS.name,
      email: DEMO_CREDENTIALS.email,
      passwordHash,
    });
  }
  return { user: publicUser(user), token: signToken(user), demo: true };
}

export async function getProfile(userId) {
  const user = await User.findById(userId);
  if (!user) throw AppError.notFound('User not found');
  return publicUser(user);
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

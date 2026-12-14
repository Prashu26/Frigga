import mongoose from 'mongoose';

/**
 * Derive the database name from a MongoDB connection string.
 * Uses the URL pathname (`/dbname`), percent-decoded, falling back when the
 * URI carries no db path. Handles mongodb:// and mongodb+srv:// and never
 * throws for valid Mongo URIs.
 */
export function resolveDbName(uri, fallback = 'pulsewatch') {
  try {
    const parsed = new URL(uri);
    const raw = parsed.pathname.replace(/^\//, '');
    if (!raw) return fallback;
    return decodeURIComponent(raw) || fallback;
  } catch {
    return fallback;
  }
}

/** Redacted one-line description of the target DB — never logs credentials. */
function describeTarget(uri) {
  try {
    const parsed = new URL(uri);
    const hosts = parsed.host || 'localhost';
    return `${hosts}/${resolveDbName(uri)}`;
  } catch {
    return 'unknown host';
  }
}

export async function connectDB() {
  const { MONGODB_URI, NODE_ENV } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  const mongoOpts = {
    dbName: resolveDbName(MONGODB_URI),
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    family: 4,
    ...(NODE_ENV !== 'production' && {
      retryWrites: true,
      w: 'majority',
    }),
  };

  try {
    await mongoose.connect(MONGODB_URI, mongoOpts);
    // Log only host/db — the full URI may embed a username/password.
    console.log(`✅ Connected to MongoDB at ${describeTarget(MONGODB_URI)}`);

    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected');
    });
    // Note: no SIGINT handler here — shutdown is owned solely by index.js.
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
}

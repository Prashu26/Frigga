import mongoose from 'mongoose';
import loadEnv from './env.js';

function parseMongoURI(uri) {
  const parsed = new URL(uri.replace(/\\s+/g, ''));
  const auth = parsed.username || '';
  const dbName = parsed.hash.slice(1) || 'pulsewatch';
  return { auth, dbName };
}

export async function connectDB() {
  const { MONGODB_URI, NODE_ENV } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  const mongoOpts = {
    dbName: 'pulsewatch',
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
    console.log(`✅ Connected to MongoDB at ${MONGODB_URI}`);

    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected');
    });

    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
}

import mongoose from 'mongoose';
import { Schema } from 'mongoose';

const VALID_METHODS = ['GET', 'HEAD', 'POST'];
const VALID_INTERVALS = [30, 60, 300];

const monitorSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    method: {
      type: String,
      enum: VALID_METHODS,
      default: 'GET',
    },
    expectedStatus: {
      type: Number,
      default: 200,
      min: 100,
      max: 599,
    },
    timeoutMs: {
      type: Number,
      default: 5000,
      min: 500,
      max: 15000,
    },
    latencyThresholdMs: {
      type: Number,
      default: 1000,
      min: 100,
    },
    intervalSec: {
      type: Number,
      enum: VALID_INTERVALS,
      default: 60,
    },
    failureThreshold: {
      type: Number,
      default: 2,
      min: 1,
    },
    isPaused: {
      type: Boolean,
      default: false,
    },
    currentStatus: {
      type: String,
      enum: ['PENDING', 'UP', 'DEGRADED', 'DOWN'],
      default: 'PENDING',
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCheckedAt: {
      type: Date,
    },
    nextCheckAt: {
      type: Date,
      index: true,
    },
  },
  { timestamps: false },
);

monitorSchema.index({ userId: 1, currentStatus: 1 });
monitorSchema.index({ nextCheckAt: 1, currentStatus: 1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
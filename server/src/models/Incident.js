import mongoose from 'mongoose';
import { Schema } from 'mongoose';

const incidentSchema = new Schema(
  {
    monitorId: {
      type: Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['OPEN', 'RESOLVED'],
      default: 'OPEN',
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
    },
    durationSec: {
      type: Number,
    },
    rootCause: {
      type: String,
      trim: true,
    },
    failedChecksCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: false },
);

export const Incident = mongoose.model('Incident', incidentSchema);
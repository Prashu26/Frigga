import mongoose from 'mongoose';
import { Schema } from 'mongoose';

const VALID_LOG_STATUS = ['UP', 'DEGRADED', 'DOWN'];

const checkLogSchema = new Schema(
  {
    monitorId: {
      type: Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: VALID_LOG_STATUS,
      required: true,
    },
    httpStatus: {
      type: Number,
    },
    responseTimeMs: {
      type: Number,
      min: 0,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    // NOTE: no `index: true` here — the TTL index below owns this field, and
    // declaring both makes Mongoose warn and can drop expireAfterSeconds.
    checkedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false },
);

checkLogSchema.index({ monitorId: 1, checkedAt: -1 });

// TTL index: auto-expire check logs after 7 days (604800 seconds)
checkLogSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 604800 });

export const CheckLog = mongoose.model('CheckLog', checkLogSchema);
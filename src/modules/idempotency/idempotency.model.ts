import { Schema, model } from "mongoose";
const idempotencySchema = new Schema({
  customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  key: { type: String, required: true },
  requestHash: { type: String, required: true },
  status: { type: String, enum: ["processing", "completed"], default: "processing", required: true },
  response: Schema.Types.Mixed,
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });
idempotencySchema.index({ customerId: 1, key: 1 }, { unique: true });
export const IdempotencyRecord = model("IdempotencyRecord", idempotencySchema);

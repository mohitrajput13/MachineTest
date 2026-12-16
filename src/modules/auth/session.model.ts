import { Schema, model } from "mongoose";
const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  familyId: { type: String, required: true, index: true },
  sessionId: { type: String, required: true, unique: true },
  tokenHash: { type: String, required: true, unique: true },
  revokedAt: Date,
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });
sessionSchema.index({ userId: 1, revokedAt: 1 });
export const Session = model("Session", sessionSchema);

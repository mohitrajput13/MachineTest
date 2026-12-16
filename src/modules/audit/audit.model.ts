import { Schema, model } from "mongoose";
const auditSchema = new Schema({
  actorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  action: { type: String, required: true, index: true },
  entityType: { type: String, required: true },
  entityId: { type: String, required: true, index: true },
  beforeState: Schema.Types.Mixed,
  afterState: Schema.Types.Mixed,
  timestamp: { type: Date, default: Date.now, immutable: true }
}, { versionKey: false, strict: true });
auditSchema.pre(["updateOne", "updateMany", "findOneAndUpdate", "deleteOne", "deleteMany", "replaceOne"], function () {
  throw new Error("AuditLog is append-only");
});
export const AuditLog = model("AuditLog", auditSchema);

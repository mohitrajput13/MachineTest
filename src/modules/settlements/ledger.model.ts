import { Schema, model } from "mongoose";
const ledgerSchema = new Schema({
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
  subOrderId: { type: String, required: true, unique: true },
  vendorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  currency: { type: String, default: "INR", immutable: true },
  grossAmount: { type: Number, required: true, immutable: true },
  taxAmount: { type: Number, required: true, immutable: true },
  commissionAmount: { type: Number, required: true, immutable: true },
  payableAmount: { type: Number, required: true, immutable: true },
  status: { type: String, enum: ["pending", "payable", "paid", "reversed"], default: "pending" },
  paidAt: Date
}, { timestamps: true });
ledgerSchema.pre(["updateOne", "updateMany", "findOneAndUpdate", "deleteOne", "deleteMany"], function () {
  throw new Error("Ledger financial amounts are immutable; create reversal entries instead");
});
export const SettlementLedger = model("SettlementLedger", ledgerSchema);

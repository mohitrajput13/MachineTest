import { Schema, model } from "mongoose";
const lineSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  title: { type: String, required: true }, sku: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true }, taxAmount: { type: Number, required: true },
  commissionAmount: { type: Number, required: true }, lineTotal: { type: Number, required: true }
}, { _id: false });
const subOrderSchema = new Schema({
  vendorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"], default: "pending", index: true },
  items: { type: [lineSchema], required: true },
  subtotal: { type: Number, required: true }, taxTotal: { type: Number, required: true },
  commissionTotal: { type: Number, required: true }, vendorNet: { type: Number, required: true },
  stockFinalizedAt: Date, stockRestoredAt: Date
}, { timestamps: true });
const orderSchema = new Schema({
  customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  idempotencyKey: { type: String, required: true },
  requestHash: { type: String, required: true },
  paymentStatus: { type: String, enum: ["unpaid", "paid", "refunded", "expired"], default: "unpaid" },
  expiresAt: { type: Date, required: true, index: true },
  total: { type: Number, required: true },
  subOrders: { type: [subOrderSchema], required: true }
}, { timestamps: true });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ "subOrders.vendorId": 1, createdAt: -1 });
orderSchema.index({ expiresAt: 1, paymentStatus: 1 });
export const Order = model("Order", orderSchema);

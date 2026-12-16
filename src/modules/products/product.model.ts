import { Schema, model } from "mongoose";
const productSchema = new Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, index: true },
  description: { type: String, default: "" },
  basePrice: { type: Number, required: true, min: 0 },
  discountedPrice: { type: Number, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  reservedStock: { type: Number, min: 0, default: 0 },
  sku: { type: String, required: true, unique: true, uppercase: true },
  categoryId: { type: Schema.Types.ObjectId, ref: "Category", index: true },
  vendorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tags: [{ type: String, lowercase: true }],
  status: { type: String, enum: ["draft", "active", "archived"], default: "draft", index: true },
  deletedAt: Date
}, { timestamps: true, optimisticConcurrency: true });
productSchema.index({ status: 1, categoryId: 1, basePrice: 1, _id: 1 });
productSchema.index({ vendorId: 1, status: 1, createdAt: -1 });
productSchema.index({ title: "text", description: "text", tags: "text" });
export const Product = model("Product", productSchema);

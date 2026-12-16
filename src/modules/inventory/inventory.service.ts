import mongoose from "mongoose";
import { Product } from "../products/product.model";
import { AuditLog } from "../audit/audit.model";
import { ApiError } from "../../errors/ApiError";
import { redis } from "../../config/redis";
import { CACHE_KEYS } from "../../constants/cache.constants";
export async function adjustStock(actorId: string, role: string, productId: string, delta: number) {
  if (!Number.isInteger(delta) || delta === 0) throw new ApiError(400, "INVALID_STOCK_DELTA", "Stock adjustment must be a non-zero integer");
  const session = await mongoose.startSession();
  let result: any;
  try {
    await session.withTransaction(async () => {
      const filter: any = { _id: productId, deletedAt: null };
      if (role === "vendor") filter.vendorId = actorId;
      const product = await Product.findOne(filter).session(session);
      if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found");
      if (product.stock + delta < product.reservedStock) throw new ApiError(409, "STOCK_BELOW_RESERVED", "Stock cannot be lower than reserved stock");
      const before = { stock: product.stock, reservedStock: product.reservedStock };
      product.stock += delta;
      await product.save({ session });
      result = product.toObject();
      await AuditLog.create([{ actorId, action: "STOCK_ADJUSTED", entityType: "Product", entityId: productId, beforeState: before, afterState: { stock: product.stock, reservedStock: product.reservedStock } }], { session });
    });
  } finally { await session.endSession(); }
  const keys = await redis.keys(CACHE_KEYS.productLists);
  const detailKeys = [CACHE_KEYS.product(productId)];
  if (result?.slug) detailKeys.push(CACHE_KEYS.slug(result.slug));
  const allKeys = [...keys, ...detailKeys];
  if (allKeys.length) await redis.del(...allKeys);
  return result;
}

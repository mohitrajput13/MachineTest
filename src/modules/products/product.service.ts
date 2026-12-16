import slugify from "slugify";
import crypto from "crypto";
import { Product } from "./product.model";
import { ApiError } from "../../errors/ApiError";
import { redis } from "../../config/redis";
import { CACHE_KEYS } from "../../constants/cache.constants";
import { env } from "../../config/env";

async function invalidateProductCache(id?: string, slug?: string) {
  const keys = await redis.keys(CACHE_KEYS.productLists);
  const all = [...keys];
  if (id) all.push(CACHE_KEYS.product(id));
  if (slug) all.push(CACHE_KEYS.slug(slug));
  if (all.length) await redis.del(...all);
}
export async function create(input: any, vendorId: string) {
  const base = slugify(input.title, { lower: true, strict: true });
  const slug = `${base}-${crypto.randomBytes(4).toString("hex")}`;
  return Product.create({ ...input, slug, vendorId });
}
export async function update(id: string, vendorId: string, patch: any) {
  const product = await Product.findOne({ _id: id, vendorId, deletedAt: null });
  if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found");
  const oldSlug = product.slug;
  if (patch.sku) patch.sku = patch.sku.toUpperCase();
  Object.assign(product, patch);
  await product.save();
  await invalidateProductCache(product.id, oldSlug);
  return product;
}
export async function softDelete(id: string, vendorId: string) {
  const product = await Product.findOne({ _id: id, vendorId, deletedAt: null });
  if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found");
  if (product.reservedStock > 0) throw new ApiError(409, "PRODUCT_HAS_RESERVATIONS", "Cannot archive a product with reserved stock");
  product.deletedAt = new Date(); product.status = "archived";
  await product.save();
  await invalidateProductCache(product.id, product.slug);
}
export async function list(query: any) {
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const filter: any = { status: "active", deletedAt: null };
  if (query.category) filter.categoryId = query.category;
  if (query.vendor) filter.vendorId = query.vendor;
  if (query.minPrice || query.maxPrice) filter.basePrice = {
    ...(query.minPrice ? { $gte: Number(query.minPrice) } : {}),
    ...(query.maxPrice ? { $lte: Number(query.maxPrice) } : {})
  };
  if (query.tag) filter.tags = String(query.tag);
  if (query.q) filter.$text = { $search: String(query.q) };
  if (query.cursor) filter._id = { $lt: query.cursor };
  const sort = query.sort === "price_asc" ? { basePrice: 1, _id: -1 }
    : query.sort === "price_desc" ? { basePrice: -1, _id: -1 } : { _id: -1 };
  const cacheKey = CACHE_KEYS.listing(crypto.createHash("sha256").update(JSON.stringify({ filter, sort, limit })).digest("hex"));
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);
  const docs = await Product.find(filter).sort(sort as any).limit(limit + 1).lean();
  const hasMore = docs.length > limit;
  if (hasMore) docs.pop();
  const result = { items: docs, nextCursor: hasMore && docs.length ? String(docs[docs.length - 1]._id) : null };
  await redis.set(cacheKey, JSON.stringify(result), "EX", env.PRODUCT_CACHE_TTL_SECONDS);
  return result;
}
export async function getBySlug(slug: string) {
  const key = CACHE_KEYS.slug(slug);
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  const product = await Product.findOne({ slug, status: "active", deletedAt: null }).lean();
  if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found");
  await redis.set(key, JSON.stringify(product), "EX", env.PRODUCT_CACHE_TTL_SECONDS);
  return product;
}

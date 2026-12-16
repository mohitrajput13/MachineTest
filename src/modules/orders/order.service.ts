import crypto from "crypto";
import mongoose from "mongoose";
import { Product } from "../products/product.model";
import { Order } from "./order.model";
import { AuditLog } from "../audit/audit.model";
import { ApiError } from "../../errors/ApiError";
import { env } from "../../config/env";
import { orderQueue } from "../../config/queue";
import { JOBS } from "../../constants/queue.constants";
import { ALLOWED_TRANSITIONS } from "../../constants/order.constants";
import { IdempotencyRecord } from "../idempotency/idempotency.model";
import { SettlementLedger } from "../settlements/ledger.model";
import { toMoney } from "../../constants/money.constants";

type CheckoutItem = { productId: string; quantity: number };
const canonicalItems = (items: CheckoutItem[]) => [...items].map(i => ({ productId: String(i.productId), quantity: Number(i.quantity) })).sort((a,b) => a.productId.localeCompare(b.productId));
const hashPayload = (items: CheckoutItem[]) => crypto.createHash("sha256").update(JSON.stringify(canonicalItems(items))).digest("hex");
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function waitForIdempotentResult(customerId: string, key: string, requestHash: string) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const record = await IdempotencyRecord.findOne({ customerId, key });
    if (!record) return null;
    if (record.requestHash !== requestHash) throw new ApiError(409, "IDEMPOTENCY_PAYLOAD_MISMATCH", "Idempotency key was used with a different payload");
    if (record.status === "completed") return record.response;
    await sleep(100);
  }
  throw new ApiError(409, "IDEMPOTENCY_IN_PROGRESS", "A request with this idempotency key is still processing");
}

export async function checkout(customerId: string, key: string, items: CheckoutItem[]) {
  if (!key || key.length > 200) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key header is required");
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) throw new ApiError(400, "EMPTY_OR_LARGE_CART", "Cart must contain between 1 and 100 items");
  const merged = new Map<string, number>();
  for (const item of items) {
    if (!mongoose.isValidObjectId(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new ApiError(400, "INVALID_CART_ITEM", "Each item needs a valid productId and positive integer quantity");
    }
    merged.set(item.productId, (merged.get(item.productId) || 0) + item.quantity);
  }
  const normalized = [...merged.entries()].map(([productId, quantity]) => ({ productId, quantity }));
  const requestHash = hashPayload(normalized);
  let claim;
  try {
    claim = await IdempotencyRecord.create({
      customerId, key, requestHash, status: "processing",
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    const response = await waitForIdempotentResult(customerId, key, requestHash);
    if (response) return response;
    throw new ApiError(409, "IDEMPOTENCY_IN_PROGRESS", "Request is already being processed");
  }

  const session = await mongoose.startSession();
  let created: any;
  try {
    await session.withTransaction(async () => {
      const groups = new Map<string, any>();
      let total = 0;
      for (const item of normalized) {
        const product = await Product.findOneAndUpdate(
          { _id: item.productId, status: "active", deletedAt: null,
            $expr: { $gte: [{ $subtract: ["$stock", "$reservedStock"] }, item.quantity] } },
          { $inc: { reservedStock: item.quantity } },
          { new: true, session }
        );
        if (!product) throw new ApiError(409, "OUT_OF_STOCK", `Product ${item.productId} is unavailable or has insufficient stock`);
        const unitPrice = product.discountedPrice ?? product.basePrice;
        const gross = toMoney(unitPrice * item.quantity);
        const tax = toMoney(gross * env.DEFAULT_TAX_BPS / 10000);
        const commission = toMoney(gross * env.PLATFORM_COMMISSION_BPS / 10000);
        const vendorId = String(product.vendorId);
        const group = groups.get(vendorId) || {
          vendorId: product.vendorId, items: [], subtotal: 0, taxTotal: 0, commissionTotal: 0, vendorNet: 0
        };
        group.items.push({
          productId: product._id, title: product.title, sku: product.sku, quantity: item.quantity,
          unitPrice, taxAmount: tax, commissionAmount: commission, lineTotal: toMoney(gross + tax)
        });
        group.subtotal = toMoney(group.subtotal + gross);
        group.taxTotal = toMoney(group.taxTotal + tax);
        group.commissionTotal = toMoney(group.commissionTotal + commission);
        group.vendorNet = toMoney(group.vendorNet + gross + tax - commission);
        groups.set(vendorId, group);
        total = toMoney(total + gross + tax);
      }
      const [order] = await Order.create([{
        customerId, idempotencyKey: key, requestHash,
        expiresAt: new Date(Date.now() + env.ORDER_PAYMENT_EXPIRY_MINUTES * 60000),
        total, subOrders: [...groups.values()]
      }], { session });
      created = order.toObject();
      await AuditLog.create([{
        actorId: customerId, action: "ORDER_CREATED", entityType: "Order",
        entityId: String(order._id), afterState: { total, subOrderCount: order.subOrders.length }
      }], { session });
    });
    await IdempotencyRecord.updateOne({ _id: claim._id, status: "processing" }, { $set: { status: "completed", response: created } });
  } catch (error) {
    await IdempotencyRecord.deleteOne({ _id: claim._id, status: "processing" });
    throw error;
  } finally {
    await session.endSession();
  }

  await orderQueue.add(JOBS.ORDER_CREATED, { orderId: String(created._id) }, {
    attempts: 5, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: 1000
  });
  await orderQueue.add(JOBS.ORDER_EXPIRED, { orderId: String(created._id) }, {
    delay: env.ORDER_PAYMENT_EXPIRY_MINUTES * 60000, attempts: 5,
    backoff: { type: "exponential", delay: 2000 }
  });
  return created;
}


export async function changeSubOrderStatus(actorId: string, role: string, subOrderId: string, nextStatus: string) {
  const session = await mongoose.startSession();
  let updated: any;
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({ "subOrders._id": subOrderId }).session(session);
      if (!order) throw new ApiError(404, "SUBORDER_NOT_FOUND", "Sub-order not found");
      const sub = order.subOrders.id(subOrderId);
      if (!sub) throw new ApiError(404, "SUBORDER_NOT_FOUND", "Sub-order not found");
      if (role === "vendor" && String(sub.vendorId) !== actorId) {
        throw new ApiError(403, "NOT_ORDER_OWNER", "You cannot update another vendor's sub-order");
      }
      const allowed = ALLOWED_TRANSITIONS[sub.status] || [];
      if (!allowed.includes(nextStatus)) {
        throw new ApiError(409, "INVALID_ORDER_TRANSITION", `Cannot transition ${sub.status} to ${nextStatus}`);
      }
      const before = { status: sub.status };
      if (nextStatus === "cancelled") {
        if (order.paymentStatus !== "unpaid") {
          throw new ApiError(409, "PAID_ORDER_CANNOT_BE_CANCELLED", "Paid orders must use the refund workflow");
        }
        if (!sub.stockRestoredAt) {
          for (const item of sub.items) {
            const result = await Product.updateOne(
              { _id: item.productId, reservedStock: { $gte: item.quantity } },
              { $inc: { reservedStock: -item.quantity } },
              { session }
            );
            if (result.modifiedCount !== 1) {
              throw new ApiError(409, "RESERVATION_RELEASE_FAILED", "Could not release reserved stock");
            }
          }
          sub.stockRestoredAt = new Date();
        }
      }
      sub.status = nextStatus;
      await order.save({ session });
      await AuditLog.create([{
        actorId, action: "SUBORDER_STATUS_CHANGED", entityType: "SubOrder",
        entityId: subOrderId, beforeState: before, afterState: { status: nextStatus }
      }], { session });
      updated = sub.toObject();
    });
  } finally {
    await session.endSession();
  }
  return updated;
}

export async function confirmPayment(orderId: string, providerPaymentId: string) {
  if (!providerPaymentId) throw new ApiError(400, "PAYMENT_REFERENCE_REQUIRED", "Payment reference is required");
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      if (order.paymentStatus === "paid") return; // idempotent webhook replay
      if (order.paymentStatus !== "unpaid" || order.expiresAt <= new Date()) {
        throw new ApiError(409, "ORDER_NOT_PAYABLE", "Order is no longer payable");
      }
      for (const sub of order.subOrders) {
        if (sub.stockFinalizedAt) continue;
        for (const item of sub.items) {
          const result = await Product.updateOne(
            { _id: item.productId, stock: { $gte: item.quantity }, reservedStock: { $gte: item.quantity } },
            { $inc: { stock: -item.quantity, reservedStock: -item.quantity } },
            { session }
          );
          if (result.modifiedCount !== 1) throw new ApiError(409, "INVENTORY_FINALIZATION_FAILED", "Could not finalize reserved inventory");
        }
        sub.stockFinalizedAt = new Date();
      }
      order.paymentStatus = "paid";
      await order.save({ session });
      for (const sub of order.subOrders) {
        await SettlementLedger.updateOne(
          { subOrderId: String(sub._id) },
          { $setOnInsert: {
            orderId: order._id, subOrderId: String(sub._id), vendorId: sub.vendorId,
            grossAmount: sub.subtotal, taxAmount: sub.taxTotal,
            commissionAmount: sub.commissionTotal, payableAmount: sub.vendorNet, status: "pending"
          } },
          { upsert: true, session }
        );
      }
      await AuditLog.create([{
        actorId: order.customerId, action: "PAYMENT_CONFIRMED", entityType: "Order",
        entityId: orderId, afterState: { paymentStatus: "paid", providerPaymentId }
      }], { session });
    });
  } finally { await session.endSession(); }
}

export async function expireOrder(orderId: string) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: orderId, paymentStatus: "unpaid", expiresAt: { $lte: new Date() }
      }).session(session);
      if (!order) return;
      for (const sub of order.subOrders) {
        if (sub.stockRestoredAt) continue;
        for (const item of sub.items) {
          const result = await Product.updateOne(
            { _id: item.productId, reservedStock: { $gte: item.quantity } },
            { $inc: { reservedStock: -item.quantity } },
            { session }
          );
          if (result.modifiedCount !== 1) throw new ApiError(409, "RESERVATION_RELEASE_FAILED", "Could not release reserved stock");
        }
        sub.status = "cancelled";
        sub.stockRestoredAt = new Date();
      }
      order.paymentStatus = "expired";
      await order.save({ session });
      await AuditLog.create([{
        actorId: order.customerId, action: "ORDER_EXPIRED_STOCK_RELEASED",
        entityType: "Order", entityId: orderId, afterState: { paymentStatus: "expired" }
      }], { session });
    });
  } finally { await session.endSession(); }
}

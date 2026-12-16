import { Request, Response } from "express";
import * as service from "./order.service";
import { Order } from "./order.model";
import { env } from "../../config/env";
import { ApiError } from "../../errors/ApiError";
export async function checkout(req: Request, res: Response) {
  const data = await service.checkout(req.user!.id, String(req.header("Idempotency-Key") || ""), req.body.items);
  res.status(201).json({ success: true, data });
}
export async function myOrders(req: Request, res: Response) {
  const data = await Order.find({ customerId: req.user!.id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data });
}
export async function vendorOrders(req: Request, res: Response) {
  const data = await Order.find({ "subOrders.vendorId": req.user!.id }, { customerId: 1, createdAt: 1, subOrders: 1 }).sort({ createdAt: -1 }).lean();
  const owned = data.map(order => ({ ...order, subOrders: order.subOrders.filter((sub: any) => String(sub.vendorId) === req.user!.id) }));
  res.json({ success: true, data: owned });
}
export async function updateStatus(req: Request, res: Response) {
  const data = await service.changeSubOrderStatus(req.user!.id, req.user!.role, req.params.subOrderId, req.body.status);
  res.json({ success: true, data });
}
export async function simulatePaymentWebhook(req: Request, res: Response) {
  if (env.NODE_ENV === "production") throw new ApiError(404, "NOT_FOUND", "Route not found");
  await service.confirmPayment(req.body.orderId, req.body.providerPaymentId);
  res.json({ success: true, message: "Payment confirmed" });
}

import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import productRoutes from "../modules/products/product.routes";
import orderRoutes from "../modules/orders/order.routes";
import auditRoutes from "../modules/audit/audit.routes";
import userRoutes from "../modules/users/user.routes";
import inventoryRoutes from "../modules/inventory/inventory.routes";
import mongoose from "mongoose";
import { redis } from "../config/redis";
import { orderQueue } from "../config/queue";
const router = Router();
router.use("/auth", authRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/admin/users", userRoutes);
router.use("/admin/audit-logs", auditRoutes);
router.get("/health", async (_req, res) => {
  const checks: Record<string, string> = {};
  try { await mongoose.connection.db!.admin().ping(); checks.database = "ok"; } catch { checks.database = "error"; }
  try { await redis.ping(); checks.redis = "ok"; } catch { checks.redis = "error"; }
  try { await orderQueue.getJobCounts(); checks.queue = "ok"; } catch { checks.queue = "error"; }
  const healthy = Object.values(checks).every(value => value === "ok");
  res.status(healthy ? 200 : 503).json({ success: healthy, checks });
});
export default router;

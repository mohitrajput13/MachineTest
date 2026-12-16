import { Router } from "express";
import { AuditLog } from "./audit.model";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { asyncHandler } from "../../utils/asyncHandler";
const r = Router();
r.get("/", authenticate, authorize("admin"), asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const filter: any = {};
  if (req.query.actorId) filter.actorId = req.query.actorId;
  if (req.query.action) filter.action = req.query.action;
  res.json({ success: true, data: await AuditLog.find(filter).sort({ timestamp: -1 }).limit(limit).lean() });
}));
export default r;

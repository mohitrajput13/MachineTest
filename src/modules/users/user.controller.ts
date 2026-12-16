import { Request, Response } from "express";
import { User } from "./user.model";
import { AuditLog } from "../audit/audit.model";
import { ApiError } from "../../errors/ApiError";
export async function updateRole(req: Request, res: Response) {
  const user = await User.findById(req.params.userId);
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  const before = { role: user.role };
  user.role = req.body.role;
  await user.save();
  await AuditLog.create({ actorId: req.user!.id, action: "USER_ROLE_UPDATED", entityType: "User", entityId: user.id, beforeState: before, afterState: { role: user.role } });
  res.json({ success: true, data: { id: user.id, role: user.role } });
}

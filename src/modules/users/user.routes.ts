import { Router } from "express";
import { updateRole } from "./user.controller";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middleware/validate.middleware";
import { z } from "zod";
const r = Router();
r.patch("/:userId/role", authenticate, authorize("admin"), validate(z.object({ body: z.object({ role: z.enum(["customer", "vendor", "admin"]) }) })), asyncHandler(updateRole));
export default r;

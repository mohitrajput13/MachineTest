import { Router } from "express";
import { z } from "zod";
import { updateStock } from "./inventory.controller";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { asyncHandler } from "../../utils/asyncHandler";
const r = Router();
r.patch("/:productId/stock", authenticate, authorize("vendor", "admin"), validate(z.object({ body: z.object({ delta: z.number().int().refine(v => v !== 0) }) })), asyncHandler(updateStock));
export default r;

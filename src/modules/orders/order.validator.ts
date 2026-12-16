import { z } from "zod";
export const checkoutSchema = z.object({ body: z.object({
  items: z.array(z.object({ productId: z.string().regex(/^[0-9a-fA-F]{24}$/), quantity: z.number().int().positive() })).min(1).max(100)
}) });
export const statusSchema = z.object({ body: z.object({
  status: z.enum(["confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"])
}) });

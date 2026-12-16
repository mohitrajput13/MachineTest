import { z } from "zod";
export const createProductSchema = z.object({ body: z.object({
  title: z.string().min(2).max(180), description: z.string().max(5000).optional(),
  basePrice: z.number().positive(), discountedPrice: z.number().nonnegative().optional(),
  stock: z.number().int().nonnegative(), sku: z.string().min(2).max(80),
  categoryId: z.string().optional(), tags: z.array(z.string()).default([]),
  status: z.enum(["draft", "active", "archived"]).default("draft")
}) });

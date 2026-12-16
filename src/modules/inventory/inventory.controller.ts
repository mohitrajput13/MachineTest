import { Request, Response } from "express";
import { adjustStock } from "./inventory.service";
export async function updateStock(req: Request, res: Response) {
  const product = await adjustStock(req.user!.id, req.user!.role, req.params.productId, req.body.delta);
  res.json({ success: true, data: product });
}

import { Request, Response } from "express";
import * as service from "./product.service";
export async function create(req: Request, res: Response) { res.status(201).json({ success: true, data: await service.create(req.body, req.user!.id) }); }
export async function update(req: Request, res: Response) { res.json({ success: true, data: await service.update(req.params.id, req.user!.id, req.body) }); }
export async function list(req: Request, res: Response) { res.json({ success: true, data: await service.list(req.query) }); }
export async function detail(req: Request, res: Response) { res.json({ success: true, data: await service.getBySlug(req.params.slug) }); }
export async function remove(req: Request, res: Response) { await service.softDelete(req.params.id, req.user!.id); res.json({ success: true, message: "Product archived" }); }

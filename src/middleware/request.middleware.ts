import { randomUUID } from "crypto";
import { Request, Response, NextFunction } from "express";
export function requestId(req: Request, res: Response, next: NextFunction) {
  const id = req.header("X-Request-Id") || randomUUID();
  req.requestId = id; res.setHeader("X-Request-Id", id); next();
}

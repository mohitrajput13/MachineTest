import { Request, Response, NextFunction } from "express";
import { ApiError } from "../errors/ApiError";
import { logger } from "../config/logger";
export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new ApiError(404, "NOT_FOUND", "Route not found"));
}
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const error = err instanceof ApiError ? err : new ApiError(500, "INTERNAL_ERROR", "Internal server error");
  logger.error({ err, requestId: req.requestId }, "request failed");
  res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message, details: error.details }, requestId: req.requestId });
}

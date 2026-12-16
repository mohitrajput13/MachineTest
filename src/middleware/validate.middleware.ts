import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";
import { ApiError } from "../errors/ApiError";
export const validate = (schema: ZodSchema) => (req: Request, _res: Response, next: NextFunction) => {
  const result = schema.safeParse({ body: req.body, query: req.query, params: req.params });
  if (!result.success) return next(new ApiError(400, "VALIDATION_ERROR", "Request validation failed", result.error.flatten()));
  req.body = result.data.body ?? req.body; next();
};

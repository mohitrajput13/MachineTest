import { Request, Response, NextFunction } from "express";
import { ApiError } from "../errors/ApiError";
import { verifyAccessToken } from "../utils/tokens";
import { redis } from "../config/redis";
import { AUTH } from "../constants/auth.constants";

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new ApiError(401, "UNAUTHENTICATED", "Access token required");
    const payload = verifyAccessToken(header.slice(7));
    const [sessionRevoked, familyRevoked] = await Promise.all([
      redis.get(`${AUTH.SESSION_REVOKED_PREFIX}${payload.sessionId}`),
      redis.get(`${AUTH.FAMILY_REVOKED_PREFIX}${payload.familyId}`)
    ]);
    if (sessionRevoked || familyRevoked) throw new ApiError(401, "SESSION_REVOKED", "Session has been revoked");
    req.user = { id: payload.sub, role: payload.role as any, sessionId: payload.sessionId, familyId: payload.familyId };
    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError(401, "INVALID_TOKEN", "Invalid or expired access token"));
  }
}
export const authorize = (...roles: string[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new ApiError(401, "UNAUTHENTICATED", "Authentication required"));
  if (!roles.includes(req.user.role)) return next(new ApiError(403, "FORBIDDEN", "Insufficient permissions"));
  next();
};

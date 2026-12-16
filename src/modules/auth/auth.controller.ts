import { Request, Response } from "express";
import * as service from "./auth.service";
import { env } from "../../config/env";
import { ApiError } from "../../errors/ApiError";
const cookieOptions = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SAME_SITE as "strict" | "lax" | "none", path: "/api/auth" };
export async function register(req: Request, res: Response) { res.status(201).json({ success: true, data: await service.register(req.body) }); }
export async function login(req: Request, res: Response) {
  const result = await service.login(req.body.email, req.body.password);
  res.cookie("refreshToken", result.refreshToken, { ...cookieOptions, maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400000 });
  res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
}
export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.refreshToken || req.body.refreshToken;
  if (!token) throw new ApiError(401, "REFRESH_TOKEN_REQUIRED", "Refresh token required");
  const result = await service.refresh(token);
  res.cookie("refreshToken", result.refreshToken, { ...cookieOptions, maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400000 });
  res.json({ success: true, data: { accessToken: result.accessToken } });
}
export async function logout(req: Request, res: Response) {
  await service.logout(req.user!.sessionId, req.user!.familyId, req.body.all === true, req.user!.id);
  res.clearCookie("refreshToken", cookieOptions);
  res.json({ success: true });
}

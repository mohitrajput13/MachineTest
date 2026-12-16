import jwt, { SignOptions } from "jsonwebtoken";
import crypto from "crypto";
import { env } from "../config/env";
export interface AccessPayload { sub: string; role: string; sessionId: string; familyId: string }
export interface RefreshPayload extends AccessPayload { tokenId: string }
export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL as SignOptions["expiresIn"] });
}
export function signRefreshToken(payload: RefreshPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` });
}
export function verifyAccessToken(token: string): AccessPayload { return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload; }
export function verifyRefreshToken(token: string): RefreshPayload { return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshPayload; }
export const tokenHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
export const randomId = () => crypto.randomUUID();

import { User } from "../users/user.model";
import { Session } from "./session.model";
import { ApiError } from "../../errors/ApiError";
import { hashPassword, verifyPassword } from "../../utils/hash";
import { randomId, signAccessToken, signRefreshToken, tokenHash, verifyRefreshToken } from "../../utils/tokens";
import { redis } from "../../config/redis";
import { env } from "../../config/env";
import { AUTH } from "../../constants/auth.constants";

export async function register(input: { name: string; email: string; password: string; role: "customer" | "vendor" }) {
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) throw new ApiError(409, "EMAIL_EXISTS", "Email is already registered");
  try {
    const user = await User.create({ ...input, email, passwordHash: await hashPassword(input.password) });
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  } catch (error: any) {
    if (error?.code === 11000) throw new ApiError(409, "EMAIL_EXISTS", "Email is already registered");
    throw error;
  }
}
export async function login(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  if (!user || !user.isActive || !(await verifyPassword(user.passwordHash, password))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }
  const sessionId = randomId(), familyId = randomId();
  const refreshToken = signRefreshToken({ sub: user.id, role: user.role, sessionId, familyId, tokenId: randomId() });
  await Session.create({
    userId: user._id, familyId, sessionId, tokenHash: tokenHash(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000)
  });
  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role, sessionId, familyId }),
    refreshToken, user: { id: user.id, name: user.name, role: user.role }
  };
}
export async function refresh(token: string) {
  let payload;
  try { payload = verifyRefreshToken(token); }
  catch { throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired"); }

  const session = await Session.findOne({ tokenHash: tokenHash(token), familyId: payload.familyId });
  if (!session || session.revokedAt) {
    await Session.updateMany({ familyId: payload.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    await redis.set(`${AUTH.FAMILY_REVOKED_PREFIX}${payload.familyId}`, "1", "EX", AUTH.TOKEN_TTL_SECONDS);
    throw new ApiError(401, "REFRESH_REUSE_DETECTED", "Refresh token reuse detected; session family revoked");
  }
  const consumed = await Session.findOneAndUpdate(
    { _id: session._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (!consumed) {
    await Session.updateMany({ familyId: payload.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    await redis.set(`${AUTH.FAMILY_REVOKED_PREFIX}${payload.familyId}`, "1", "EX", AUTH.TOKEN_TTL_SECONDS);
    throw new ApiError(401, "REFRESH_REUSE_DETECTED", "Refresh token was already consumed");
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw new ApiError(401, "USER_INACTIVE", "User is unavailable");
  const sessionId = randomId();
  const refreshToken = signRefreshToken({ sub: user.id, role: user.role, sessionId, familyId: payload.familyId, tokenId: randomId() });
  await Session.create({
    userId: user._id, familyId: payload.familyId, sessionId, tokenHash: tokenHash(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000)
  });
  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role, sessionId, familyId: payload.familyId }),
    refreshToken
  };
}
export async function logout(sessionId: string, familyId: string, all: boolean, userId: string) {
  if (all) {
    const sessions = await Session.find({ userId, revokedAt: null }).select("familyId sessionId");
    await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    const multi = redis.multi();
    for (const s of sessions) {
      multi.set(`${AUTH.SESSION_REVOKED_PREFIX}${s.sessionId}`, "1", "EX", AUTH.TOKEN_TTL_SECONDS);
      multi.set(`${AUTH.FAMILY_REVOKED_PREFIX}${s.familyId}`, "1", "EX", AUTH.TOKEN_TTL_SECONDS);
    }
    await multi.exec();
  } else {
    await Session.updateMany({ sessionId, userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    await redis.set(`${AUTH.SESSION_REVOKED_PREFIX}${sessionId}`, "1", "EX", AUTH.TOKEN_TTL_SECONDS);
  }
}

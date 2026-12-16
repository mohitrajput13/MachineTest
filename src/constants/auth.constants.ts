export const AUTH = {
  ACCESS_COOKIE: "accessToken",
  REFRESH_COOKIE: "refreshToken",
  REFRESH_PATH: "/api/auth",
  SESSION_REVOKED_PREFIX: "revoked-session:",
  FAMILY_REVOKED_PREFIX: "revoked-family:",
  TOKEN_TTL_SECONDS: 7 * 24 * 60 * 60
} as const;

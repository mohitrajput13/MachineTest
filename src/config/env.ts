import dotenv from "dotenv";
import { z } from "zod";
dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default("/api"),
  MONGODB_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SECURE: z.string().default("false").transform(v => v === "true"),
  COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("lax"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  PLATFORM_COMMISSION_BPS: z.coerce.number().min(0).max(10000).default(1000),
  DEFAULT_TAX_BPS: z.coerce.number().min(0).max(10000).default(0),
  ORDER_PAYMENT_EXPIRY_MINUTES: z.coerce.number().int().positive().default(15),
  PRODUCT_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  LOG_LEVEL: z.string().default("info")
});
export const env = schema.parse(process.env);
export const corsOrigins = env.CORS_ORIGINS.split(",").map(v => v.trim()).filter(Boolean);

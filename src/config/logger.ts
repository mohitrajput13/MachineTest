import pino from "pino";
import { env } from "./env";
export const logger = pino({ level: env.LOG_LEVEL, base: { service: "marketplace-api" }, redact: ["req.headers.authorization", "password", "refreshToken"] });

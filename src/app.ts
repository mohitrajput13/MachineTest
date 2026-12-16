import express from "express";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { corsMiddleware } from "./config/cors";
import { requestId } from "./middleware/request.middleware";
import { errorHandler, notFound } from "./middleware/error.middleware";
import { apiRateLimiter } from "./config/rateLimiter";
import routes from "./routes";
const app = express();
app.disable("x-powered-by");
app.use(requestId);
app.use(helmet());
app.use(corsMiddleware);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use((req, _res, next) => {
  const sanitize = (value: any): any => {
    if (Array.isArray(value)) return value.map(sanitize);
    if (value && typeof value === "object") {
      const clean: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(value)) {
        if (key.startsWith("$") || key.includes(".")) continue;
        clean[key] = sanitize(child);
      }
      return clean;
    }
    return value;
  };
  if (req.body && typeof req.body === "object") req.body = sanitize(req.body);
  next();
});
app.use(env.API_PREFIX, apiRateLimiter, routes);
app.use(notFound);
app.use(errorHandler);
export default app;

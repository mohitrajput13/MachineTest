import http from "http";
import app from "./app";
import { env } from "./config/env";
import { connectDatabase, disconnectDatabase } from "./config/database";
import { redis } from "./config/redis";
import { orderQueue } from "./config/queue";
import { logger } from "./config/logger";
async function bootstrap() {
  await connectDatabase();
  const server = http.createServer(app);
  server.listen(env.PORT, () => logger.info({ port: env.PORT }, "API listening"));
  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Graceful shutdown started");
    server.close(async () => {
      await orderQueue.close(); await disconnectDatabase(); await redis.quit();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
bootstrap().catch(err => { logger.fatal({ err }, "Bootstrap failed"); process.exit(1); });

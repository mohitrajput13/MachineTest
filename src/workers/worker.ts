import { Worker, Queue } from "bullmq";
import { redis } from "../config/redis";
import { QUEUES, JOBS } from "../constants/queue.constants";
import { expireOrder } from "../modules/orders/order.service";
import { logger } from "../config/logger";
const deadLetterQueue = new Queue(QUEUES.DEAD_LETTER, { connection: redis });
const worker = new Worker(QUEUES.ORDER_EVENTS, async job => {
  if (job.name === JOBS.ORDER_EXPIRED) await expireOrder(job.data.orderId);
  if (job.name === JOBS.ORDER_CREATED) {
    logger.info({ orderId: job.data.orderId }, "Order-created notification event");
  }
}, { connection: redis, concurrency: 10 });
worker.on("failed", async (job, error) => {
  logger.error({ jobId: job?.id, attemptsMade: job?.attemptsMade, error }, "Background job failed");
  if (job && job.attemptsMade >= Number(job.opts.attempts || 1)) {
    await deadLetterQueue.add("dead-letter", {
      originalQueue: QUEUES.ORDER_EVENTS, originalJobId: job.id,
      name: job.name, data: job.data, error: error.message, failedAt: new Date().toISOString()
    });
  }
});
worker.on("error", error => logger.error({ error }, "Worker error"));
async function shutdown() {
  await worker.close();
  await deadLetterQueue.close();
  await redis.quit();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

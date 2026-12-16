import { Queue } from "bullmq";
import { redis } from "./redis";
import { QUEUES } from "../constants/queue.constants";
export const orderQueue = new Queue(QUEUES.ORDER_EVENTS, { connection: redis });

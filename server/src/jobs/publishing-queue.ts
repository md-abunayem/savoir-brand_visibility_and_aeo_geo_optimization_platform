import { Queue } from "bullmq";
import { z } from "zod";
import { queueConnection } from "./connection.js";
export const PUBLISHING_QUEUE = "publishing-queue";
export const publishingJob = z
  .object({ deliveryId: z.uuid(), userId: z.uuid(), tenantId: z.uuid() })
  .strict();
export function createPublishingQueue(redisUrl: string) {
  return new Queue(PUBLISHING_QUEUE, {
    connection: {
      ...queueConnection(redisUrl),
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    },
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: { count: 100 },
    },
  });
}
export { dispatchPublishing } from "./publishing-dispatch.js";

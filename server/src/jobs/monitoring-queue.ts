import { Queue } from "bullmq";
import { queueConnection } from "./connection.js";

export const MONITORING_REQUEST_QUEUE = "monitoring-requests";
export function createMonitoringControlQueue(redisUrl: string) {
  return new Queue("monitoring", {
    connection: {
      ...queueConnection(redisUrl),
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000, jitter: 0.5 },
      removeOnComplete: true,
      removeOnFail: { count: 100 },
    },
  });
}
export {
  requestJobSchema,
  dispatchMonitoringRequests,
  executeMonitoringRequest,
} from "./monitoring-dispatch.js";

import { Worker } from "bullmq";
import { queueConnection } from "../jobs/connection.js";
import type { Logger } from "pino";
import { runJobTrace } from "../observability/trace.js";

export function createFoundationWorker(redisUrl: string, prefix = "savoir", logger?: Logger) {
  return new Worker(
    "foundation",
    async (job) => {
      const process = async () => {
        if (job.name !== "ping") throw new Error("Unsupported foundation job");
        return { ok: true };
      };
      return logger ? runJobTrace("foundation", job.id, logger, process) : process();
    },
    { connection: queueConnection(redisUrl), prefix, concurrency: 1 },
  );
}

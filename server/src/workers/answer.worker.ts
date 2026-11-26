import { Worker, Queue } from "bullmq";
import type { Pool } from "pg";
import { queueConnection } from "../jobs/connection.js";
import type { Logger } from "pino";
import { runJobTrace } from "../observability/trace.js";
import {
  processAnswerForRun,
  type ParsedAnswerResult,
} from "../services/answer/answer-pipeline.service.js";

export function createAnswerQueue(redisUrl: string, prefix = "savoir") {
  return new Queue("answer-processing", {
    connection: { ...queueConnection(redisUrl), maxRetriesPerRequest: 1 },
    prefix,
  });
}

export function createAnswerWorker(
  pool: Pool,
  redisUrl: string,
  prefix = "savoir",
  logger?: Logger,
) {
  return new Worker(
    "answer-processing",
    async (job): Promise<ParsedAnswerResult | null> => {
      const process = async (): Promise<ParsedAnswerResult | null> => {
        if (job.name === "parse-answer") {
          const { runId } = job.data as { runId: string };
          if (!runId) throw new Error("Missing runId in parse-answer job");
          return await processAnswerForRun(pool, runId);
        }
        throw new Error(`Unsupported answer job: ${job.name}`);
      };
      return logger ? runJobTrace("answer-processing", job.id, logger, process) : process();
    },
    { connection: queueConnection(redisUrl), prefix, concurrency: 5 },
  );
}

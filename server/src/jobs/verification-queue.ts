import { Queue, Worker } from "bullmq";
import type { Logger } from "pino";
import { z } from "zod";
import { queueConnection } from "./connection.js";
import { runJobTrace } from "../observability/trace.js";
import type { VerificationProcessor } from "../services/verification/processor.js";

export async function startVerificationQueue(
  redisUrl: string,
  concurrency: number,
  processor: VerificationProcessor,
  logger: Logger,
  name = "agentic-verification",
) {
  const connection = queueConnection(redisUrl);
  const queue = new Queue(name, {
    connection,
    defaultJobOptions: { attempts: 1, removeOnComplete: true, removeOnFail: true },
  });
  queue.on("error", () => logger.error("Verification queue unavailable"));
  await queue.setGlobalConcurrency(concurrency);
  const stop = new AbortController();
  const worker = new Worker(
    name,
    (job) =>
      runJobTrace(name, job.id, logger, async () => {
        if (job.name !== "verify") throw new Error("unknown_job");
        await processor.process(z.uuid().parse(job.data.id), stop.signal);
      }),
    { connection, concurrency: concurrency, maxStalledCount: 1 },
  );
  worker.on("error", () => logger.error("Verification worker unavailable"));
  worker.on("failed", () => logger.warn("Verification job interrupted"));
  let pending: Promise<void> | undefined;
  function dispatch() {
    if (pending || stop.signal.aborted) return;
    pending = processor
      .pending()
      .then(async (rows) => {
        await queue.addBulk(
          rows.map(({ id }) => ({ name: "verify", data: { id }, opts: { jobId: id } })),
        );
        await processor.expireEvidence();
      })
      .catch(() => {
        logger.warn("Verification dispatch unavailable");
      })
      .finally(() => {
        pending = undefined;
      });
  }
  const timer = setInterval(dispatch, 3000);
  dispatch();
  return async function close() {
    if (stop.signal.aborted) return;
    clearInterval(timer);
    stop.abort();
    await pending;
    await worker.close();
    await queue.close();
  };
}

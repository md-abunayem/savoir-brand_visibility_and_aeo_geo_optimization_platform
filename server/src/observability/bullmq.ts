import { createHash } from "node:crypto";
import type { Queue, Worker } from "bullmq";
import type { Logger } from "pino";
import type { JobQueue } from "../jobs/job-queue.js";
import { recordQueueEnqueue, requestTrace } from "./trace.js";

function jobReference(jobId: unknown) {
  if (typeof jobId !== "string" || jobId.length === 0) return undefined;
  return createHash("sha256").update(jobId).digest("hex").slice(0, 16);
}

export function instrumentJobQueue<T extends JobQueue>(
  queue: T,
  queueName: string,
  logger: Logger,
): T {
  return new Proxy(queue, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== "add" || typeof value !== "function")
        return typeof value === "function" ? value.bind(target) : value;
      return async (...args: Parameters<JobQueue["add"]>) => {
        const started = performance.now();
        try {
          const result = await Reflect.apply(value, target, args);
          const durationMs = performance.now() - started;
          recordQueueEnqueue(durationMs, false);
          const trace = requestTrace();
          const returnedId =
            result && typeof result === "object" && "id" in result ? result.id : undefined;
          const jobId = returnedId ?? args[2]?.jobId;
          logger.info(
            {
              component: "queue",
              queue: queueName,
              operation: "enqueue",
              jobRef: jobReference(jobId),
              traceId: trace?.traceId,
              requestId: trace?.requestId,
              durationMs: Math.round(durationMs),
              failed: false,
            },
            "queue job enqueued",
          );
          return result;
        } catch (error) {
          const durationMs = performance.now() - started;
          recordQueueEnqueue(durationMs, true);
          const trace = requestTrace();
          logger.warn(
            {
              component: "queue",
              queue: queueName,
              operation: "enqueue",
              traceId: trace?.traceId,
              requestId: trace?.requestId,
              durationMs: Math.round(durationMs),
              failed: true,
            },
            "queue job enqueue failed",
          );
          throw error;
        }
      };
    },
  }) as T;
}

export function observeBullWorker(
  worker: Worker,
  queue: Queue,
  logger: Logger,
  sampleIntervalMs = 30_000,
) {
  const queueName = queue.name;
  const ready = () =>
    logger.info(
      { component: "redis", role: "queue", queue: queueName, event: "ready" },
      "queue redis connection ready",
    );
  const closed = () =>
    logger.warn(
      { component: "redis", role: "queue", queue: queueName, event: "closed" },
      "queue redis connection closed",
    );
  const active = (job: {
    id?: string;
    timestamp: number;
    processedOn?: number;
    opts: { delay?: number };
  }) => {
    const startedOn = job.processedOn ?? Date.now();
    logger.info(
      {
        component: "queue",
        queue: queueName,
        event: "active",
        jobRef: jobReference(job.id),
        queueWaitMs: Math.max(0, startedOn - job.timestamp - (job.opts.delay ?? 0)),
      },
      "queue job active",
    );
  };
  const completed = (job: { id?: string; processedOn?: number; finishedOn?: number }) => {
    logger.info(
      {
        component: "queue",
        queue: queueName,
        event: "completed",
        jobRef: jobReference(job.id),
        processingMs:
          job.finishedOn !== undefined && job.processedOn !== undefined
            ? Math.max(0, job.finishedOn - job.processedOn)
            : undefined,
      },
      "queue job completed",
    );
  };
  const failed = (job?: { id?: string; processedOn?: number }) => {
    logger.warn(
      {
        component: "queue",
        queue: queueName,
        event: "failed",
        jobRef: jobReference(job?.id),
        processingMs:
          job?.processedOn !== undefined ? Math.max(0, Date.now() - job.processedOn) : undefined,
      },
      "queue job failed",
    );
  };

  worker.on("active", active);
  worker.on("completed", completed);
  worker.on("failed", failed);
  worker.on("ready", ready);
  worker.on("ioredis:close", closed);
  const timer = setInterval(() => {
    const started = performance.now();
    void queue
      .getJobCounts("waiting", "active", "completed", "failed")
      .then((counts) =>
        logger.info(
          {
            component: "queue",
            queue: queueName,
            metrics: counts,
            redisDurationMs: Math.round(performance.now() - started),
          },
          "queue counts snapshot",
        ),
      )
      .catch(() =>
        logger.warn({ component: "queue", queue: queueName }, "queue metrics snapshot failed"),
      );
  }, sampleIntervalMs);
  timer.unref();

  return () => {
    clearInterval(timer);
    worker.off("active", active);
    worker.off("completed", completed);
    worker.off("failed", failed);
    worker.off("ready", ready);
    worker.off("ioredis:close", closed);
  };
}

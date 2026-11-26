import { Queue, Worker } from "bullmq";
import { z } from "zod";
import { queueConnection } from "./connection.js";
import type { TechnicalAuditService } from "../services/technical/technical-audit.service.js";
import type { Logger } from "pino";
import { runJobTrace } from "../observability/trace.js";
import type { JobQueue } from "./job-queue.js";

const auditJob = z.object({
  auditId: z.string().uuid(),
  tenantId: z.string().uuid(),
  projectId: z.string().uuid(),
  userId: z.string().uuid(),
});
export type TechnicalAuditJob = z.infer<typeof auditJob>;
const queueName = "technical-audit-crawls";

export function enqueueTechnicalAudit(queue: JobQueue, job: TechnicalAuditJob) {
  return queue.add("technical-audit", job, { jobId: `technical-audit-${job.auditId}` });
}

export function createTechnicalAuditQueue(redisUrl: string) {
  return new Queue(queueName, {
    connection: {
      ...queueConnection(redisUrl),
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: true,
      removeOnFail: { count: 100 },
    },
  });
}
export function createTechnicalAuditWorker(
  redisUrl: string,
  technical: TechnicalAuditService,
  logger?: Logger,
  runGraderReport?: (reportId: string) => Promise<void>,
) {
  return new Worker(
    queueName,
    async (job) => {
      const process = async () => {
        if (job.name === "grader-report") {
          if (!runGraderReport) throw new Error("Grader processor unavailable");
          const { reportId } = z.object({ reportId: z.string().uuid() }).parse(job.data);
          await runGraderReport(reportId);
          return;
        }
        if (job.name !== "technical-audit") throw new Error("Unsupported technical audit job");
        const data = auditJob.parse(job.data);
        await technical
          .forOwner({ tenantId: data.tenantId, userId: data.userId })
          .runQueuedAudit(data.auditId, data.tenantId, data.projectId);
      };
      return logger ? runJobTrace(queueName, job.id, logger, process) : process();
    },
    { connection: queueConnection(redisUrl), concurrency: 1 },
  );
}

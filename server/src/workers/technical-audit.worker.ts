import { configureShadow } from "../services/meter/observation.js";
import "dotenv/config";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { parseEnvironment } from "../config/env.js";
import { createLogger } from "../config/logger.js";
import { createDatabase } from "../db/index.js";
import { queueConnection } from "../jobs/connection.js";
import { TechnicalAuditService } from "../services/technical/technical-audit.service.js";
import {
  createTechnicalAuditQueue,
  createTechnicalAuditWorker,
  enqueueTechnicalAudit,
} from "../jobs/technical-audit-queue.js";
import { instrumentJobQueue, observeBullWorker } from "../observability/bullmq.js";
import { runJobTrace } from "../observability/trace.js";
import { instrumentRedis } from "../observability/redis.js";
import { DashboardCache, sharesRedisEndpoint } from "../services/dashboard-cache.js";
import { startWorkerHeartbeat } from "./heartbeat.js";
import { GraderService } from "../services/grader/grader.service.js";
import { createMultiEngineProvider } from "../services/monitoring/multi-engine.provider.js";
import { createGeminiProvider } from "../services/monitoring/gemini.adapter.js";
import { createOpenAIProvider } from "../services/monitoring/openai.adapter.js";

async function main() {
  const env = parseEnvironment(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const dashboardRedis =
    env.DASHBOARD_CACHE_REDIS_URL &&
    !sharesRedisEndpoint(env.DASHBOARD_CACHE_REDIS_URL, env.REDIS_URL)
      ? instrumentRedis(
          new Redis(env.DASHBOARD_CACHE_REDIS_URL, {
            lazyConnect: true,
            maxRetriesPerRequest: 1,
            connectTimeout: 3000,
            commandTimeout: 1000,
            enableOfflineQueue: false,
          }),
          logger,
          "dashboard-cache",
        )
      : undefined;
  if (
    env.DASHBOARD_CACHE_REDIS_URL &&
    sharesRedisEndpoint(env.DASHBOARD_CACHE_REDIS_URL, env.REDIS_URL)
  )
    logger.warn(
      { component: "dashboard_cache" },
      "dashboard cache disabled because its Redis URL must be isolated from BullMQ",
    );
  dashboardRedis?.on("error", () =>
    logger.warn({ component: "redis", role: "dashboard-cache" }, "dashboard cache Redis error"),
  );
  const dashboardCache = dashboardRedis ? new DashboardCache(dashboardRedis, logger) : undefined;
  const { pool } = createDatabase(env.DATABASE_APP_URL ?? env.DATABASE_URL ?? "");
  configureShadow(pool, env.METER_ACCOUNT_SCOPE, "node");
  pool.on("error", () => logger.error("technical audit database error"));
  try {
    const role = await pool.query(
      "SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = current_user",
    );
    if (!role.rows[0] || Object.values(role.rows[0]).some(Boolean))
      throw new Error("Restricted runtime role required");
  } catch (error) {
    await pool.end();
    dashboardRedis?.disconnect();
    throw error;
  }

  const crawlQueue = createTechnicalAuditQueue(env.REDIS_URL);
  const crawlJobQueue = instrumentJobQueue(crawlQueue, "technical-audit-crawls", logger);
  crawlQueue.on("error", () => logger.error("technical audit queue connection error"));
  const technical = new TechnicalAuditService(pool, {
    firecrawlApiKey: env.FIRECRAWL_API_KEY,
    firecrawlApiUrl: env.FIRECRAWL_API_URL,
    onProjectResultsChanged: dashboardCache
      ? (tenantId, projectId) => dashboardCache.invalidateProject(tenantId, projectId)
      : undefined,
    enqueueAudit: (job) => enqueueTechnicalAudit(crawlJobQueue, job),
  });
  const grader = new GraderService(
    pool,
    createMultiEngineProvider(
      {
        ...(env.GEMINI_API_KEY
          ? {
              gemini: createGeminiProvider({
                apiKey: env.GEMINI_API_KEY,
                maxOutputTokens: env.GEMINI_MAX_OUTPUT_TOKENS,
                searchGrounding: env.GEMINI_SEARCH_GROUNDING,
                inputUsdPerMillion: env.GEMINI_INPUT_USD_PER_MILLION,
                outputUsdPerMillion: env.GEMINI_OUTPUT_USD_PER_MILLION,
              }),
            }
          : {}),
        ...(env.OPENAI_API_KEY
          ? {
              openai: createOpenAIProvider({
                apiKey: env.OPENAI_API_KEY,
                maxOutputTokens: env.OPENAI_MAX_OUTPUT_TOKENS,
                inputUsdPerMillion: env.OPENAI_INPUT_USD_PER_MILLION,
                outputUsdPerMillion: env.OPENAI_OUTPUT_USD_PER_MILLION,
              }),
            }
          : {}),
      },
      logger,
    ),
    { geminiModel: env.GEMINI_MODEL, openaiModel: env.OPENAI_MODEL },
  );
  const crawlWorker = createTechnicalAuditWorker(env.REDIS_URL, technical, logger, (reportId) =>
    grader.executeGraderPipeline(reportId),
  );
  const connection = queueConnection(env.REDIS_URL);
  const queue = new Queue("technical-audit-schedules", {
    connection: { ...connection, maxRetriesPerRequest: 1 },
  });
  const worker = new Worker(
    "technical-audit-schedules",
    async (job) =>
      runJobTrace("technical-audit-schedules", job.id, logger, async () => {
        if (job.name !== "technical-audit-schedule-tick")
          throw new Error("Unsupported technical audit schedule job");
        const due = await pool.query<{
          schedule_id: string;
          tenant_id: string;
          project_id: string;
          user_id: string;
        }>("SELECT * FROM public.savoir_technical_audit_claim_due($1)", [10]);
        for (const schedule of due.rows) {
          try {
            await technical
              .forOwner({
                tenantId: schedule.tenant_id,
                userId: schedule.user_id,
              })
              .triggerAudit(schedule.tenant_id, schedule.project_id, {
                crawlType: "full_site",
                pagesLimit: 500,
              });
          } catch (error) {
            logger.error(
              {
                scheduleId: schedule.schedule_id,
                error: error instanceof Error ? error.message : "Unknown error",
              },
              "scheduled technical audit failed to start",
            );
          }
        }
      }),
    { connection, concurrency: 1 },
  );

  const stopScheduleObservation = observeBullWorker(worker, queue, logger);
  const stopCrawlObservation = observeBullWorker(crawlWorker, crawlQueue, logger);
  worker.on("error", () => logger.error("technical audit scheduler worker error"));
  crawlWorker.on("error", () => logger.error("technical audit crawl worker error"));
  let stopHeartbeat: () => Promise<void> = async () => {};

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    stopScheduleObservation();
    stopCrawlObservation();
    const deadline = setTimeout(() => process.exit(1), env.SHUTDOWN_TIMEOUT_MS);
    deadline.unref();
    void Promise.all([stopHeartbeat(), worker.close(), crawlWorker.close()])
      .then(() => Promise.all([queue.close(), crawlQueue.close()]))
      .then(() => {
        dashboardRedis?.disconnect();
        return pool.end();
      })
      .then(() => clearTimeout(deadline))
      .catch(() => {
        process.exitCode = 1;
      });
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    await queue.upsertJobScheduler(
      "technical-audit-poll",
      { every: 60_000 },
      {
        name: "technical-audit-schedule-tick",
        data: {},
        opts: {
          attempts: 3,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: { count: 20 },
          removeOnFail: { count: 100 },
        },
      },
    );
    await Promise.all([worker.waitUntilReady(), crawlWorker.waitUntilReady()]);
    if (!stopping)
      stopHeartbeat = startWorkerHeartbeat(
        "technical-audit",
        env.REDIS_URL,
        [worker, crawlWorker],
        () => logger.warn("technical audit heartbeat failed"),
      );
    logger.info("Technical audit crawl worker and scheduler started");
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "technical audit scheduler startup failed",
    );
    stop();
  }
}

main().catch((error: unknown) => {
  console.error(
    "Technical audit worker cannot start:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});

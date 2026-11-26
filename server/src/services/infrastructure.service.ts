import { Redis } from "ioredis";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import type { Environment } from "../config/env.js";
import type { Logger } from "pino";
import { createDatabase } from "../db/index.js";
import { instrumentRedis } from "../observability/redis.js";
import { instrumentExternalClient } from "../observability/external-client.js";
import { DashboardCache, sharesRedisEndpoint } from "./dashboard-cache.js";

export type Readiness = {
  ready: boolean;
  checks: Record<"database" | "redis" | "storage", "up" | "down">;
};

export function createInfrastructure(env: Environment, logger: Logger) {
  const { pool, db } = createDatabase(env.DATABASE_APP_URL ?? env.DATABASE_URL ?? "");
  const operatorPool = env.DATABASE_OPERATOR_URL
    ? createDatabase(env.DATABASE_OPERATOR_URL, { max: 3 }).pool
    : undefined;
  operatorPool?.on("error", () =>
    logger.error({ component: "operator_database" }, "operator database connection error"),
  );
  pool.on("error", () => logger.error({ component: "database" }, "database connection error"));
  const redis = instrumentRedis(
    new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
      commandTimeout: 3000,
      enableOfflineQueue: false,
    }),
    logger,
    "application",
  );
  const cacheRedis =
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
  cacheRedis?.on("error", () =>
    logger.warn({ component: "redis", role: "dashboard-cache" }, "dashboard cache Redis error"),
  );
  const dashboardCache = cacheRedis ? new DashboardCache(cacheRedis, logger) : undefined;
  redis.on("error", () =>
    logger.warn({ component: "redis", role: "application" }, "redis connection error"),
  );
  redis.on("ready", () => logger.info({ component: "redis", role: "application" }, "redis ready"));
  redis.on("reconnecting", () =>
    logger.warn({ component: "redis", role: "application" }, "redis reconnecting"),
  );
  redis.on("close", () =>
    logger.warn({ component: "redis", role: "application" }, "redis connection closed"),
  );
  const storage = instrumentExternalClient(
    new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
      forcePathStyle: true,
      maxAttempts: 1,
      requestHandler: { connectionTimeout: 3000, requestTimeout: 3000 },
    }),
    "aws_s3",
    logger,
  );
  // Presigned browser PUTs have no body at signing time. Avoid an SDK-generated
  // empty-body CRC32 checksum that would reject the actual uploaded file.
  const publicStorage = instrumentExternalClient(
    new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
      requestChecksumCalculation: "WHEN_REQUIRED",
      maxAttempts: 1,
      requestHandler: { connectionTimeout: 3000, requestTimeout: 30000 },
    }),
    "aws_s3",
    logger,
  );

  async function readiness(): Promise<Readiness> {
    const results = await Promise.allSettled([
      pool.query("SELECT 1"),
      redis.ping(),
      storage.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }), {
        abortSignal: AbortSignal.timeout(3500),
      }),
    ]);
    const checks = {
      database: results[0].status === "fulfilled" ? "up" : "down",
      redis: results[1].status === "fulfilled" ? "up" : "down",
      storage: results[2].status === "fulfilled" ? "up" : "down",
    } as const;
    return { ready: results.every((result) => result.status === "fulfilled"), checks };
  }

  async function close() {
    redis.disconnect();
    cacheRedis?.disconnect();
    storage.destroy();
    publicStorage.destroy();
    await Promise.all([pool.end(), operatorPool?.end()]);
  }
  return {
    pool,
    operatorPool,
    db,
    redis,
    dashboardCache,
    storage,
    publicStorage,
    readiness,
    close,
  };
}

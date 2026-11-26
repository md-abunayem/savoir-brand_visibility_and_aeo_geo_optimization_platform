import { createHash } from "node:crypto";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { createDatabase } from "../src/db/index.js";
import { parseEnvironment } from "../src/config/env.js";
import type { ApplicationInfrastructure } from "../src/application.js";
import type { SecurityState } from "./state.js";
import { instrumentExternalClient } from "../src/observability/external-client.js";

export interface Job {
  name: string;
  data: unknown;
}
export interface Bindings {
  SECURITY_STATE: DurableObjectNamespace<SecurityState>;
  MONITORING_JOBS: Queue<Job>;
  PLATFORM_JOBS: Queue<Job>;
  [key: string]: unknown;
}

export function configuration(bindings: Bindings) {
  const values = Object.fromEntries(
    Object.entries(bindings).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  // Redis is replaced by Durable Objects/Queues; retained only for shared env validation.
  return parseEnvironment({
    ...values,
    REDIS_URL: "redis://unused.invalid:6379",
    NODE_ENV: "production",
  });
}

export function failureDetails(error: unknown) {
  if (!(error instanceof Error)) return { name: "UnknownError" };
  return {
    name: error.name,
    code: "code" in error && typeof error.code === "string" ? error.code : undefined,
    connectionClosed: /connection.*(?:closed|terminated)/i.test(error.message),
    timeout: /timeout|timed out/i.test(error.message),
    requestContext: /different request|request context|I\/O/i.test(error.message),
  };
}

export function infrastructure(bindings: Bindings): ApplicationInfrastructure {
  const env = configuration(bindings);
  const database = createDatabase(env.DATABASE_APP_URL!, {
    max: 3,
    connectionTimeoutMillis: 15000,
  });
  let closing = false;
  database.pool.on("error", (error) => {
    if (!closing) console.error("Worker database pool error", failureDetails(error));
  });
  const storage = instrumentExternalClient(
    new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
      maxAttempts: 1,
      requestChecksumCalculation: "WHEN_REQUIRED",
    }),
    "aws_s3",
  );
  const state = (key: string) =>
    bindings.SECURITY_STATE.getByName(createHash("sha256").update(key).digest("hex"));
  const redis = {
    eval: async (_script: string, _number: number, key: string, seconds: number) =>
      state(key).consume(1, seconds),
    setex: async (key: string, seconds: number, value: string) =>
      state(key).setValue(value, seconds),
    getdel: async (key: string) => state(key).takeValue(),
  };
  return {
    ...database,
    meterRuntime: "cloudflare",
    storage,
    publicStorage: storage,
    redis,
    async readiness() {
      const checks = await Promise.allSettled([
        database.pool.query("SELECT 1"),
        bindings.SECURITY_STATE.getByName("readiness").consume(1000000, 60),
        storage.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }), {
          abortSignal: AbortSignal.timeout(5000),
        }),
      ]);
      return {
        ready: checks.every((check) => check.status === "fulfilled"),
        checks: {
          database: checks[0].status === "fulfilled" ? "up" : "down",
          redis: checks[1].status === "fulfilled" ? "up" : "down",
          storage: checks[2].status === "fulfilled" ? "up" : "down",
        },
      };
    },
    async close() {
      closing = true;
      storage.destroy();
      await database.pool.end();
    },
  };
}

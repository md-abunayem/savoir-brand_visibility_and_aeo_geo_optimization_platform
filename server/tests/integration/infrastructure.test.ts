import { createRateLimiter } from "../../src/services/rate-limit.service.js";
import "dotenv/config";
import { randomUUID, createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { QueueEvents } from "bullmq";
import { parseEnvironment } from "../../src/config/env.js";
import { createLogger } from "../../src/config/logger.js";
import { createInfrastructure } from "../../src/services/infrastructure.service.js";
import { createFoundationQueue } from "../../src/jobs/queues.js";
import { createFoundationWorker } from "../../src/workers/foundation.worker.js";
import { queueConnection } from "../../src/jobs/connection.js";

const env = parseEnvironment(process.env);
const testBucket = process.env.S3_TEST_BUCKET;
const evidenceKey = `integration/${randomUUID()}/evidence.txt`;
const prefix = "test-" + randomUUID();
const infrastructure = createInfrastructure(
  { ...env, S3_BUCKET: testBucket ?? env.S3_BUCKET },
  createLogger("silent"),
);
const queue = createFoundationQueue(env.REDIS_URL, prefix);
const worker = createFoundationWorker(env.REDIS_URL, prefix);
const events = new QueueEvents("foundation", {
  connection: queueConnection(env.REDIS_URL),
  prefix,
});
worker.on("error", () => {});
events.on("error", () => {});
queue.on("error", () => {});
let evidenceStored = false;

beforeAll(async () => {
  await infrastructure.redis.connect();
  await Promise.all([worker.waitUntilReady(), events.waitUntilReady()]);
});
afterAll(async () => {
  await worker.close();
  await events.close();
  await queue.obliterate({ force: true });
  await queue.close();
  if (testBucket && evidenceStored) {
    await infrastructure.storage.send(
      new DeleteObjectCommand({ Bucket: testBucket, Key: evidenceKey }),
    );
  }
  await infrastructure.close();
});

describe("real infrastructure using isolated resources", () => {
  if (testBucket) {
    it("checks database, Redis and Neon bucket readiness", async () => {
      expect(await infrastructure.readiness()).toEqual({
        ready: true,
        checks: { database: "up", redis: "up", storage: "up" },
      });
    });
    it("stores and retrieves evidence in Neon Object Storage", async () => {
      await infrastructure.storage.send(
        new PutObjectCommand({
          Bucket: testBucket,
          Key: evidenceKey,
          Body: "savoir-integration-evidence",
        }),
      );
      evidenceStored = true;
      const result = await infrastructure.storage.send(
        new GetObjectCommand({ Bucket: testBucket, Key: evidenceKey }),
      );
      expect(await result.Body?.transformToString()).toBe("savoir-integration-evidence");
      const anonymous = await fetch(`${env.S3_ENDPOINT}/${testBucket}/${evidenceKey}`);
      expect([401, 403]).toContain(anonymous.status);
    });
  } else {
    it.skip("checks database, Redis and Neon bucket readiness (set S3_TEST_BUCKET to enable)", () => {});
    it.skip("stores and retrieves evidence in Neon Object Storage (set S3_TEST_BUCKET to enable)", () => {});
  }
  it("processes one idempotent queue job", async () => {
    const job = await queue.add("ping", {}, { jobId: "same-logical-job" });
    expect(await job.waitUntilFinished(events, 10000)).toEqual({ ok: true });
    const duplicate = await queue.add("ping", {}, { jobId: "same-logical-job" });
    expect(duplicate.id).toBe(job.id);
    expect(await queue.getCompletedCount()).toBe(1);
  });
});

it("atomically limits authentication attempts in Redis with a TTL", async () => {
  const limiter = createRateLimiter(infrastructure.redis, prefix + ":auth");
  const key = "test-account";
  const storageKey = prefix + ":auth:" + createHash("sha256").update(key).digest("hex");
  try {
    const results = await Promise.all(Array.from({ length: 6 }, () => limiter.consume(key, 3, 30)));
    expect(results.filter((result) => result.allowed)).toHaveLength(3);
    expect(results.every((result) => result.retryAfter > 0 && result.retryAfter <= 30)).toBe(true);
  } finally {
    await infrastructure.redis.del(storageKey);
  }
});

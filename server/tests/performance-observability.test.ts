import express from "express";
import { Pool, type QueryResult } from "pg";
import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { requestContext } from "../src/middlewares/request.middleware.js";
import { instrumentPgPool } from "../src/observability/postgres.js";
import { instrumentRedis } from "../src/observability/redis.js";
import { instrumentService } from "../src/observability/service.js";
import {
  measureExternal,
  recordCacheResult,
  recordDatabase,
  runJobTrace,
} from "../src/observability/trace.js";

describe("performance request logging", () => {
  it("records declared routes and aggregate operations without URL values", async () => {
    const entries: string[] = [];
    const logger = pino({}, { write: (line: string) => entries.push(line) });
    const app = express();
    app.use(requestContext(logger));
    app.get("/projects/:id", (_req, res) => {
      recordDatabase(12, false);
      res.json({ ok: true });
    });
    const incomingId = "sensitive-inbound-id";
    const response = await request(app)
      .get("/projects/secret-project?token=secret-token")
      .set("X-Request-Id", incomingId);
    expect(response.status).toBe(200);
    const log = JSON.parse(entries.join(""));
    expect(log.routePattern).toBe("/projects/:id");
    expect(log.dbQueryCount).toBe(1);
    expect(log.dbDurationMs).toBe(12);
    expect(log.responseBodyBytes).toBe(Buffer.byteLength(JSON.stringify({ ok: true })));
    expect(log.durationMs).toBeGreaterThanOrEqual(log.requestMiddlewareMs);
    expect(log.serializationCalls).toBe(1);
    expect(log.requestId).toBe(response.headers["x-request-id"]);
    expect(response.headers["x-request-id"]).toMatch(
      /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i,
    );
    expect(entries.join("")).not.toContain("secret-project");
    expect(entries.join("")).not.toContain("secret-token");
    expect(entries.join("")).not.toContain(incomingId);
  });

  it("counts pg and service operations without logging SQL or values", async () => {
    const entries: string[] = [];
    const logger = pino({}, { write: (line: string) => entries.push(line) });
    const pool = new Pool({ connectionString: "postgres://user:pass@127.0.0.1:1/test" });
    const result: QueryResult = {
      command: "SELECT",
      rowCount: 0,
      oid: 0,
      rows: [],
      fields: [],
    };
    Object.defineProperty(pool, "query", {
      configurable: true,
      writable: true,
      value: async () => result,
    });
    const observedPool = instrumentPgPool(pool);
    const observedService = instrumentService(
      { read: async () => observedPool.query("SELECT $1::text", ["private-value"]) },
      "sample",
    );
    const technicalService = instrumentService(
      {
        forOwner: () => ({
          read: async () => observedPool.query("SELECT $1::text", ["private-value"]),
        }),
      },
      "technical",
    );
    const app = express();
    app.use(requestContext(logger));
    app.get("/database", async (_req, res, next) => {
      try {
        await observedService.read();
        await technicalService.forOwner().read();
        for (let index = 0; index < 5; index++)
          await observedPool.query("SELECT $1::text", ["private-value"]);
        res.json({ ok: true });
      } catch (error) {
        next(error);
      }
    });

    await request(app).get("/database");
    await pool.end();
    const log = JSON.parse(entries.join(""));
    expect(log.dbQueryCount).toBe(7);
    expect(log.dbRepeatedQueryPatterns).toHaveLength(1);
    expect(log.dbRepeatedQueryPatterns[0].count).toBe(7);
    expect(log.serviceTimings["sample.read"].count).toBe(1);
    expect(log.serviceTimings["technical.owner.read"].count).toBe(1);
    expect(entries.join("")).not.toContain("private-value");
    expect(entries.join("")).not.toContain("SELECT");
  });

  it("separates application Redis, external calls, and background job traces", async () => {
    const entries: string[] = [];
    const logger = pino({}, { write: (line: string) => entries.push(line) });
    const redis = instrumentRedis({ eval: async () => 1 }, logger, "application");
    await runJobTrace("monitoring", "sensitive-job-id", logger, async () => {
      await redis.eval();
      await measureExternal("test_provider", "test_operation", async () => "ok");
      recordCacheResult("postgres_grader_reports", false);
    });
    expect(entries.join("")).toContain('"component":"external_provider"');
    expect(entries.join("")).toContain('"redisByRole":{"application"');
    expect(entries.join("")).toContain('"externalCallCount":1');
    expect(entries.join("")).toContain(
      '"cacheResults":{"postgres_grader_reports":{"hits":0,"misses":1}}',
    );
    expect(entries.join("")).not.toContain("sensitive-job-id");
  });
});

import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import {
  withShadow,
  configureShadow,
  shadowFetch,
  drainShadow,
} from "../../src/services/meter/observation.js";
import { ShadowAdmin } from "../../src/services/meter/shadow-admin.js";
import { createOpenAIProvider } from "../../src/services/monitoring/openai.adapter.js";
import { createMonitoringProcessor } from "../../src/services/monitoring/processor.js";
import { executeMonitoringRequest } from "../../src/jobs/monitoring-dispatch.js";
import type { MonitoringRequest } from "../../src/services/monitoring/types.js";
let fx: Awaited<ReturnType<typeof createDatabaseFixture>>, admin: ShadowAdmin;
const actor = randomUUID(),
  tenant = randomUUID(),
  project = randomUUID();
beforeAll(async () => {
  fx = await createDatabaseFixture();
  admin = new ShadowAdmin(fx.database);
  configureShadow(fx.runtime, "fixture", "node");
}, 120000);
afterAll(async () => {
  await fx?.close();
}, 120000);
const response = () =>
  Response.json({
    id: "secret-ref",
    model: "actual-snapshot",
    output: [{ type: "message", content: [{ type: "output_text", text: "secret body" }] }],
    usage: {
      input_tokens: 12,
      input_tokens_details: { cached_tokens: 2 },
      output_tokens: 3,
      output_tokens_details: { reasoning_tokens: 2 },
    },
  });
const req: MonitoringRequest = {
  engine: "openai",
  model: "requested-alias",
  promptId: randomUUID(),
  promptVersion: 1,
  prompt: "private question",
  persona: "general",
  geo: "US",
  language: "en",
  sample: 1,
  simulationMethod: "prompt_context",
  collectionMethod: "official_api",
  policyVersion: "test",
};
it("preserves paid receipts across schema, evidence and settlement failures on both runtime paths", async () => {
  for (const runtime of ["node", "cloudflare"] as const) {
    for (const failure of ["schema", "evidence", "database"]) {
      const run = {
        id: randomUUID(),
        tenant_id: tenant,
        project_id: project,
        lease_id: randomUUID(),
        attempts: 1,
        request: req,
      };
      let available = true;
      const dispatch = vi.fn(async () =>
        failure === "schema"
          ? Response.json({
              model: "actual-snapshot",
              usage: { output_tokens: 3 },
              output: "invalid",
            })
          : response(),
      );
      const client = {
        connect: () => fx.runtime.connect(),
        query: async (sql: string, ...params: unknown[]) => {
          if (sql.includes("savoir_monitoring_claim_run")) {
            const rows = available ? [run] : [];
            available = false;
            return { rows };
          }
          if (sql.includes("savoir_monitoring_finish")) {
            if (failure === "database") throw Error("settlement unavailable");
            return { rows: [] };
          }
          return fx.runtime.query(sql, ...(params as []));
        },
      } as unknown as Pool;
      configureShadow(client, "fixture", runtime);
      let evidence = "";
      const processor = createMonitoringProcessor(
        client,
        createOpenAIProvider({ apiKey: "fixture", maxOutputTokens: 64 }, dispatch),
        {
          put: async (_, s) => {
            evidence = s;
            if (failure === "evidence") throw Error("S3");
          },
          get: async () => "",
        },
        { dailyLimit: 100, spacingSeconds: 10 },
      );
      const deliver = () =>
        executeMonitoringRequest(
          { runId: run.id, engine: "openai" },
          {
            pool: client,
            check: async () => ({ ok: true, code: null, transient: false }),
            processRun: processor.processRun,
          },
        );
      if (failure === "database") await expect(deliver()).rejects.toThrow(/settlement/);
      else expect(await deliver()).toBe(true);
      expect(await deliver()).toBe(false);
      expect(dispatch).toHaveBeenCalledTimes(1);
      if (failure !== "schema")
        expect(JSON.parse(evidence).lineage).toEqual({
          rootId: run.id,
          parentId: run.id,
          attemptId: run.lease_id,
          tenantId: tenant,
        });
      await Promise.all([drainShadow(fx.runtime), drainShadow(fx.runtime)]);
      const o = (await admin.overview({})).observations.find((o) => o.id === run.lease_id);
      expect(o).toMatchObject({
        root_id: run.id,
        tenant_id: tenant,
        requested_model: "requested-alias",
        returned_model: "actual-snapshot",
        outcome: "response",
        transport: runtime,
        total: null,
        completion:
          failure === "schema"
            ? "PROVIDER_MALFORMED"
            : failure === "evidence"
              ? "evidence_write_uncertain"
              : "database_completion_uncertain",
        units: { output_billed: 3 },
      });
      expect(JSON.stringify(o)).not.toContain("secret");
    }
  }
});
it("values each receipt once using the effective account/model currency and imports invoice lines atomically", async () => {
  await admin.register(actor, {
    account_scope: "fixture",
    endpoint: "openai.responses",
    model: "actual-snapshot",
    effective_from: "2020-01-01T00:00:00Z",
    effective_until: "2090-01-01T00:00:00Z",
    currency: "EUR",
    prices: { input_uncached: "0.000002", input_cached: "0.000001", output_billed: "0.000003" },
    evidence_ref: "tariff-fixture",
  });
  const id = randomUUID(),
    root = randomUUID();
  await withShadow(
    fx.runtime,
    { purpose: "monitoring", tenantId: tenant, rootId: root, attemptId: id },
    async () =>
      shadowFetch("openai.responses", "alias", async () => response())(
        "https://api.openai.com/v1/responses",
      ),
  );
  const base = {
    vendor: "openai",
    account_scope: "fixture",
    bill_ref: "invoice-1",
    line_ref: "usage-1",
    category: "provider",
    currency: "EUR",
    amount: "0.000035",
    incurred_at: "2026-11-23T00:00:00Z",
    evidence_ref: "fixture-invoice",
    attempt_id: id,
  };
  const lines = [
    base,
    {
      ...base,
      vendor: "stripe",
      line_ref: "fee",
      category: "payment",
      amount: "0.3",
      attempt_id: null,
    },
    {
      ...base,
      vendor: "storage",
      line_ref: "bytes",
      category: "storage",
      amount: "0.01",
      attempt_id: null,
    },
  ];
  expect(await admin.import(actor, { dryRun: true, lines })).toMatchObject({ newLines: 3 });
  expect((await admin.overview({})).allocations).toEqual([]);
  await admin.import(actor, { dryRun: false, lines });
  expect(await admin.import(actor, { dryRun: false, lines })).toMatchObject({
    existing: 3,
    newLines: 0,
  });
  await expect(
    admin.import(actor, {
      dryRun: false,
      lines: [
        { ...base, line_ref: "rollback" },
        { ...base, amount: "5" },
      ],
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  const overview = await admin.overview({});
  expect(overview.allocations).toHaveLength(3);
  const o = overview.observations.find((o) => o.id === id);
  expect(o.currency).toBe("EUR");
  expect(Number(o.total)).toBe(0.000031);
  expect(Number(o.difference)).toBe(0.000004);
  await expect(fx.runtime.query("SELECT * FROM meter_provider_attempts")).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    fx.database.query("DELETE FROM meter_provider_outbox WHERE attempt_id=$1", [id]),
  ).rejects.toMatchObject({ code: "23514" });
  const c = await fx.runtime.connect();
  try {
    await c.query("BEGIN");
    const wrong = randomUUID();
    await c.query("SELECT set_config('savoir.meter_scope',$1,true)", [wrong]);
    await expect(
      c.query(
        "INSERT INTO meter_provider_outbox(attempt_id,scope_id,phase,outcome,evidence) VALUES($1,$2,'completion','failed','{}')",
        [id, tenant],
      ),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await c.query("ROLLBACK");
    c.release();
  }
});
it("projects a pending receipt once under concurrent delivery and retains its partially priced subtotal", async () => {
  const id = randomUUID();
  const pool = {
    connect: () => fx.runtime.connect(),
    query: async () => ({ rows: [] }),
  } as unknown as Pool;
  configureShadow(pool, "partial", "node");
  await admin.register(actor, {
    account_scope: "partial",
    endpoint: "openai.responses",
    model: "actual-snapshot",
    effective_from: "2020-01-01T00:00:00Z",
    effective_until: "2090-01-01T00:00:00Z",
    currency: "GBP",
    prices: { output_billed: "0.003" },
    evidence_ref: "partial-tariff",
  });
  await withShadow(pool, { tenantId: tenant, attemptId: id, purpose: "grader" }, () =>
    shadowFetch("openai.responses", "alias", async () => response())(
      "https://api.openai.com/v1/responses",
    ),
  );
  const deliver = () => fx.runtime.query("SELECT savoir_meter_project(100) AS acknowledged");
  const deliveries = await Promise.all([deliver(), deliver(), deliver()]);
  expect(deliveries.reduce((n, r) => n + r.rows[0].acknowledged, 0)).toBe(1);
  expect((await admin.overview({})).observations.find((o) => o.id === id)).toMatchObject({
    known_subtotal: "0.009",
    total: null,
    currency: "GBP",
    missing: ["input_cached", "input_uncached"],
  });
});
it("retries a transient receipt write with the same evidence and a single network call", async () => {
  const id = randomUUID();
  let failures = 0;
  const client = {
    query: fx.runtime.query.bind(fx.runtime),
    connect: async () => {
      const db = await fx.runtime.connect();
      return {
        release: () => db.release(),
        query: async (sql: string, values?: unknown[]) => {
          if (
            !failures &&
            sql.includes("INSERT INTO meter_provider_outbox") &&
            values?.[2] === "receipt"
          ) {
            failures++;
            throw Error("receipt write unavailable");
          }
          return db.query(sql, values);
        },
      };
    },
  } as unknown as Pool;
  configureShadow(client, "fixture", "node");
  const transport = vi.fn(async () => response());
  await withShadow(client, { purpose: "studio", tenantId: tenant, attemptId: id }, () =>
    shadowFetch("openai.responses", "alias", transport)("https://api.openai.com/v1/responses"),
  );
  expect(failures).toBe(1);
  for (let i = 0; i < 2; i++) {
    expect((await admin.overview({})).observations.find((o) => o.id === id)).toMatchObject({
      outcome: "response",
      units: { output_billed: 3 },
      completion: "operation_completed",
    });
  }
  expect(transport).toHaveBeenCalledTimes(1);
});
it("retains ambiguity, never assigns an invoice amount to a network failure, and keeps returned monetary precision", async () => {
  const id = randomUUID();
  await expect(
    withShadow(fx.runtime, { tenantId: null, purpose: "grader", attemptId: id }, () =>
      shadowFetch("gemini.generate", "alias", async () => {
        throw Error("offline");
      })("https://generativelanguage.googleapis.com"),
    ),
  ).rejects.toThrow("offline");
  await drainShadow(fx.runtime);
  expect((await admin.overview({})).observations.find((o) => o.id === id)).toMatchObject({
    outcome: "network_uncertain",
    total: null,
    returned_model: null,
  });
  const dfs = randomUUID();
  await withShadow(fx.runtime, { tenantId: tenant, purpose: "monitoring", attemptId: dfs }, () =>
    shadowFetch(
      "dataforseo.live",
      null,
      async () => new Response('{"cost":1234567890.123456789012,"tasks":[]}'),
    )("https://api.dataforseo.com/v3/serp/google/ai_mode/live/advanced"),
  );
  expect((await admin.overview({})).observations.find((o) => o.id === dfs)).toMatchObject({
    currency: "USD",
    total: "1234567890.123456789012",
    basis: "vendor_reported",
  });
});

import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Pool } from "pg";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { executeMonitoringRequest } from "../../src/jobs/monitoring-dispatch.js";
import { createMonitoringProcessor } from "../../src/services/monitoring/processor.js";
import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, expect, it } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { withTenantClient } from "../../src/db/tenant.js";
import { BillingService } from "../../src/services/billing/billing.service.js";
import { StripeAdapter } from "../../src/services/billing/stripe.adapter.js";

let f: Awaited<ReturnType<typeof createDatabaseFixture>>;
const engines = ["openai", "gemini", "google_ai_overviews", "google_ai_mode"];
async function workspace(available: number) {
  const tenantId = randomUUID(),
    userId = randomUUID(),
    project = randomUUID(),
    prompt = randomUUID();
  await f.database.query(
    "INSERT INTO users(id,email,name,password_hash,email_verified_at) VALUES($1,$2,'Fixture','fixture',now())",
    [userId, userId + "@example.test"],
  );
  await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'Fixture')", [tenantId]);
  await f.database.query("INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')", [
    tenantId,
    userId,
  ]);
  await f.database.query(
    "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'Fixture','example.test','active')",
    [project, tenantId],
  );
  await f.database.query(
    "INSERT INTO monitoring_prompts(id,project_id,tenant_id,body,persona) VALUES($1,$2,$3,'Fixture prompt','')",
    [prompt, project, tenantId],
  );
  await f.database.query("INSERT INTO monitoring_credits(tenant_id,available) VALUES($1,$2)", [
    tenantId,
    available,
  ]);
  return { tenantId, userId, project, prompt };
}
type Workspace = Awaited<ReturnType<typeof workspace>>;
function config(w: Workspace, engine: string) {
  return {
    engine,
    model: engine === "google_ai_mode" ? "fixture-standard" : "fixture-model",
    promptIds: [w.prompt],
    geos: ["US"],
    languages: ["en"],
    samples: 1,
  };
}
async function balance(w: Workspace) {
  const {
    rows: [r],
  } = await f.database.query(
    "SELECT available,reserved,used FROM monitoring_credits WHERE tenant_id=$1",
    [w.tenantId],
  );
  return [r.available, r.reserved, r.used];
}
async function enroll(w: Workspace, epoch = 2) {
  await f.database.query(
    "INSERT INTO sim.enroll VALUES($1,$2,true) ON CONFLICT(tenant) DO UPDATE SET epoch=excluded.epoch",
    [w.tenantId, epoch],
  );
}
async function admit(w: Workspace, selected: string[], key: string = randomUUID(), epoch = 2) {
  return withTenantClient(
    f.runtime,
    w,
    async (c) =>
      (
        await c.query<{ ids: string[] }>("SELECT sim.admit($1,$2,$3,$4) ids", [
          w.project,
          key,
          JSON.stringify(selected.map((e) => config(w, e))),
          epoch,
        ])
      ).rows[0].ids,
  );
}
async function lease(run: string) {
  const {
    rows: [r],
  } = await f.database.query(
    "UPDATE monitoring_runs SET status='processing',lease_id=gen_random_uuid(),locked_at=now(),attempts=attempts+1 WHERE id=$1 AND status='queued' RETURNING lease_id",
    [run],
  );
  return String(r.lease_id);
}
async function finish(run: string, token: string, outcome: string, extra = {}) {
  const {
    rows: [row],
  } = await f.database.query("SELECT tenant_id,project_id FROM monitoring_runs WHERE id=$1", [run]);
  const result = ["succeeded", "refused"].includes(outcome)
    ? {
        evidenceKey: `monitoring/${row.tenant_id}/${row.project_id}/${run}/${token}.json`,
        evidenceHash: "a".repeat(64),
        ...extra,
      }
    : null;
  return (
    await f.runtime.query("SELECT savoir_monitoring_finish($1,$2,$3,$4,$5,0) AS applied", [
      run,
      token,
      outcome,
      result,
      null,
    ])
  ).rows[0].applied;
}
async function legacyRun(w: Workspace, engine: string) {
  return withTenantClient(
    f.runtime,
    w,
    async (c) =>
      (
        await c.query("SELECT savoir_monitoring_command($1,'run',$2) AS r", [
          w.project,
          { key: randomUUID(), config: config(w, engine) },
        ])
      ).rows[0].r.runIds[0] as string,
  );
}
let outstanding: Workspace, pending: string;
beforeAll(async () => {
  f = await createDatabaseFixture();
  const {
    rows: [r],
  } = await f.database.query("SELECT current_database() name");
  if (!/^savoir_test_[a-f0-9]{32}$/.test(r.name)) throw Error("Disposable database required");
  const legacy = await workspace(100);
  for (const e of engines) {
    const run = await legacyRun(legacy, e);
    await finish(run, await lease(run), "succeeded");
  }
  expect(await balance(legacy)).toEqual([96, 0, 4]);
  outstanding = await workspace(100);
  pending = await legacyRun(outstanding, "gemini");
  await f.database.query(
    await readFile(new URL("./fixtures/weighted-cutover.sql", import.meta.url), "utf8"),
  );
}, 120000);
afterAll(async () => {
  await f?.close();
}, 120000);

it("settles the same 12-unit observation via the Node and local workerd dispatch handlers", async () => {
  const w = await workspace(100);
  await enroll(w);
  const [first, second] = await Promise.all([admit(w, ["openai"]), admit(w, ["openai"])]);
  let calls = 0;
  const processor = createMonitoringProcessor(
    f.runtime,
    {
      execute: async () => {
        calls++;
        return {
          status: "succeeded",
          text: "Synthetic answer",
          modelVersion: "fixture",
          latencyMs: 1,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          citations: [],
          searchQueries: [],
          searchEntryPoint: null,
          grounded: false,
          raw: { synthetic: true },
          estimatedCostUsd: null,
          refusalReason: null,
        };
      },
    },
    { put: async () => {}, get: async () => "" },
    { dailyLimit: 100, spacingSeconds: 1 },
  );
  const check = async () => ({ ok: true, code: null, transient: false }) as const;
  const prepare = () =>
    f.database.query(
      "UPDATE monitoring_provider_state SET next_call_at=now()-interval '1 second',blocked_until=NULL WHERE engine='openai'",
    );
  await prepare();
  expect(
    await executeMonitoringRequest(
      { runId: first[0], engine: "openai" },
      { pool: f.runtime, check, processRun: processor.processRun },
    ),
  ).toBe(true);
  expect(await balance(w)).toEqual([76, 12, 12]);
  // Local RPC substitutes for Cloudflare's DB connection, preserving the real processor and SQL.
  const nonce = randomUUID();
  const bridge = createServer(async (req, res) => {
    try {
      if (req.method !== "POST" || req.url !== "/" + nonce + "/" + second[0] + "/openai") {
        res.writeHead(403);
        res.end();
        return;
      }
      res.end(JSON.stringify(await processor.processRun(second[0], "openai")));
    } catch {
      res.writeHead(500);
      res.end();
    }
  });
  await new Promise<void>((resolve) => bridge.listen(0, "127.0.0.1", resolve));
  let mf: Miniflare | undefined;
  try {
    const address = bridge.address();
    if (!address || typeof address === "string") throw Error("Fixture port unavailable");
    const endpoint = "http://127.0.0.1:" + address.port + "/" + nonce + "/";
    const compiled = await build({
      stdin: {
        contents: `import {executeMonitoringRequest} from "./src/jobs/monitoring-dispatch.ts";
 export default {async fetch(req){const ok=await executeMonitoringRequest(await req.json(),{check:async()=>({ok:true}),processRun:async(id,engine)=>{const response=await fetch(${JSON.stringify(endpoint)}+id+"/"+engine,{method:"POST"});if(!response.ok)throw Error("fixture RPC failed");return response.json();}});return Response.json(ok);}};`,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
    });
    mf = new Miniflare({
      cf: false,
      workers: [
        {
          config: {
            name: "cutover-sim",
            compatibilityDate: "2025-10-01",
            manifest: {
              mainModule: "index.mjs",
              modules: { "index.mjs": { type: "esm", contents: compiled.outputFiles[0].text } },
            },
          },
        },
      ],
    });
    await prepare();
    for (const expected of [true, false]) {
      const response = await mf.dispatchFetch("http://fixture/", {
        method: "POST",
        body: JSON.stringify({ runId: second[0], engine: "openai" }),
      });
      expect(await response.text()).toBe(String(expected));
    }
    expect(calls).toBe(2);
    expect(await balance(w)).toEqual([76, 0, 24]);
  } finally {
    await mf?.dispose();
    bridge.closeAllConnections();
    await new Promise<void>((resolve) => bridge.close(() => resolve()));
  }
}, 120000);

it("pins new weights and preserves genuinely pre-overlay holds and legacy subscriptions", async () => {
  const w = outstanding;
  await enroll(w);
  await f.database.query(
    "INSERT INTO tenant_subscriptions(tenant_id,plan_tier,stripe_subscription_id) VALUES($1,'growth','sub_fixture')",
    [w.tenantId],
  );
  await finish(pending, await lease(pending), "succeeded");
  expect(await balance(w)).toEqual([99, 0, 1]);
  const [run] = await admit(w, ["gemini"]);
  await enroll(w, 1);
  await expect(admit(w, ["gemini"])).rejects.toThrow(/stale/);
  await finish(run, await lease(run), "succeeded");
  expect(await balance(w)).toEqual([79, 0, 21]);
  expect(
    (
      await f.database.query(
        "SELECT stripe_subscription_id FROM tenant_subscriptions WHERE tenant_id=$1",
        [w.tenantId],
      )
    ).rows[0].stripe_subscription_id,
  ).toBe("sub_fixture");
});
it("commits exactly 36 once and reports the same quantities in immutable settlement evidence", async () => {
  const w = await workspace(100);
  await enroll(w);
  const key = randomUUID();
  const [a, b] = await Promise.all([admit(w, engines, key), admit(w, engines, key)]);
  expect(a).toEqual(b);
  expect(await balance(w)).toEqual([64, 36, 0]);
  await expect(admit(w, ["gemini"], key)).rejects.toThrow(/batch conflict/);
  for (const r of a) {
    const l = await lease(r);
    expect(
      (await Promise.all([finish(r, l, "succeeded"), finish(r, l, "succeeded")])).sort(),
    ).toEqual([false, true]);
  }
  expect(await balance(w)).toEqual([64, 0, 36]);
  const events = await f.database.query(
    "SELECT count(*)::int n,sum((details->>'creditsCommitted')::int)::int units FROM monitoring_events WHERE tenant_id=$1 AND kind='run.completed'",
    [w.tenantId],
  );
  expect(events.rows[0]).toEqual({ n: 4, units: 36 });
});
it("rolls back a partially admitted batch, bounds concurrent wallets, rejects unknown routes and foreign owners", async () => {
  const w = await workspace(35),
    foreign = await workspace(100);
  await enroll(w);
  await enroll(foreign);
  await expect(admit(w, engines)).rejects.toThrow(/QUOTA_EXHAUSTED/);
  expect(await balance(w)).toEqual([35, 0, 0]);
  expect(
    (await f.database.query("SELECT id FROM monitoring_runs WHERE tenant_id=$1", [w.tenantId]))
      .rowCount,
  ).toBe(0);
  await expect(admit(w, ["openai", "openrouter"])).rejects.toThrow(/unpriced/);
  await expect(admit(w, ["openai", "openai"])).rejects.toThrow(/duplicate observation/);
  await expect(
    withTenantClient(f.runtime, w, (c) =>
      c.query("SELECT sim.admit($1,$2,$3,2,now()-interval '1 day')", [
        w.project,
        randomUUID(),
        JSON.stringify([config(w, "openai")]),
      ]),
    ),
  ).rejects.toThrow(/expired/);
  const concurrent = await Promise.allSettled([admit(w, ["gemini"]), admit(w, ["gemini"])]);
  expect(concurrent.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(await balance(w)).toEqual([15, 20, 0]);
  await expect(admit({ ...foreign, userId: w.userId }, ["openai"])).rejects.toThrow();
  await expect(
    admit({ ...w, project: foreign.project, prompt: foreign.prompt }, ["openai"]),
  ).rejects.toThrow();
  expect(await balance(foreign)).toEqual([100, 0, 0]);
  await f.database.query("UPDATE sim.enroll SET active=false WHERE tenant=$1", [w.tenantId]);
  await expect(admit(w, ["openai"])).rejects.toThrow(/inactive/);
});
it("preserves a retry hold, rejects stale leases, releases ambiguity and settles the mixed example", async () => {
  const w = await workspace(100);
  await enroll(w);
  const [openai, gemini, overview, dfs] = await admit(w, engines);
  await finish(openai, await lease(openai), "refused");
  const l = await lease(gemini);
  await finish(gemini, l, "queued");
  expect(await balance(w)).toEqual([64, 24, 12]);
  const next = await lease(gemini);
  expect(await finish(gemini, l, "succeeded")).toBe(false);
  await finish(gemini, next, "failed");
  await finish(overview, await lease(overview), "succeeded", { hasOverview: false });
  const expired = await lease(dfs);
  await f.database.query(
    "UPDATE monitoring_runs SET locked_at=now()-interval '6 minutes' WHERE id=$1",
    [dfs],
  );
  await f.runtime.query("SELECT * FROM savoir_monitoring_dispatch(100,5)");
  expect(await finish(dfs, expired, "succeeded")).toBe(false);
  expect(await balance(w)).toEqual([86, 0, 14]);
  const [retry] = await admit(w, ["openai"]);
  for (let i = 0; i < 4; i++) await finish(retry, await lease(retry), "queued");
  expect(await balance(w)).toEqual([86, 0, 14]);
});
it("restores a cold database checkpoint and deterministically replays the outstanding lease", async () => {
  const w = await workspace(100);
  await enroll(w);
  const [r] = await admit(w, ["openai"]);
  const l = await lease(r);
  const ledger = await workspace(0);
  const event = {
    eventId: "evt_recovery_fixture",
    eventType: "checkout.session.completed",
    created: 100,
    objectId: "cs_recovery",
    tenantId: ledger.tenantId,
    paid: true,
    planTier: "topup_1000",
  };
  await f.runtime.query("SELECT savoir_apply_billing_event($1)", [event]);
  const source = new URL(f.database.options.connectionString!);
  const template = source.pathname.slice(1);
  if (!/^savoir_test_[a-f0-9]{32}$/.test(template)) throw Error("Invalid fixture database");
  const clone = "savoir_test_" + randomUUID().replaceAll("-", "");
  const adminUrl = new URL(source);
  adminUrl.pathname = "/postgres";
  const admin = new Pool({ connectionString: adminUrl.toString() });
  let restored: Pool | undefined,
    created = false;
  try {
    // A physical database-template copy requires zero connected source sessions.
    // Allow this fixture's idle pool connections to expire naturally.
    for (let i = 0; i < 40; i++) {
      const n = await admin.query(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=$1",
        [template],
      );
      if (n.rows[0].n === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await admin.query('CREATE DATABASE "' + clone + '" TEMPLATE "' + template + '"');
    created = true;
    const url = new URL(f.runtime.options.connectionString!);
    url.pathname = "/" + clone;
    restored = new Pool({ connectionString: url.toString() });
    for (const pool of [f.runtime, restored]) {
      await pool.query("SELECT savoir_apply_billing_event($1)", [event]);
      await pool.query("SELECT savoir_apply_billing_event($1)", [
        { ...event, eventId: "evt_another_recovery_delivery" },
      ]);
      const grants = await withTenantClient(pool, ledger, (c) =>
        c.query("SELECT available FROM monitoring_credits WHERE tenant_id=$1", [ledger.tenantId]),
      );
      expect(grants.rows[0].available).toBe(1000);
      for (const expected of [true, false]) {
        const effect = await pool.query(
          "SELECT savoir_monitoring_finish($1,$2,'succeeded',$3,NULL,0) applied",
          [
            r,
            l,
            {
              evidenceKey: `monitoring/${w.tenantId}/${w.project}/${r}/${l}.json`,
              evidenceHash: "b".repeat(64),
            },
          ],
        );
        expect(effect.rows[0].applied).toBe(expected);
      }
      const checkpoint = await withTenantClient(
        pool,
        w,
        async (c) =>
          (
            await c.query(
              "SELECT available,reserved,used FROM monitoring_credits WHERE tenant_id=$1",
              [w.tenantId],
            )
          ).rows[0],
      );
      expect(checkpoint).toEqual({ available: 88, reserved: 0, used: 12 });
    }
  } finally {
    await restored?.end();
    try {
      if (created) await admin.query('DROP DATABASE "' + clone + '" WITH (FORCE)');
    } finally {
      await admin.end();
    }
  }
}, 120000);
it("rejects a missing physical wallet and fails atomically on numeric overflow", async () => {
  const w = await workspace(20);
  await enroll(w);
  await f.database.query("DELETE FROM monitoring_credits WHERE tenant_id=$1", [w.tenantId]);
  await expect(admit(w, ["gemini"])).rejects.toThrow(/QUOTA_NOT_CONFIGURED/);
  await f.database.query(
    "INSERT INTO monitoring_credits(tenant_id,available,used) VALUES($1,20,2147483647)",
    [w.tenantId],
  );
  const [r] = await admit(w, ["gemini"]);
  const token = await lease(r);
  await expect(finish(r, token, "succeeded")).rejects.toThrow(/out of range/);
  expect(await balance(w)).toEqual([0, 20, 2147483647]);
  expect(await finish(r, token, "failed")).toBe(true);
  expect(await balance(w)).toEqual([20, 0, 2147483647]);
  await expect(
    f.runtime.query("SELECT sim.compensate($1,$2,1)", [r, randomUUID()]),
  ).rejects.toMatchObject({ code: "42501" });
});
it("races signed fixture grants against legacy holds and caps replayed compensations", async () => {
  const w = await workspace(1);
  await enroll(w, 1);
  const service = new BillingService(
    f.runtime,
    new StripeAdapter({ webhookSecret: "whsec_synthetic" }),
  );
  const pay = async (event: string) => {
    const now = Math.floor(Date.now() / 1000),
      body = JSON.stringify({
        id: event,
        livemode: true,
        type: "checkout.session.completed",
        created: now,
        data: {
          object: {
            id: "cs_sim",
            payment_status: "paid",
            metadata: { tenantId: w.tenantId, planTier: "topup_1000" },
          },
        },
      });
    return service.handleWebhook(
      body,
      "t=" +
        now +
        ",v1=" +
        createHmac("sha256", "whsec_synthetic")
          .update(now + "." + body)
          .digest("hex"),
    );
  };
  const [runs] = await Promise.all([
    admit(w, ["gemini"], randomUUID(), 1),
    pay("evt_sim_a"),
    pay("evt_sim_b"),
  ]);
  expect(await balance(w)).toEqual([1000, 1, 0]);
  await finish(runs[0], await lease(runs[0]), "succeeded");
  const k = randomUUID();
  const refund = (key: string, n: number) =>
    f.database.query("SELECT sim.compensate($1,$2,$3) applied", [runs[0], key, n]);
  const calls = await Promise.all([refund(k, 1), refund(k, 1)]);
  expect(calls.map((x) => x.rows[0].applied).sort()).toEqual([false, true]);
  await expect(refund(randomUUID(), 1)).rejects.toThrow(/invalid refund/);
  expect(await balance(w)).toEqual([1001, 0, 1]);
  const reversal = randomUUID();
  for (const [cmd, effect] of [
    [reversal, true],
    [reversal, false],
    [randomUUID(), false],
  ] as const) {
    const result = await f.database.query("SELECT sim.reverse_refund($1,$2) applied", [cmd, k]);
    expect(result.rows[0].applied).toBe(effect);
  }
  expect(await balance(w)).toEqual([1000, 0, 1]);
  expect(
    (await f.database.query("SELECT * FROM billing_credit_grants WHERE tenant_id=$1", [w.tenantId]))
      .rowCount,
  ).toBe(1);
  expect(
    (await f.database.query("SELECT * FROM crawl_credits WHERE tenant_id=$1", [w.tenantId]))
      .rowCount,
  ).toBe(0);
});

import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { ShadowAdmin } from "../../src/services/meter/shadow-admin.js";

let f: Awaited<ReturnType<typeof createDatabaseFixture>>, op: Pool, service: ShadowAdmin;
const actor = randomUUID(),
  tenant = randomUUID(),
  other = randomUUID(),
  proj = randomUUID(),
  acct = "fixture";
const scope = { tenant, category: "monitoring", account: acct, action: "capture" };
beforeAll(async () => {
  f = await createDatabaseFixture();
  op = new Pool({
    connectionString: f.database.options.connectionString,
    options: "-c role=savoir_operator",
  });
  service = new ShadowAdmin(op);
  await f.database.query(
    "INSERT INTO users(id,name,email,email_verified_at) VALUES($1,'Fixture','finance@test.invalid',now())",
    [actor],
  );
  await f.database.query(
    "INSERT INTO tenants(id,name) VALUES($1,'Finance fixture'),($2,'Other fixture')",
    [tenant, other],
  );
  await f.database.query(
    "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'test','test.invalid','active')",
    [proj, tenant],
  );
  await f.database.query(
    "INSERT INTO meter_permissions(user_id,capability) VALUES($1,'finance_approver')",
    [actor],
  );
  await f.database.query(
    "INSERT INTO meter_recon_scopes(actor,tenant_id,account_scope,category) VALUES($1,$2,$3,'monitoring')",
    [actor, tenant, acct],
  );
}, 180000);
afterAll(async () => {
  await op?.end();
  await f?.close();
}, 120000);
const capture = () => service.checkpoint(actor, scope);
it("rejects an inverted tariff period and redacts restricted source locators", async () => {
  const tariff = {
    account_scope: acct,
    endpoint: "openai.responses",
    model: "fixture",
    effective_from: "2026-11-01T00:00:00Z",
    effective_until: "2026-12-01T00:00:00Z",
    currency: "EUR",
    prices: { input_uncached: "0.00001" },
    evidence_ref: "private/source/tariff",
  };
  await expect(
    service.register(actor, { ...tariff, effective_until: tariff.effective_from }),
  ).rejects.toMatchObject({ statusCode: 400 });
  await service.register(actor, tariff);
  const overview = await service.overview({});
  expect(overview.tariffs[0].evidence_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(overview)).not.toContain(tariff.evidence_ref);
});
it("retains absent wallets, refuses foreign scopes and detects a changed cutoff on export", async () => {
  const first = await capture();
  expect(first.sources.wallet).toBeNull();
  expect(first.sources.openingBalance).toBeNull();
  expect((await capture()).id).toBe(first.id);
  await expect(service.checkpoint(actor, { ...scope, category: "crawl" })).rejects.toMatchObject({
    statusCode: 403,
  });
  await expect(service.checkpoint(actor, { ...scope, tenant: other })).rejects.toMatchObject({
    statusCode: 403,
  });
  await expect(service.checkpoint(randomUUID(), scope)).rejects.toMatchObject({ statusCode: 403 });
  await expect(
    f.runtime.query("SELECT savoir_meter_checkpoint($1,$2,'monitoring','fixture','capture')", [
      actor,
      tenant,
    ]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(op.query("SELECT * FROM meter_recon_checkpoints")).rejects.toMatchObject({
    code: "42501",
  });
  await f.database.query(
    "INSERT INTO monitoring_credits(tenant_id,available,reserved,used) VALUES($1,7,2,3)",
    [tenant],
  );
  await expect(
    service.checkpoint(actor, {
      ...scope,
      action: "export",
      expectedId: first.id,
      expectedHash: first.sourceHash,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  const next = await capture();
  expect(next.sources.reservedResidual).toBe(2);
  expect(next.sources.usedResidual).toBe(3);
  expect(next.sources.availableResidual).toBeNull();
  expect(
    (
      await service.checkpoint(actor, {
        ...scope,
        action: "export",
        expectedId: next.id,
        expectedHash: next.sourceHash,
      })
    ).id,
  ).toBe(next.id);
});
it("exposes stale, incomplete and missing links without repairing history", async () => {
  await f.database.query(
    "INSERT INTO monitoring_runs(tenant_id,project_id,batch_key,item_key,request,status,locked_at,lease_id) VALUES($1,$2,'batch','1','{}','processing',now()-interval '10 minutes',gen_random_uuid()),($1,$2,'batch','2','{}','succeeded',NULL,NULL)",
    [tenant, proj],
  );
  await f.database.query(
    "INSERT INTO billing_credit_grants VALUES('invoice:private_object','monitoring',$1)",
    [tenant],
  );
  await f.database.query(
    "INSERT INTO credit_ledger_entries(tenant_id,entry_type,category,amount,balance_after,description) SELECT $1,'operator_adjustment','monitoring',1,7,'PRIVATE_REASON' FROM generate_series(1,2)",
    [tenant],
  );
  const r = await capture();
  expect(r.sources.creditExceptions).toMatchObject({
    missingReservation: 2,
    terminalMismatch: 1,
    incompleteEvidence: 1,
    staleLeases: 1,
    grantLedgerMismatch: 1,
    unkeyedOperatorAdjustments: 2,
  });
  expect(r.sources.wallet).toEqual({ available: 7, reserved: 2, used: 3 });
  expect(r.sources.paymentVerification).toBe("UNKNOWN");
  expect(JSON.stringify(r)).not.toMatch(/private_object|PRIVATE_REASON/);
  expect((await capture()).sourceHash).toBe(r.sourceHash);
  expect(
    (
      await f.database.query("SELECT count(*) n FROM billing_credit_grants WHERE tenant_id=$1", [
        tenant,
      ])
    ).rows[0].n,
  ).toBe("1");
});
it("replays source lines, records deltas, preserves unknowns and segregates currencies and shared allocations", async () => {
  const id = randomUUID();
  await f.database.query(
    "INSERT INTO meter_provider_attempts(id,root_id,parent_id,tenant_id,purpose,endpoint,account_scope,transport,started_at) VALUES($1,$1,$1,$2,'monitoring','dataforseo.live','fixture','node',now())",
    [id, tenant],
  );
  const line = {
    vendor: "dataforseo",
    account_scope: acct,
    attempt_id: id,
    bill_ref: "private_bill",
    line_ref: "one",
    evidence_ref: "private_storage",
    currency: "USD",
    category: "provider",
    incurred_at: "2026-11-01T00:00:00Z",
    amount: "1",
    evidence_class: "synthetic",
    source_hash: "e".repeat(64),
    sku: "dataforseo.live",
  };
  const save = (lines: unknown[]) => service.import(actor, { dryRun: false, lines });
  expect(await save([line])).toMatchObject({ newLines: 1 });
  expect(await save([line])).toMatchObject({ existing: 1 });
  await expect(save([{ ...line, amount: "2" }])).rejects.toMatchObject({ statusCode: 409 });
  await expect(save([{ ...line, account_scope: "wrong" }])).rejects.toMatchObject({
    statusCode: 400,
  });
  await expect(save([{ ...line, sku: "dataforseo.standard" }])).rejects.toMatchObject({
    statusCode: 400,
  });
  let r = await capture();
  expect(r.sources.attempts[0].state).toBe("PARTIAL");
  const corrects_id = r.sources.invoiceLines[0].id;
  await save([{ ...line, line_ref: "two", corrects_id, amount: "-0.1" }]);
  await expect(
    save([{ ...line, line_ref: "wrong", corrects_id, currency: "EUR" }]),
  ).rejects.toMatchObject({ statusCode: 400 });
  r = await capture();
  expect(r.sources.attempts[0].invoiced).toMatch(/^0\.90*$/);
  await save([{ ...line, line_ref: "foreign-currency", currency: "EUR" }]);
  expect((await capture()).sources.attempts[0]).toMatchObject({
    state: "REQUIRES_REVIEW",
    invoiced: null,
    difference: null,
  });
  await save([{ ...line, line_ref: "dispute", disputed: true, amount: "0" }]);
  expect((await capture()).sources.attempts[0].state).toBe("DISPUTED");
  const shared = {
    ...line,
    attempt_id: null,
    sku: null,
    line_ref: "shared",
    category: "storage",
    amount: "10",
    allocations: { [tenant]: "3", [other]: "4" },
  };
  await expect(save([{ ...shared, allocations: { [tenant]: "11" } }])).rejects.toMatchObject({
    statusCode: 400,
  });
  await save([shared]);
  await save([shared]);
  r = await capture();
  expect(r.sources.unallocatedByCurrency[0].amount).toMatch(/^3(\.0+)?$/);
  expect(JSON.stringify(r)).not.toContain(other);
  expect(r.sources.actualReconciledExpense).toBeNull();
  expect(JSON.stringify(r)).not.toMatch(/private_bill|private_storage/);
});
it("matches one sourced attempt, preserves unmatched and unknown retries and measures checkpoint drift", async () => {
  const id = randomUUID(),
    retry = randomUUID(),
    missing = randomUUID();
  for (const attempt of [id, retry, missing]) {
    await f.database.query(
      "INSERT INTO meter_provider_attempts(id,root_id,parent_id,tenant_id,purpose,endpoint,account_scope,transport,started_at) VALUES($1,$2,$2,$3,'monitoring','openrouter.chat','fixture','node','2026-11-12')",
      [attempt, id, tenant],
    );
  }
  for (const attempt of [id, retry]) {
    await f.database.query(
      "INSERT INTO meter_provider_outbox(attempt_id,scope_id,phase,outcome,evidence) VALUES($1,$2,'receipt','failed',$3)",
      [
        attempt,
        tenant,
        {
          returnedModel: "example-1",
          reportedUsd: "0.125",
          units: { native_search: attempt === retry ? null : 1 },
        },
      ],
    );
  }
  await f.runtime.query("SELECT savoir_meter_project(100)");
  const line = {
    vendor: "openrouter",
    account_scope: acct,
    attempt_id: id,
    bill_ref: "provider-bill",
    line_ref: "tool",
    evidence_ref: "source",
    currency: "USD",
    category: "provider",
    incurred_at: "2026-11-12T00:00:00Z",
    amount: "0.125",
    evidence_class: "synthetic",
    source_hash: "b".repeat(64),
    sku: "openrouter.chat",
    invoiced_model: "example-1",
    billing_unit: "native_search",
  };
  await service.import(actor, { dryRun: false, lines: [line] });
  const snapshot = await capture();
  const states = Object.fromEntries(
    snapshot.sources.attempts.map((a: { id: string; state: string }) => [a.id, a.state]),
  );
  expect(states).toMatchObject({ [id]: "MATCHED", [retry]: "UNMATCHED", [missing]: "UNKNOWN" });
  expect(snapshot.sources.actualReconciledExpense).toBeNull();
  // Inject historical drift in the fixture only; capture must report rather than repair it.
  await f.database.query("UPDATE monitoring_credits SET available=available+5 WHERE tenant_id=$1", [
    tenant,
  ]);
  const after = await capture();
  expect(after.comparison).toMatchObject({
    previousHash: snapshot.sourceHash,
    unexplainedUnits: "5",
  });
  expect((await capture()).id).toBe(after.id);
  await f.database.query("UPDATE monitoring_credits SET available=available-5 WHERE tenant_id=$1", [
    tenant,
  ]);
  const restored = await capture();
  expect(restored.sourceHash).toBe(snapshot.sourceHash);
  expect(restored.id).not.toBe(snapshot.id);
  await expect(
    service.checkpoint(actor, {
      ...scope,
      action: "export",
      expectedId: snapshot.id,
      expectedHash: snapshot.sourceHash,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  expect(restored.comparison).toMatchObject({
    previousHash: after.sourceHash,
    unexplainedUnits: "-5",
  });
  await service.import(actor, {
    dryRun: false,
    lines: [{ ...line, attempt_id: retry, line_ref: "unknown-unit-retry" }],
  });
  const unknownUnits = await capture();
  expect(unknownUnits.sources.attempts.find((a: { id: string }) => a.id === retry).state).toBe(
    "PARTIAL",
  );
});

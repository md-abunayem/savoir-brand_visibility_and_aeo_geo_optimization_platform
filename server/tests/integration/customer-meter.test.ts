import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, it, expect } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { BillingService } from "../../src/services/billing/billing.service.js";
import { StripeAdapter } from "../../src/services/billing/stripe.adapter.js";
import { seedMeterCatalog, catalogSource } from "../../src/scripts/seed-meter-catalog.js";
let f: Awaited<ReturnType<typeof createDatabaseFixture>>, billing: BillingService;
const owner = randomUUID(),
  other = randomUUID(),
  tenant = randomUUID(),
  foreign = randomUUID(),
  project = randomUUID(),
  otherProject = randomUUID();
beforeAll(async () => {
  f = await createDatabaseFixture();
  billing = new BillingService(f.runtime, new StripeAdapter());
  await f.database.query(
    "INSERT INTO users(id,name,email) VALUES($1,'Owner','owner@fixture.test'),($2,'Other','other@fixture.test')",
    [owner, other],
  );
  await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'Local'),($2,'Other')", [
    tenant,
    foreign,
  ]);
  await f.database.query(
    "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$3,'owner'),($1,$4,'viewer'),($2,$4,'owner')",
    [tenant, foreign, owner, other],
  );
  await f.database.query(
    "INSERT INTO projects(id,tenant_id,brand_name,domain) VALUES($1,$2,'Client A','a.test'),($3,$4,'Private B','b.test')",
    [project, tenant, otherProject, foreign],
  );
  await f.database.query(
    "INSERT INTO monitoring_credits(tenant_id,available,reserved,used) VALUES($1,0,1,2),($2,999,0,0)",
    [tenant, foreign],
  );
  await f.database.query(
    `INSERT INTO monitoring_runs(tenant_id,project_id,batch_key,item_key,request,status,completed_at)
 VALUES($1,$2,'x','waiting','{"engine":"openai"}','queued',NULL),($1,$2,'x','ok','{"engine":"openai"}','succeeded',now()),
 ($1,$2,'x','old','{}','refused',now()-interval '40 days'),($3,$4,'x','private','{}','processing',NULL)`,
    [tenant, project, foreign, otherProject],
  );
}, 120000);
afterAll(async () => {
  await f?.close();
}, 120000);
it("reads the pooled wallet, forecast, seats and outstanding jobs with owner RLS and no initialization", async () => {
  const view = await billing.customerUsage(tenant, owner);
  expect(view).toMatchObject({
    tenantId: tenant,
    subscription: null,
    planVersion: null,
    projects: 1,
    seats: 2,
    balance: { available: 0, reserved: 1, used: 2 },
    lowBalance: true,
    daysRemaining: 0,
    usage: [
      {
        project_id: project,
        project: "Client A",
        engine: "openai",
        used: 1,
        queued: 1,
        processing: 0,
      },
    ],
  });
  expect(await billing.customerUsage(tenant, owner)).toMatchObject({ balance: view.balance });
  expect(
    (await f.database.query("SELECT count(*)::int AS n FROM tenant_subscriptions")).rows[0].n,
  ).toBe(0);
  await expect(billing.customerUsage(foreign, owner)).rejects.toMatchObject({ statusCode: 404 });
  await expect(billing.customerUsage(tenant, other)).rejects.toMatchObject({ statusCode: 404 });
  expect(JSON.stringify(view)).not.toMatch(/Private B|stripe_customer_id|cost_assumptions/);
});
it("keeps drafts, archived approvals and deleted snapshots out of the public projection", async () => {
  await seedMeterCatalog(f.database, await readFile(catalogSource, "utf8"));
  const { rows } = await f.database.query(
    "SELECT id FROM meter_plan_versions ORDER BY family_slug",
  );
  expect(rows).toHaveLength(24);
  expect(await billing.publicPlans()).toEqual([]);
  await f.database.query(
    "INSERT INTO meter_plan_decisions(version_id,decision,actor,reason,calculation) VALUES($1,'approved',$2,'test approval','{}'),($1,'archived',$2,'test archive','{}')",
    [rows[0].id, owner],
  );
  await f.database.query("DELETE FROM meter_plan_versions WHERE id=$1", [rows[1].id]);
  expect(await billing.publicPlans()).toEqual([]);
  // Exercise the future publication filter only in a rolled-back transaction on this disposable database.
  const client = await f.database.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "ALTER TABLE meter_plan_versions DROP CONSTRAINT meter_plan_versions_status_check, DROP CONSTRAINT meter_plan_versions_public_visibility_check",
    );
    await client.query(
      `INSERT INTO meter_plan_versions SELECT (jsonb_populate_record(null::meter_plan_versions,
     to_jsonb(v)||jsonb_build_object('id',gen_random_uuid(),'version',2,'previous_version',1,'status','published','public_visibility',true))).*
     FROM meter_plan_versions v WHERE v.id=$1`,
      [rows[2].id],
    );
    expect((await client.query("SELECT * FROM savoir_meter_public_plans()")).rows).toEqual([]);
    await client.query(
      `INSERT INTO meter_plan_decisions(version_id,decision,actor,reason,calculation)
     SELECT id,'approved',$1,'fixture approval','{}' FROM meter_plan_versions WHERE version=2`,
      [owner],
    );
    await client.query("SET LOCAL ROLE savoir_runtime");
    const published = await client.query("SELECT * FROM savoir_meter_public_plans()");
    expect(published.rows).toHaveLength(1);
    expect(published.rows[0]).toMatchObject({ version: 2, currency: "USD" });
    expect(published.rows[0]).not.toHaveProperty("cost_assumptions");
    await client.query("RESET ROLE");
    await client.query(
      `INSERT INTO meter_plan_decisions(version_id,decision,actor,reason,calculation)
     SELECT id,'archived',$1,'fixture archive','{}' FROM meter_plan_versions WHERE version=2`,
      [owner],
    );
    expect((await client.query("SELECT * FROM savoir_meter_public_plans()")).rows).toEqual([]);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
  await expect(
    f.runtime.query("SELECT cost_assumptions FROM meter_plan_versions"),
  ).rejects.toMatchObject({ code: "42501" });
});

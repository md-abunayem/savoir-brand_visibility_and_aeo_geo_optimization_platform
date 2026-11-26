import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  catalogSource,
  parseCatalog,
  seedMeterCatalog,
} from "../../src/scripts/seed-meter-catalog.js";
import { OperatorService } from "../../src/services/admin/operator.service.js";
import { createDatabaseFixture } from "./database-fixture.js";

let fixture: Awaited<ReturnType<typeof createDatabaseFixture>>;
let csv: string;
const moneyTables = [
  "tenant_subscriptions",
  "monitoring_credits",
  "crawl_credits",
  "monitoring_runs",
  "monitoring_events",
  "credit_ledger_entries",
  "billing_webhook_events",
  "billing_credit_grants",
];
async function legacyState() {
  return Promise.all(
    moneyTables.map(
      async (table) =>
        (
          await fixture.database.query(
            `SELECT to_jsonb(t) AS original FROM public.${table} t ORDER BY to_jsonb(t)::text`,
          )
        ).rows,
    ),
  );
}
beforeAll(async () => {
  csv = await readFile(catalogSource, "utf8");
  fixture = await createDatabaseFixture();
}, 120000);
afterAll(async () => {
  await fixture?.close();
}, 120000);

describe("private v4 catalog migration", () => {
  it("imports exact snapshots once, preserves billing and reverses only unused drafts", async () => {
    const { database, runtime } = fixture;
    const tenant = randomUUID();
    await database.query("INSERT INTO tenants(id,name) VALUES ($1,'Existing subscriber')", [
      tenant,
    ]);
    await database.query(
      "INSERT INTO tenant_subscriptions(tenant_id,plan_tier,stripe_subscription_id,monthly_credits) VALUES ($1,'growth','sub_fixture',8000)",
      [tenant],
    );
    await database.query(
      "INSERT INTO monitoring_credits(tenant_id,available,reserved,used) VALUES ($1,94,2,4)",
      [tenant],
    );
    await database.query("INSERT INTO crawl_credits(tenant_id,available,used) VALUES ($1,71,9)", [
      tenant,
    ]);
    await database.query(
      "INSERT INTO billing_webhook_events(event_id,event_type) VALUES ('evt_fixture','invoice.paid')",
    );
    await database.query(
      "INSERT INTO billing_credit_grants(reference_id,category,tenant_id) VALUES ('invoice:fixture','monitoring',$1)",
      [tenant],
    );
    const before = await legacyState();
    expect(() => parseCatalog(csv.replace("1,499", "1,498"))).toThrow(/manifest/);
    const runs = await Promise.all([
      seedMeterCatalog(database, csv),
      seedMeterCatalog(database, csv),
    ]);
    expect(runs.map((r) => r.inserted).sort()).toEqual([0, 24]);
    expect(await seedMeterCatalog(database, csv)).toEqual({ inserted: 0, verified: 24 });
    const service = new OperatorService(database);
    const versions = await service.listMeterPlanVersions();
    expect(versions).toHaveLength(24);
    expect(versions.filter((v) => v.segment === "individual_brand")).toHaveLength(13);
    expect(versions.filter((v) => v.segment === "agency_company")).toHaveLength(11);
    expect(versions.filter((v) => v.cadence === "monthly")).toHaveLength(22);
    const bySlug = new Map(versions.map((v) => [v.family_slug, v]));
    expect(bySlug.get("brand-free")).toMatchObject({
      cadence: "free_acquisition",
      price_usd: "0.00",
      source_row: { base_margin: null },
    });
    expect(bySlug.get("brand-5")).toMatchObject({ cadence: "one_time", price_usd: "5.00" });
    expect(bySlug.get("brand-49")).toMatchObject({
      cycles: 195,
      monitoring_credits: 7020,
      source_row: { base_cost: "12.04585", base_contribution: "34.89015" },
    });
    expect(bySlug.get("agency-49")).toMatchObject({ cycles: 150, monitoring_credits: 5400 });
    expect(bySlug.get("agency-1499").tier).toBe("$1,499");
    for (const { snapshot } of parseCatalog(csv)) {
      expect(bySlug.get(snapshot.family_slug)).toMatchObject({
        ...snapshot,
        price_usd: snapshot.price_usd.toFixed(2),
        status: "draft",
        public_visibility: false,
        stripe_price_id: null,
        customer_charge_enabled: false,
      });
    }
    expect(
      (
        await database.query(
          "SELECT id FROM operator_audit_logs WHERE action IN ('meter_plan_versions.insert','meter_plan_families.insert')",
        )
      ).rowCount,
    ).toBe(48);
    await expect(runtime.query("SELECT * FROM meter_plan_versions")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      runtime.query("INSERT INTO meter_plan_families VALUES ('brand-test','individual_brand')"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(database.query("UPDATE meter_plan_versions SET cycles=0")).rejects.toMatchObject({
      code: "23514",
    });
    await expect(
      database.query("DELETE FROM meter_plan_families WHERE slug='brand-49'"),
    ).rejects.toMatchObject({ code: "23503" });

    const id = bySlug.get("brand-49").id;
    await database.query(
      "CREATE TABLE fixture_quote (version_id uuid REFERENCES meter_plan_versions(id) ON DELETE RESTRICT)",
    );
    await database.query("INSERT INTO fixture_quote VALUES ($1)", [id]);
    await expect(
      database.query("DELETE FROM meter_plan_versions WHERE id=$1", [id]),
    ).rejects.toMatchObject({ code: "23503" });
    const down = await readFile("./drizzle/rollback/0056_meter_catalog.sql", "utf8");
    const downSimulator = await readFile("./drizzle/rollback/0057_meter_simulator.sql", "utf8");
    const downShadow = await readFile("./drizzle/rollback/0058_meter_observations.sql", "utf8");
    const downSandbox = await readFile("./drizzle/rollback/0060_stripe_test_ledger.sql", "utf8");
    const downPortal = await readFile("./drizzle/rollback/0059_customer_meter_reads.sql", "utf8");
    const downEvidence = await readFile(
      "./drizzle/rollback/0061_monitoring_settlement_evidence.sql",
      "utf8",
    );
    const downMemory = await readFile(
      "./drizzle/rollback/0062_memory_embedding_identity.sql",
      "utf8",
    );
    const downActionRemediation = await readFile(
      "./drizzle/rollback/0067_action_remediation.sql",
      "utf8",
    );
    await database.query(downActionRemediation);
    const downCitationVerification = await readFile(
      "./drizzle/rollback/0066_citation_verification.sql",
      "utf8",
    );
    await database.query(downCitationVerification);
    const downTechnicalVerification = await readFile(
      "./drizzle/rollback/0065_technical_verification.sql",
      "utf8",
    );
    await database.query(downTechnicalVerification);
    const downVerification = await readFile("./drizzle/rollback/0064_verification.sql", "utf8");
    await database.query(downVerification);
    const downRecon = await readFile("./drizzle/rollback/0063_meter_reconciliation.sql", "utf8");
    await database.query(downRecon);
    await database.query(downMemory);
    await database.query(downEvidence);
    await database.query(downSandbox);
    await database.query(downPortal);
    await database.query(downShadow);
    await database.query(downSimulator);
    const client = await database.connect();
    try {
      await expect(client.query(down)).rejects.toMatchObject({ code: "23503" });
      await client.query("ROLLBACK");
      expect(await service.listMeterPlanVersions(id)).toHaveLength(1);
      await client.query("DROP TABLE fixture_quote");
      await client.query(down);
    } finally {
      client.release();
    }
    expect(
      (await database.query("SELECT to_regclass('public.meter_plan_versions') AS catalog")).rows[0]
        .catalog,
    ).toBeNull();
    expect(
      (
        await database.query(
          "SELECT id FROM operator_audit_logs WHERE action='meter_plan_versions.delete'",
        )
      ).rowCount,
    ).toBe(24);
    await migrate(drizzle(database), { migrationsFolder: "./drizzle" });
    expect(await service.listMeterPlanVersions()).toHaveLength(0);
    expect(await seedMeterCatalog(database, csv)).toMatchObject({ inserted: 24 });
    expect(await legacyState()).toEqual(before);

    // An independently inserted first version with the same key must never be
    // silently adopted. Remove another unused draft to exercise partial-import rollback.
    await database.query(
      "DELETE FROM meter_plan_versions WHERE family_slug IN ('brand-49','brand-5')",
    );
    const saved = bySlug.get("brand-49");
    await database.query(
      "INSERT INTO meter_plan_versions SELECT * FROM jsonb_populate_record(NULL::meter_plan_versions,$1)",
      [JSON.stringify({ ...saved, id: randomUUID(), cycles: 196 })],
    );
    await expect(seedMeterCatalog(database, csv)).rejects.toThrow(/differs from v4/);
    expect(await service.listMeterPlanVersions()).toHaveLength(23);
    expect(
      (await database.query("SELECT cycles FROM meter_plan_versions WHERE family_slug='brand-49'"))
        .rows[0].cycles,
    ).toBe(196);
    const rollbackClient = await database.connect();
    try {
      await rollbackClient.query(downActionRemediation);
      await rollbackClient.query(downCitationVerification);
      await rollbackClient.query(downTechnicalVerification);
      await rollbackClient.query(downVerification);
      await rollbackClient.query(downRecon);
      await rollbackClient.query(downMemory);
      await rollbackClient.query(downEvidence);
      await rollbackClient.query(downSandbox);
      await rollbackClient.query(downPortal);
      await rollbackClient.query(downShadow);
      await rollbackClient.query(downSimulator);
      await expect(rollbackClient.query(down)).rejects.toThrow(/independent drafts/);
      await rollbackClient.query("ROLLBACK");
    } finally {
      rollbackClient.release();
    }
    expect(await legacyState()).toEqual(before);
  });
});

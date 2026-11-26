import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { beforeAll, afterAll, expect, it } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { catalogSource, seedMeterCatalog } from "../../src/scripts/seed-meter-catalog.js";
import { MeterCatalogService } from "../../src/services/meter/catalog.service.js";
import { benchmarkCard } from "../../src/services/meter/model.js";

let fixture: Awaited<ReturnType<typeof createDatabaseFixture>>,
  pool: Pool,
  service: MeterCatalogService;
const editor = randomUUID(),
  finance = randomUUID(),
  admin = randomUUID(),
  reader = randomUUID();
beforeAll(async () => {
  fixture = await createDatabaseFixture();
  await seedMeterCatalog(fixture.database, await readFile(catalogSource, "utf8"));
  // Simulate the non-bypass operator group on every connection.
  pool = new Pool({
    connectionString: fixture.database.options.connectionString,
    options: "-c role=savoir_operator",
  });
  service = new MeterCatalogService(pool);
  for (const [id, role] of [
    [editor, "catalog_editor"],
    [finance, "finance_approver"],
    [admin, "platform_admin"],
  ]) {
    await fixture.database.query("INSERT INTO users(id,name,email) VALUES($1,'Fixture',$2)", [
      id,
      id + "@example.test",
    ]);
    await fixture.database.query("INSERT INTO meter_permissions VALUES($1,$2)", [id, role]);
  }
}, 120000);
afterAll(async () => {
  await pool?.end();
  await fixture?.close();
}, 120000);
it("enforces private grants and returns only modeled, sanitized catalog data", async () => {
  await expect(service.workspace(reader)).rejects.toMatchObject({ statusCode: 403 });
  for (const table of [
    "meter_permissions",
    "meter_rate_cards",
    "meter_version_sources",
    "meter_plan_versions",
    "meter_plan_decisions",
  ])
    await expect(fixture.runtime.query("SELECT * FROM " + table)).rejects.toMatchObject({
      code: "42501",
    });
  await expect(
    pool.query("INSERT INTO meter_permissions VALUES($1,'finance_approver')", [editor]),
  ).rejects.toMatchObject({ code: "42501" });
  const w = await service.workspace(editor);
  expect(w.versions).toHaveLength(24);
  expect(w.cards[0].card).toEqual(benchmarkCard);
  await expect(
    service.preview({ ...w.versions[0].plan, label: "<script>alert(1)</script>" }),
  ).rejects.toMatchObject({
    statusCode: 400,
    message: "Invalid label. Check the field type, range and format.",
  });
  const rendered = JSON.stringify(w);
  for (const term of [
    "stripe_price_id",
    "source_sha256",
    "customer_charge_enabled",
    "password_hash",
    "database_principal",
  ])
    expect(rendered).not.toContain(term);
});
it("serializes competitive edits, recomputes, restricts references and retains immutable decisions", async () => {
  const w = await service.workspace(editor);
  const first = w.versions.find((v) => v.plan.slug === "brand-49")!;
  const plan = { ...first.plan, price: "49.01" };
  const input = {
    plan,
    previous: first.id,
    cloneFrom: null,
    expectedState: "draft",
    reason: "Evaluate alternative price",
  };
  await expect(service.save(finance, input)).rejects.toMatchObject({ statusCode: 403 });
  await expect(service.save(editor, { ...input, calculatedCost: "1" })).rejects.toThrow();
  const writes = await Promise.allSettled([
    service.save(editor, input),
    service.save(editor, input),
  ]);
  expect(writes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((r) => r.status === "rejected")).toMatchObject({
    reason: { statusCode: 409 },
  });
  const saved = (await service.workspace(editor)).versions.find(
    (v) => v.plan.slug === plan.slug && v.version === 2,
  )!;
  const snapshot = (
    await pool.query(
      "SELECT price_usd,cost_assumptions,public_visibility,stripe_price_id,customer_charge_enabled FROM meter_plan_versions WHERE id=$1",
      [saved.id],
    )
  ).rows[0];
  expect(snapshot).toMatchObject({
    price_usd: "49.01",
    public_visibility: false,
    stripe_price_id: null,
    customer_charge_enabled: false,
    cost_assumptions: { calculation: { base: { fee: "2.06436", contribution: "34.89979" } } },
  });
  const action = {
    id: saved.id,
    action: "approve",
    expectedState: "draft",
    reason: "Review modeled finance evidence",
  };
  await expect(service.decide(editor, action)).rejects.toMatchObject({ statusCode: 403 });
  await service.decide(finance, action);
  await expect(service.save(editor, { ...input, previous: saved.id })).rejects.toMatchObject({
    statusCode: 409,
  });
  await expect(
    service.decide(editor, { ...action, action: "delete", expectedState: "approved" }),
  ).rejects.toMatchObject({ statusCode: 409 });
  await service.decide(admin, { ...action, action: "archive", expectedState: "approved" });
  const after = await service.workspace(editor);
  expect(after.versions.find((v) => v.id === saved.id)?.state).toBe("archived");
  expect(after.versions.find((v) => v.id === first.id)?.plan.price).toBe("49.00");
  await expect(
    pool.query("DELETE FROM meter_plan_versions WHERE id=$1", [saved.id]),
  ).rejects.toMatchObject({ code: "23503" });
  await expect(
    pool.query("UPDATE meter_plan_decisions SET reason='changed'"),
  ).rejects.toMatchObject({ code: "42501" });
  expect(
    (
      await pool.query(
        "SELECT operator_id FROM operator_audit_logs WHERE details->'snapshot'->>'id'=$1",
        [saved.id],
      )
    ).rows[0].operator_id,
  ).toBe(editor);
  const clone = await service.save(editor, {
    ...input,
    previous: null,
    cloneFrom: saved.id,
    plan: { ...plan, slug: "brand-clone", infra: null },
  });
  await expect(service.decide(finance, { ...action, id: clone.id })).rejects.toMatchObject({
    statusCode: 422,
  });
  await service.decide(editor, { ...action, id: clone.id, action: "delete" });
  expect(
    (await pool.query("SELECT FROM meter_plan_versions WHERE id=$1", [clone.id])).rowCount,
  ).toBe(0);
});
it("pins historic rate versions and rejects stale or unauthorized rate edits", async () => {
  const input = {
    previous: 1,
    card: { ...benchmarkCard, serper: null },
    reason: "Investigate an unknown route fee",
  };
  await expect(service.saveRate(editor, input)).rejects.toMatchObject({ statusCode: 403 });
  for (const invalidRate of ["NaN", "-0.1", "1e6", "0.000000001", 0.1]) {
    await expect(
      pool.query(
        "INSERT INTO meter_rate_cards(version,card,actor,reason) VALUES(99,$1,'fixture','SQL boundary')",
        [JSON.stringify({ ...benchmarkCard, serper: invalidRate })],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  }
  const before = (await service.workspace(finance)).versions.find(
    (v) => v.plan.slug === "agency-299",
  )!;
  const writes = await Promise.allSettled([
    service.saveRate(finance, input),
    service.saveRate(finance, input),
  ]);
  expect(writes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect((await service.preview(before.plan)).base.contribution).toBe("216.2618");
  expect((await service.preview({ ...before.plan, rateVersion: 2 })).base.total).toBeNull();
  await expect(
    fixture.database.query("UPDATE meter_rate_cards SET reason='Rewrite'"),
  ).rejects.toMatchObject({ code: "23514" });
  const c = await fixture.database.connect();
  try {
    await expect(
      c.query(await readFile("./drizzle/rollback/0057_meter_simulator.sql", "utf8")),
    ).rejects.toThrow(/Preserve/);
    await c.query("ROLLBACK");
  } finally {
    c.release();
  }
});

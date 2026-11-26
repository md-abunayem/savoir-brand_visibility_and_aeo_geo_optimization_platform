import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { OperatorService } from "../../src/services/admin/operator.service.js";
let fixture: Awaited<ReturnType<typeof createDatabaseFixture>>;
let operatorPool: Pool;
let service: OperatorService;
const login = "op_test_" + randomUUID().replaceAll("-", "");
const actor = randomUUID(),
  tenant = randomUUID();
beforeAll(async () => {
  fixture = await createDatabaseFixture();
  const password = randomUUID();
  await fixture.database.query(
    `CREATE ROLE "${login}" LOGIN PASSWORD '${password}' NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB`,
  );
  await fixture.database.query(`GRANT savoir_operator TO "${login}"`);
  const url = new URL(String(fixture.database.options.connectionString));
  url.username = login;
  url.password = password;
  operatorPool = new Pool({ connectionString: url.toString() });
  service = new OperatorService(operatorPool);
  await fixture.database.query(
    "INSERT INTO public.tenants(id,name) VALUES($1,'Operator boundary test')",
    [tenant],
  );
}, 120000);
afterAll(async () => {
  await operatorPool?.end();
  if (fixture) {
    await fixture.database.query(`DROP ROLE IF EXISTS "${login}"`);
    await fixture.close();
  }
}, 120000);
describe("operator database boundary", () => {
  it("deduplicates an authorized compensation command in the disposable prototype", async () => {
    await fixture.database.query(
      await readFile(new URL("./fixtures/operator-command.sql", import.meta.url), "utf8"),
    );
    const target = randomUUID(),
      command = randomUUID();
    await fixture.database.query("INSERT INTO tenants(id,name) VALUES($1,'Replay fixture')", [
      target,
    ]);
    const sql =
      "SELECT adjustment_fixture.adjust($1,$2,$3,'monitoring',$4,'test adjustment',NULL) balance";
    const args = [actor, command, target, 7];
    await expect(fixture.runtime.query(sql, args)).rejects.toMatchObject({ code: "42501" });
    await expect(operatorPool.query(sql, [actor, command, target, -1])).rejects.toThrow();
    const results = await Promise.all([
      operatorPool.query(sql, args),
      operatorPool.query(sql, args),
    ]);
    expect(results.map((r) => r.rows[0].balance)).toEqual([7, 7]);
    await expect(operatorPool.query(sql, [actor, command, tenant, 7])).rejects.toThrow(
      "COMMAND_CONFLICT",
    );
    await expect(operatorPool.query(sql, [actor, command, target, 8])).rejects.toThrow(
      "COMMAND_CONFLICT",
    );
    const state = await fixture.database.query(
      `SELECT available,reserved,used,
      (SELECT count(*)::int FROM credit_ledger_entries WHERE tenant_id=$1) ledger,
      (SELECT count(*)::int FROM operator_audit_logs WHERE target_tenant_id=$1) audits
      FROM monitoring_credits WHERE tenant_id=$1`,
      [target],
    );
    expect(state.rows).toEqual([{ available: 7, reserved: 0, used: 0, ledger: 1, audits: 1 }]);
  });
  it("permits scoped reads and denies direct writes, private data and runtime invocation", async () => {
    expect((await service.searchTenants({ query: "Operator boundary test" })).tenants).toHaveLength(
      1,
    );
    await expect(
      operatorPool.query("UPDATE public.tenants SET status='paused' WHERE id=$1", [tenant]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      operatorPool.query("SELECT encrypted_payload FROM public.email_outbox"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      operatorPool.query("DELETE FROM public.operator_audit_logs"),
    ).rejects.toMatchObject({ code: "42501" });
    const permissions = await operatorPool.query(
      "SELECT pg_has_role(current_user, 'savoir_operator', 'member') AS is_operator, pg_has_role(current_user, 'savoir_runtime', 'member') AS is_runtime, EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member=pg_roles.oid AND m.roleid <> 'savoir_operator'::regrole) AS extra_membership FROM pg_roles WHERE rolname=current_user",
    );
    expect(permissions.rows[0]).toMatchObject({
      is_operator: true,
      is_runtime: false,
      extra_membership: false,
    });
    await expect(
      fixture.runtime.query(
        "SELECT public.savoir_operator_set_status($1,$2,'paused','test action',NULL)",
        [actor, tenant],
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("commits concurrent credit adjustments with matching ledger and audit entries", async () => {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        service.adjustCredits({
          operatorId: actor,
          targetTenantId: tenant,
          category: "monitoring",
          amount: 10,
          reason: "Test credit adjustment",
        }),
      ),
    );
    expect(
      (
        await fixture.database.query(
          "SELECT available FROM monitoring_credits WHERE tenant_id=$1",
          [tenant],
        )
      ).rows[0].available,
    ).toBe(50);
    expect(
      (
        await fixture.database.query(
          "SELECT * FROM credit_ledger_entries WHERE tenant_id=$1 AND entry_type='operator_adjustment'",
          [tenant],
        )
      ).rowCount,
    ).toBe(5);
    const audit = await fixture.database.query(
      "SELECT * FROM operator_audit_logs WHERE target_tenant_id=$1 AND action='credits.adjust'",
      [tenant],
    );
    expect(audit.rowCount).toBe(5);
    expect(audit.rows.every((row) => row.operator_id === actor)).toBe(true);
    await expect(
      service.adjustCredits({
        operatorId: actor,
        targetTenantId: tenant,
        category: "monitoring",
        amount: -51,
        reason: "Test excessive debit",
      }),
    ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
  });
  it("rolls back status, credit balance and ledger when audit insertion fails", async () => {
    await fixture.database.query(
      "CREATE FUNCTION public.test_reject_operator_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced audit failure'; END $$",
    );
    await fixture.database.query(
      "CREATE TRIGGER test_reject_operator_audit BEFORE INSERT ON public.operator_audit_logs FOR EACH ROW EXECUTE FUNCTION public.test_reject_operator_audit()",
    );
    try {
      await expect(
        service.updateTenantStatus({
          operatorId: actor,
          targetTenantId: tenant,
          status: "paused",
          reason: "Test status change",
        }),
      ).rejects.toThrow();
      await expect(
        service.adjustCredits({
          operatorId: actor,
          targetTenantId: tenant,
          category: "monitoring",
          amount: 10,
          reason: "Test rollback",
        }),
      ).rejects.toThrow();
      expect(
        (await fixture.database.query("SELECT status FROM tenants WHERE id=$1", [tenant])).rows[0]
          .status,
      ).toBe("active");
      expect(
        (
          await fixture.database.query(
            "SELECT available FROM monitoring_credits WHERE tenant_id=$1",
            [tenant],
          )
        ).rows[0].available,
      ).toBe(50);
      expect(
        (
          await fixture.database.query(
            "SELECT count(*)::int AS n FROM credit_ledger_entries WHERE tenant_id=$1",
            [tenant],
          )
        ).rows[0].n,
      ).toBe(5);
    } finally {
      await fixture.database.query(
        "DROP TRIGGER test_reject_operator_audit ON public.operator_audit_logs",
      );
      await fixture.database.query("DROP FUNCTION public.test_reject_operator_audit()");
    }
    await service.updateTenantStatus({
      operatorId: actor,
      targetTenantId: tenant,
      status: "paused",
      reason: "Test status change",
    });
    expect(
      (await fixture.database.query("SELECT status FROM tenants WHERE id=$1", [tenant])).rows[0]
        .status,
    ).toBe("paused");
  });
});

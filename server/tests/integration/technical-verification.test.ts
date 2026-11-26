// Real PostgreSQL authorization and persistence. Simulated provider settlement only.
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, it, expect } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { verificationConfig } from "../../src/services/verification/config.js";
import { VerificationService } from "../../src/services/verification/service.js";
import { TechnicalVerificationService } from "../../src/services/technical/browser-verification.service.js";
import { TechnicalAuditService } from "../../src/services/technical/technical-audit.service.js";
let f: Awaited<ReturnType<typeof createDatabaseFixture>>, service: TechnicalVerificationService;
const ctx = { tenantId: randomUUID(), userId: randomUUID() },
  other = { tenantId: randomUUID(), userId: randomUUID() };
const project = randomUUID(),
  otherProject = randomUUID();
const config = verificationConfig({
  NODE_ENV: "development",
  VERIFICATION_ENABLED: "true",
  VERIFICATION_DEV_FIXTURE: "true",
  VERIFICATION_CREDIT_BUDGET: "100",
  VERIFICATION_CREDIT_RESERVATION: "10",
  VERIFICATION_CONCURRENCY: "4",
});
beforeAll(async () => {
  f = await createDatabaseFixture();
  for (const [c, p] of [
    [ctx, project],
    [other, otherProject],
  ] as const) {
    await f.database.query("INSERT INTO users(id,email,name) VALUES($1,$2,'fixture')", [
      c.userId,
      c.userId + "@example.test",
    ]);
    await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'fixture')", [c.tenantId]);
    await f.database.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')",
      [c.tenantId, c.userId],
    );
    await f.database.query(
      "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'fixture','example.test','active')",
      [p, c.tenantId],
    );
  }
  service = new TechnicalVerificationService(
    f.runtime,
    config,
    new VerificationService(f.runtime, config),
  );
}, 120000);
afterAll(async () => {
  await f?.close();
}, 120000);
it("associates a finding, prevents duplicate active jobs, preserves scores and links re-verification", async () => {
  const { auditId } = await service.createDemos(ctx, project);
  const demos = await service.demos(ctx, project);
  expect(demos).toHaveLength(4);
  const issue = demos[0].id;
  const body = { idempotencyKey: randomUUID(), approveProviderCredits: true };
  const first = await service.submit(ctx, project, auditId, issue, body);
  expect(await service.submit(ctx, project, auditId, issue, body)).toEqual(first);
  await expect(
    service.submit(ctx, project, auditId, issue, { ...body, idempotencyKey: randomUUID() }),
  ).rejects.toMatchObject({ code: "VERIFICATION_ALREADY_RUNNING" });
  await expect(service.submit(other, otherProject, auditId, issue, body)).rejects.toMatchObject({
    statusCode: 404,
  });
  await expect(service.submit(ctx, otherProject, auditId, issue, body)).rejects.toMatchObject({
    statusCode: 404,
  });
  await expect(
    service.submit(ctx, project, auditId, issue, { ...body, approveProviderCredits: false }),
  ).rejects.toThrow();
  const attempt = await service.attempt(ctx, project, auditId, issue, first.id);
  expect(attempt.handoff).toMatchObject({
    tenantId: ctx.tenantId,
    projectId: project,
    auditId,
    findingId: issue,
    attemptId: first.id,
    uncertainty: "uncertain",
  });
  await service.cancel(ctx, project, auditId, issue, first.id);
  const next = await service.submit(ctx, project, auditId, issue, {
    ...body,
    idempotencyKey: randomUUID(),
    previousAttemptId: first.id,
    variant: "fixed",
  });
  expect((await service.attempt(ctx, project, auditId, issue, next.id)).previous_id).toBe(first.id);
  expect((await service.details(ctx, project, auditId, issue)).history).toHaveLength(2);
  expect(
    (await f.database.query("SELECT overall_score FROM technical_audits WHERE id=$1", [auditId]))
      .rows[0].overall_score,
  ).toBe(0);
  expect(
    await new TechnicalAuditService(f.runtime).forOwner(ctx).getLatestAudit(ctx.tenantId, project),
  ).toBeNull();
  await service.cancel(ctx, project, auditId, issue, next.id);
  const disabled = new TechnicalVerificationService(
    f.runtime,
    verificationConfig({}),
    new VerificationService(f.runtime, verificationConfig({})),
  );
  await expect(
    disabled.submit(ctx, project, auditId, issue, { ...body, idempotencyKey: randomUUID() }),
  ).rejects.toMatchObject({ code: "VERIFICATION_DISABLED" });
  const noBudget = { ...config, VERIFICATION_CREDIT_BUDGET: 0 };
  await expect(
    new TechnicalVerificationService(
      f.runtime,
      noBudget,
      new VerificationService(f.runtime, noBudget),
    ).submit(ctx, project, auditId, issue, { ...body, idempotencyKey: randomUUID() }),
  ).rejects.toMatchObject({ code: "VERIFICATION_BUDGET" });
});
it("refuses public customer targets even for a supported issue and exposes the eligibility reason", async () => {
  const audit = (
    await f.database.query(
      "INSERT INTO technical_audits(tenant_id,project_id,target_domain,status,overall_score) VALUES($1,$2,'https://example.test','completed',71) RETURNING id",
      [ctx.tenantId, project],
    )
  ).rows[0].id;
  const issue = (
    await f.database.query(
      "INSERT INTO technical_audit_issues(tenant_id,project_id,audit_id,category,severity,code,title,description,recommendation,affected_url) VALUES($1,$2,$3,'answer_structure','high','HEADING_H1_MISSING','Heading','Missing','Review','https://example.test/') RETURNING id",
      [ctx.tenantId, project, audit],
    )
  ).rows[0].id;
  expect((await service.details(ctx, project, audit, issue)).capability).toMatchObject({
    eligible: true,
    available: false,
    code: "CUSTOMER_EXECUTION_NOT_QUALIFIED",
    synthetic: false,
  });
  await expect(
    service.submit(ctx, project, audit, issue, {
      idempotencyKey: randomUUID(),
      approveProviderCredits: true,
    }),
  ).rejects.toMatchObject({ code: "CUSTOMER_EXECUTION_NOT_QUALIFIED" });
  expect(await service.summary(ctx, project, audit)).toMatchObject({
    eligible: 1,
    verified: 0,
    unverified: 1,
    active: 0,
  });
  expect(
    (await f.database.query("SELECT overall_score FROM technical_audits WHERE id=$1", [audit]))
      .rows[0].overall_score,
  ).toBe(71);
});

import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { withTenantClient, type TenantContext } from "../../db/tenant.js";
import { ApiError } from "../../utils/ApiError.js";
import { VerificationService } from "../verification/service.js";
import { fixtureEnabled, type VerificationConfig } from "../verification/config.js";
import {
  fixtureCode,
  issueScenario,
  type Scenario,
  type FixtureTarget,
} from "../verification/registry.js";

export const findingVerificationInput = z.strictObject({
  idempotencyKey: z.uuid(),
  approveProviderCredits: z.literal(true),
  previousAttemptId: z.uuid().optional(),
  variant: z.enum(["broken", "fixed"]).default("broken"),
});
type Finding = {
  id: string;
  audit_id: string;
  code: string;
  severity: string;
  title: string;
  affected_url: string | null;
  verification_fixture: Scenario | null;
  verification_demo: boolean;
};
const notFound = () =>
  new ApiError(404, "Technical finding not found", "VERIFICATION_FINDING_NOT_FOUND");
export class TechnicalVerificationService {
  constructor(
    private pool: Pool,
    private config: VerificationConfig,
    private verification: VerificationService,
  ) {}
  private scope<T>(context: TenantContext, project: string, fn: (db: PoolClient) => Promise<T>) {
    z.uuid().parse(project);
    return withTenantClient(this.pool, context, async (db) => {
      await db.query("SELECT set_config('app.verification_demo','true',true)");
      if (
        !(
          await db.query("SELECT 1 FROM projects WHERE id=$1 AND tenant_id=$2", [
            project,
            context.tenantId,
          ])
        ).rowCount
      )
        throw notFound();
      return fn(db);
    });
  }
  private async finding(
    db: PoolClient,
    tenant: string,
    project: string,
    audit: string,
    issue: string,
  ) {
    const row = (
      await db.query<Finding>(
        `SELECT i.id,i.audit_id,i.code,i.severity,i.title,i.affected_url,i.verification_fixture,a.verification_demo
      FROM technical_audit_issues i JOIN technical_audits a ON a.id=i.audit_id AND a.project_id=i.project_id AND a.tenant_id=i.tenant_id
      WHERE i.tenant_id=$1 AND i.project_id=$2 AND i.audit_id=$3 AND i.id=$4`,
        [tenant, project, z.uuid().parse(audit), z.uuid().parse(issue)],
      )
    ).rows[0];
    if (!row) throw notFound();
    return row;
  }
  private eligibility(row: Finding) {
    const scenario = issueScenario(row.code),
      synthetic = row.verification_demo;
    const permitted = synthetic && row.verification_fixture === scenario;
    const code = !scenario
      ? "VERIFICATION_UNSUPPORTED_ISSUE"
      : !permitted
        ? "CUSTOMER_EXECUTION_NOT_QUALIFIED"
        : !fixtureEnabled(this.config)
          ? "VERIFICATION_DISABLED"
          : "ELIGIBLE";
    return {
      canApprove: true,
      eligible: !!scenario,
      available: code === "ELIGIBLE",
      code,
      synthetic,
      scenario,
      explanation: !scenario
        ? "This finding has no registered browser check."
        : !permitted
          ? "Customer browser execution awaits independent network isolation and privacy qualification."
          : code === "VERIFICATION_DISABLED"
            ? "Development fixture execution is disabled."
            : "Server-owned synthetic fixture. Explicit provider credit approval is required.",
      priority:
        ({ critical: 100, high: 80, medium: 60, low: 40, info: 20 } as Record<string, number>)[
          row.severity
        ] ?? 0,
      selectionReason:
        "User-selected browser candidate, ordered by existing severity. Existing findings and scores retain their static analysis meaning.",
      reservation: this.config.VERIFICATION_CREDIT_RESERVATION,
    };
  }
  async details(ctx: TenantContext, project: string, audit: string, issue: string) {
    return this.scope(ctx, project, async (db) => {
      const finding = await this.finding(db, ctx.tenantId, project, audit, issue);
      const history = (
        await db.query(
          `SELECT id,status,created_at,completed_at,previous_id,objective_version FROM verification_runs
        WHERE tenant_id=$1 AND project_id=$2 AND technical_audit_id=$3 AND issue_id=$4 ORDER BY created_at DESC,id DESC LIMIT 50`,
          [ctx.tenantId, project, audit, issue],
        )
      ).rows;
      return { finding, capability: this.eligibility(finding), history };
    });
  }
  async summary(ctx: TenantContext, project: string, audit: string) {
    return this.scope(ctx, project, async (db) => {
      if (
        !(
          await db.query(
            "SELECT 1 FROM technical_audits WHERE tenant_id=$1 AND project_id=$2 AND id=$3",
            [ctx.tenantId, project, z.uuid().parse(audit)],
          )
        ).rowCount
      )
        throw notFound();
      const rows = (
        await db.query(
          `SELECT i.*,v.status AS verification_status FROM technical_audit_issues i
        LEFT JOIN LATERAL(SELECT status FROM verification_runs v WHERE v.tenant_id=i.tenant_id AND v.project_id=i.project_id AND v.issue_id=i.id AND v.technical_audit_id=i.audit_id ORDER BY created_at DESC,id DESC LIMIT 1)v ON true
        WHERE i.tenant_id=$1 AND i.project_id=$2 AND i.audit_id=$3`,
          [ctx.tenantId, project, z.uuid().parse(audit)],
        )
      ).rows;
      const eligible = rows.filter((r) => issueScenario(r.code));
      return {
        eligible: eligible.length,
        verified: eligible.filter((r) => r.verification_status === "verified").length,
        confirmed: eligible.filter((r) => r.verification_status === "issue_detected").length,
        unverified: eligible.filter((r) => !r.verification_status).length,
        inconclusive: eligible.filter((r) => r.verification_status === "inconclusive").length,
        active: eligible.filter((r) => ["queued", "running"].includes(r.verification_status))
          .length,
      };
    });
  }
  async submit(ctx: TenantContext, project: string, audit: string, issue: string, input: unknown) {
    const req = findingVerificationInput.parse(input);
    const data = await this.details(ctx, project, audit, issue);
    if (!data.capability.available)
      throw new ApiError(409, data.capability.explanation, data.capability.code);
    const target = ("savoir:fixture/" +
      data.capability.scenario +
      "-" +
      req.variant +
      "-v1") as FixtureTarget;
    const id = await this.verification.submit(
      ctx,
      project,
      {
        target,
        idempotencyKey: req.idempotencyKey,
        approveProviderCredits: true,
        issueId: issue,
        previousAttemptId: req.previousAttemptId,
      },
      audit,
    );
    return { id };
  }
  private async associated(
    ctx: TenantContext,
    project: string,
    audit: string,
    issue: string,
    id: string,
  ) {
    await this.scope(ctx, project, async (db) => {
      await this.finding(db, ctx.tenantId, project, audit, issue);
      if (
        !(
          await db.query(
            "SELECT 1 FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND technical_audit_id=$3 AND issue_id=$4 AND id=$5",
            [ctx.tenantId, project, audit, issue, z.uuid().parse(id)],
          )
        ).rowCount
      )
        throw notFound();
    });
  }
  async attempt(ctx: TenantContext, project: string, audit: string, issue: string, id: string) {
    await this.associated(ctx, project, audit, issue, id);
    const attempt = await this.verification.get(ctx, project, id);
    return {
      ...attempt,
      handoff: {
        tenantId: ctx.tenantId,
        projectId: project,
        auditId: audit,
        findingId: issue,
        attemptId: id,
        objectiveId: attempt.objective_version.replace(/-v\d+$/, ""),
        objectiveVersion: attempt.objective_version,
        synthetic: attempt.target.startsWith("savoir:fixture/"),
        expected: attempt.expected,
        observed: attempt.result?.observed ?? "unknown",
        classification: attempt.status,
        evidenceRef: attempt.evidenceRef,
        nextAction: attempt.result?.nextAction ?? "await_verification",
        uncertainty: attempt.result?.confidence ?? "uncertain",
        previousAttemptId: attempt.previous_id,
      },
    };
  }
  async cancel(ctx: TenantContext, project: string, audit: string, issue: string, id: string) {
    await this.associated(ctx, project, audit, issue, id);
    return this.verification.cancel(ctx, project, id);
  }
  async evidence(ctx: TenantContext, project: string, audit: string, issue: string, id: string) {
    await this.associated(ctx, project, audit, issue, id);
    return this.verification.readEvidence(ctx, project, id);
  }
  demonstrationCapability() {
    return {
      available: fixtureEnabled(this.config),
      explanation: fixtureEnabled(this.config)
        ? "Synthetic development fixtures are enabled."
        : "Synthetic execution is available only in an explicitly enabled development environment.",
    };
  }
  async demos(ctx: TenantContext, project: string) {
    return this.scope(
      ctx,
      project,
      async (db) =>
        (
          await db.query(
            `SELECT i.id,i.audit_id,i.title,i.code FROM technical_audit_issues i JOIN technical_audits a ON a.id=i.audit_id
      WHERE i.tenant_id=$1 AND i.project_id=$2 AND a.verification_demo ORDER BY i.created_at,i.id`,
            [ctx.tenantId, project],
          )
        ).rows,
    );
  }
  async createDemos(ctx: TenantContext, project: string) {
    if (!fixtureEnabled(this.config))
      throw new ApiError(503, "Development fixtures disabled", "VERIFICATION_DISABLED");
    return this.scope(ctx, project, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,765))", [project]);
      const old = (
        await db.query(
          "SELECT id FROM technical_audits WHERE tenant_id=$1 AND project_id=$2 AND verification_demo",
          [ctx.tenantId, project],
        )
      ).rows[0];
      if (old) return { auditId: old.id };
      const audit = (
        await db.query(
          "INSERT INTO technical_audits(tenant_id,project_id,target_domain,status,verification_demo) VALUES($1,$2,'savoir:synthetic-fixtures','completed',true) RETURNING id",
          [ctx.tenantId, project],
        )
      ).rows[0].id;
      for (const scenario of Object.keys(fixtureCode) as Scenario[]) {
        await db.query(
          `INSERT INTO technical_audit_issues(tenant_id,project_id,audit_id,category,severity,code,title,description,recommendation,affected_url,verification_fixture)
          VALUES($1,$2,$3,'answer_structure','medium',$4,$5,'Synthetic development candidate. No customer data or browser result.','Review the controlled fixture and approve an independent browser check.',$6,$7)`,
          [
            ctx.tenantId,
            project,
            audit,
            fixtureCode[scenario],
            "Synthetic " + scenario + " finding",
            "savoir:fixture/" + scenario + "-broken-v1",
            scenario,
          ],
        );
      }
      return { auditId: audit };
    });
  }
}

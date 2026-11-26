import { citationLinkSchema, type CitationLink } from "./citation-contract.js";
import { registeredObjective } from "./registry.js";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { withTenantClient, type TenantContext } from "../../db/tenant.js";
import { ApiError } from "../../utils/ApiError.js";
import { fixtureEnabled, type VerificationConfig } from "./config.js";
import { requestSchema, type Request, type VerificationAttempt, emptyResult } from "./contract.js";
import type { verificationEvidenceStore } from "./evidence.js";

const missing = () => new ApiError(404, "Verification resource not found", "NOT_FOUND");
export class VerificationService {
  constructor(
    private pool: Pool,
    private config: VerificationConfig,
    private evidence?: ReturnType<typeof verificationEvidenceStore>,
    private providerName = "kane",
  ) {}
  private scoped<T>(context: TenantContext, project: string, fn: (db: PoolClient) => Promise<T>) {
    z.uuid().parse(project);
    return withTenantClient(this.pool, context, async (db) => {
      await db.query(
        "SELECT set_config('app.verification_demo','true',true),set_config('app.citation_demo','true',true),set_config('app.remediation_demo','true',true)",
      );
      if (
        !(
          await db.query("SELECT 1 FROM projects WHERE tenant_id=$1 AND id=$2", [
            context.tenantId,
            project,
          ])
        ).rowCount
      )
        throw missing();
      return fn(db);
    });
  }
  submit(
    context: TenantContext,
    project: string,
    input: Request,
    technicalAuditId?: string,
    citation?: CitationLink,
    remediation?: { actionId: string; revisionId: string },
  ): Promise<string> {
    const req = requestSchema.parse(input);
    const spec = registeredObjective(req.target)!;
    const link = citation ? citationLinkSchema.parse(citation) : null;
    if (link && (technicalAuditId || req.issueId))
      throw new ApiError(400, "Incompatible verification provenance", "VERIFICATION_CONFLICT");
    const citationId = link?.kind === "citation" ? link.id : null;
    const demoId = link?.kind === "demo" ? link.id : null;
    return this.scoped(context, project, async (db) => {
      // All project submissions for this tenant share one admission lock.
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,764))", [context.tenantId]);
      const scope = [context.tenantId, project];
      const previous = (
        await db.query(
          "SELECT id,target,issue_id,previous_id,technical_audit_id,citation_id,citation_demo_id,citation_context,fixture_revision_id,remediation_action_id FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND request_key=$3",
          [...scope, req.idempotencyKey],
        )
      ).rows[0];
      if (previous) {
        if (
          previous.target !== req.target ||
          previous.fixture_revision_id !== (remediation?.revisionId ?? null) ||
          previous.remediation_action_id !== (remediation?.actionId ?? null) ||
          previous.citation_id !== citationId ||
          previous.citation_demo_id !== demoId ||
          JSON.stringify(
            previous.citation_context
              ? citationLinkSchema.shape.context.parse(previous.citation_context)
              : null,
          ) !== JSON.stringify(link?.context ?? null) ||
          previous.technical_audit_id !== (technicalAuditId ?? null) ||
          previous.issue_id !== (req.issueId ?? null) ||
          previous.previous_id !== (req.previousAttemptId ?? null)
        )
          throw new ApiError(409, "Conflicting verification request", "VERIFICATION_CONFLICT");
        return previous.id;
      }
      if (link?.kind === "citation")
        throw new ApiError(
          409,
          "Customer citation execution is not qualified",
          "CUSTOMER_EXECUTION_NOT_QUALIFIED",
        );
      if (!fixtureEnabled(this.config))
        throw new ApiError(503, "Verification provider disabled", "VERIFICATION_DISABLED");
      if (
        req.previousAttemptId &&
        !(
          await db.query(
            "SELECT id FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND id=$3 AND issue_id IS NOT DISTINCT FROM $4::uuid AND completed_at IS NOT NULL AND objective_version=$5 AND technical_audit_id IS NOT DISTINCT FROM $6::uuid AND citation_id IS NOT DISTINCT FROM $7::uuid AND citation_demo_id IS NOT DISTINCT FROM $8::uuid",
            [
              ...scope,
              req.previousAttemptId,
              req.issueId ?? null,
              spec.version,
              technicalAuditId ?? null,
              citationId,
              demoId,
            ],
          )
        ).rowCount
      )
        throw missing();
      if (
        req.issueId &&
        (
          await db.query(
            "SELECT 1 FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND issue_id=$3 AND status IN ('queued','running')",
            [...scope, req.issueId],
          )
        ).rowCount
      )
        throw new ApiError(409, "Verification already running", "VERIFICATION_ALREADY_RUNNING");
      if (
        link &&
        (
          await db.query(
            "SELECT 1 FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND citation_id IS NOT DISTINCT FROM $3::uuid AND citation_demo_id IS NOT DISTINCT FROM $4::uuid AND status IN ('queued','running')",
            [...scope, citationId, demoId],
          )
        ).rowCount
      )
        throw new ApiError(409, "Verification already running", "VERIFICATION_ALREADY_RUNNING");
      const usage = (
        await db.query(
          `SELECT coalesce(sum(coalesce(credits,reserved)),0) + $2::numeric <= $3::numeric AS within_budget,
        count(*) FILTER(WHERE status IN ('queued','running')) active,
        count(*) FILTER(WHERE started_at IS NOT NULL AND completed_at IS NOT NULL AND credits IS NULL) uncertain
        FROM verification_runs WHERE tenant_id=$1`,
          [
            context.tenantId,
            this.config.VERIFICATION_CREDIT_RESERVATION,
            this.config.VERIFICATION_CREDIT_BUDGET,
          ],
        )
      ).rows[0];
      if (Number(usage.uncertain) || !usage.within_budget)
        throw new ApiError(429, "Verification credit budget unavailable", "VERIFICATION_BUDGET");
      if (Number(usage.active) >= this.config.VERIFICATION_CONCURRENCY)
        throw new ApiError(429, "Verification capacity reached", "VERIFICATION_CAPACITY");
      const inserted = await db.query(
        `INSERT INTO verification_runs(tenant_id,project_id,user_id,request_key,target,objective_version,issue_id,previous_id,status,reserved,provider,objective_text,expected,technical_audit_id,citation_id,citation_demo_id,citation_context,remediation_action_id,fixture_revision_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,'queued',$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
        [
          ...scope,
          context.userId,
          req.idempotencyKey,
          req.target,
          spec.version,
          req.issueId ?? null,
          req.previousAttemptId ?? null,
          this.config.VERIFICATION_CREDIT_RESERVATION,
          this.providerName,
          spec.text,
          spec.expected,
          technicalAuditId ? z.uuid().parse(technicalAuditId) : null,
          citationId,
          demoId,
          link?.context ?? null,
          remediation ? z.uuid().parse(remediation.actionId) : null,
          remediation ? z.uuid().parse(remediation.revisionId) : null,
        ],
      );
      return inserted.rows[0].id;
    });
  }
  get(context: TenantContext, project: string, id: string) {
    return this.scoped(context, project, async (db) => {
      const row = (
        await db.query<VerificationAttempt>(
          `SELECT id,fixture_revision_id,remediation_action_id,evidence_until,issue_id,previous_id,citation_id,citation_demo_id,citation_context,provider,target,objective_version,objective_text AS objective,expected,status,created_at,started_at,completed_at,progress,
        credits,reserved,cancel_requested,result,evidence_hash IS NOT NULL AND evidence_until>now() AS evidence_available
        FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND id=$3`,
          [context.tenantId, project, z.uuid().parse(id)],
        )
      ).rows[0];
      if (!row) throw missing();
      const result =
        row.result?.citation && !row.evidence_available
          ? {
              ...row.result,
              citation: {
                ...row.result.citation,
                evidence: null,
                uncertainty: "uncertain" as const,
                nextAction: "reverify_after_approval",
                explanation:
                  "The evidence retention window has ended. Re-verify after approval to review source evidence.",
                analysis: {
                  ...row.result.citation.analysis,
                  quote: "",
                  status: "evidence_unavailable",
                },
              },
            }
          : row.result;
      return {
        ...row,
        result,
        evidenceRef: row.evidence_available ? id : null,
      };
    });
  }
  cancel(context: TenantContext, project: string, id: string) {
    return this.scoped(context, project, async (db) => {
      const filter = [context.tenantId, project, z.uuid().parse(id)];
      const row = (
        await db.query(
          "SELECT status FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND id=$3 FOR UPDATE",
          filter,
        )
      ).rows[0];
      if (!row) throw missing();
      if (row.status === "queued")
        await db.query(
          "UPDATE verification_runs SET status='cancelled',credits=0,completed_at=now(),result=$4 WHERE tenant_id=$1 AND project_id=$2 AND id=$3",
          [...filter, { ...emptyResult("cancelled", "cancelled_before_start"), credits: 0 }],
        );
      if (row.status === "running")
        await db.query(
          "UPDATE verification_runs SET cancel_requested=true WHERE tenant_id=$1 AND project_id=$2 AND id=$3",
          filter,
        );
    });
  }
  async readEvidence(context: TenantContext, project: string, id: string) {
    const hash = await this.scoped(context, project, async (db) => {
      const row = (
        await db.query(
          "SELECT evidence_hash FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND id=$3 AND evidence_until>now()",
          [context.tenantId, project, z.uuid().parse(id)],
        )
      ).rows[0];
      if (!row?.evidence_hash) throw missing();
      return String(row.evidence_hash);
    });
    if (!this.evidence)
      throw new ApiError(503, "Verification evidence unavailable", "EVIDENCE_UNAVAILABLE");
    return this.evidence.get(context.tenantId, project, id, hash);
  }
}

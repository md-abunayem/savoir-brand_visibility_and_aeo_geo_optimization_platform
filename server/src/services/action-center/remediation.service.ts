import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { withTenantClient, type TenantContext } from "../../db/tenant.js";
import { ApiError } from "../../utils/ApiError.js";
import { fixtureEnabled, type VerificationConfig } from "../verification/config.js";
import { VerificationService } from "../verification/service.js";
import type { VerificationAttempt, Request } from "../verification/contract.js";
import { TechnicalVerificationService } from "../technical/browser-verification.service.js";
import { CitationVerificationService } from "../analytics/citation-verification.service.js";
import {
  baselineRevision,
  applyOperation,
  revisionHash,
  revisionDocumentSchema,
} from "../verification/fixture-revision.js";
import type { CitationLink } from "../verification/citation-contract.js";
import { withShadow } from "../meter/observation.js";
import {
  linkInput,
  proposalInput,
  decisionInput,
  applyInput,
  reverifyInput,
  rollbackInput,
  remediationEligibility,
  validateAgentOutput,
  type VerificationSource,
} from "./remediation-contract.js";
import type { RemediationAgent } from "./remediation-agent.js";
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value) ?? "null";
}
const conflict = (message: string) => new ApiError(409, message, "REMEDIATION_CONFLICT");
type Found = {
  attempt: VerificationAttempt & { evidenceRef: string | null };
  source: VerificationSource;
  synthetic: boolean;
  handoff: unknown;
};
type Cycle = {
  action_id: string;
  tenant_id: string;
  project_id: string;
  initial_attempt_id: string;
  current_attempt_id: string;
  baseline_revision_id: string | null;
  current_revision_id: string | null;
  state: string;
  iterations: number;
  iteration_limit: number;
  dispatch_key: string | null;
  dispatch_revision_id: string | null;
};
export class ActionRemediationService {
  constructor(
    private pool: Pool,
    private config: VerificationConfig,
    private verification: VerificationService,
    private technical: TechnicalVerificationService,
    private citations: CitationVerificationService,
    private agent?: RemediationAgent,
    private limit = 2,
    private modelCallBudget = 2,
  ) {
    if (
      !Number.isInteger(modelCallBudget) ||
      modelCallBudget < 0 ||
      modelCallBudget > 100 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 3
    )
      throw new Error("invalid_remediation_limit");
  }
  private scope<T>(ctx: TenantContext, project: string, fn: (db: PoolClient) => Promise<T>) {
    z.uuid().parse(project);
    return withTenantClient(this.pool, ctx, async (db) => {
      await db.query(
        "SELECT set_config('app.remediation_demo','true',true),set_config('app.verification_demo','true',true),set_config('app.citation_demo','true',true)",
      );
      if (
        !(
          await db.query("SELECT 1 FROM projects WHERE id=$1 AND tenant_id=$2", [
            project,
            ctx.tenantId,
          ])
        ).rowCount
      )
        throw new ApiError(404, "Project not found");
      return fn(db);
    });
  }
  private async cycle(db: PoolClient, ctx: TenantContext, project: string, action: string) {
    const row = (
      await db.query<Cycle>(
        "SELECT * FROM action_remediations WHERE action_id=$1 AND tenant_id=$2 AND project_id=$3 FOR UPDATE",
        [z.uuid().parse(action), ctx.tenantId, project],
      )
    ).rows[0];
    if (!row)
      throw new ApiError(404, "Verification-linked action not found", "REMEDIATION_NOT_FOUND");
    return row;
  }
  private async event(
    db: PoolClient,
    ctx: TenantContext,
    project: string,
    action: string,
    event: string,
    refs: { proposal?: string; revision?: string; attempt?: string } = {},
  ) {
    await db.query(
      "INSERT INTO action_remediation_events(tenant_id,project_id,action_id,actor_id,event,proposal_id,revision_id,attempt_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        ctx.tenantId,
        project,
        action,
        ctx.userId,
        event,
        refs.proposal ?? null,
        refs.revision ?? null,
        refs.attempt ?? null,
      ],
    );
  }
  private async finding(ctx: TenantContext, project: string, id: string): Promise<Found> {
    const row = await this.scope(
      ctx,
      project,
      async (db) =>
        (
          await db.query(
            "SELECT v.*,a.verification_demo FROM verification_runs v LEFT JOIN technical_audits a ON a.id=v.technical_audit_id WHERE v.id=$1 AND v.tenant_id=$2 AND v.project_id=$3",
            [z.uuid().parse(id), ctx.tenantId, project],
          )
        ).rows[0],
    );
    if (!row) throw new ApiError(404, "Verification finding not found");
    if (row.technical_audit_id && row.issue_id) {
      const attempt = await this.technical.attempt(
        ctx,
        project,
        row.technical_audit_id,
        row.issue_id,
        id,
      );
      return {
        attempt,
        source: { kind: "technical", findingId: row.issue_id, auditId: row.technical_audit_id },
        synthetic: row.verification_demo === true,
        handoff: attempt.handoff,
      };
    }
    if (row.citation_id || row.citation_demo_id) {
      const attempt = await this.citations.attempt(
        ctx,
        project,
        row.citation_demo_id ? "demos" : "records",
        row.citation_demo_id ?? row.citation_id,
        id,
      );
      return {
        attempt,
        synthetic: !!row.citation_demo_id,
        handoff: attempt.handoff,
        source: row.citation_demo_id
          ? { kind: "citation_demo", citationDemoId: row.citation_demo_id }
          : {
              kind: "citation",
              citationId: row.citation_id,
              answerId: attempt.handoff.answerId,
              runId: attempt.handoff.runId,
            },
      };
    }
    throw conflict("This attempt has no technical or citation provenance");
  }
  private async requireEvidence(ctx: TenantContext, project: string, found: Found) {
    if (!found.attempt.evidenceRef) throw conflict("Current validated evidence is required");
    const manifest = await this.verification.readEvidence(ctx, project, found.attempt.id);
    if (!manifest || manifest.screenshots < 1) throw conflict("A validated screenshot is required");
    return manifest;
  }
  async candidates(ctx: TenantContext, project: string, includeSynthetic = false) {
    if (includeSynthetic && !fixtureEnabled(this.config))
      throw conflict("Development demonstrations disabled");
    return this.scope(
      ctx,
      project,
      async (db) =>
        (
          await db.query(
            `SELECT v.id,v.status,v.objective_version,v.completed_at,
  (v.citation_demo_id IS NOT NULL OR coalesce(a.verification_demo,false)) AS synthetic
  FROM verification_runs v LEFT JOIN technical_audits a ON a.id=v.technical_audit_id
  WHERE v.tenant_id=$1 AND v.project_id=$2 AND (v.technical_audit_id IS NOT NULL OR v.citation_id IS NOT NULL OR v.citation_demo_id IS NOT NULL)
  AND ($3 OR (v.citation_demo_id IS NULL AND NOT coalesce(a.verification_demo,false))) ORDER BY v.created_at DESC,v.id DESC LIMIT 50`,
            [ctx.tenantId, project, includeSynthetic],
          )
        ).rows,
    );
  }
  async link(ctx: TenantContext, project: string, input: unknown) {
    const req = linkInput.parse(input),
      found = await this.finding(ctx, project, req.attemptId);
    if (found.synthetic && (!req.includeSynthetic || !fixtureEnabled(this.config)))
      throw conflict("Explicit development demonstration selection required");
    const source = found.source,
      sourceId =
        source.kind === "technical"
          ? source.findingId
          : source.kind === "citation"
            ? source.citationId
            : source.citationDemoId,
      module = source.kind === "technical" ? "M8" : "M6";
    return this.scope(ctx, project, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,767))", [
        project + ":" + module + ":" + sourceId,
      ]);
      const existing = (
        await db.query(
          "SELECT action_id FROM action_verification_links WHERE attempt_id=$1 AND tenant_id=$2 AND project_id=$3",
          [req.attemptId, ctx.tenantId, project],
        )
      ).rows[0];
      if (existing) return { actionId: existing.action_id };
      let action = (
        await db.query(
          "SELECT id FROM action_items WHERE tenant_id=$1 AND project_id=$2 AND source_module=$3 AND source_id=$4 AND verification_demo=$5 ORDER BY created_at,id LIMIT 1 FOR UPDATE",
          [ctx.tenantId, project, module, sourceId, found.synthetic],
        )
      ).rows[0]?.id;
      if (!action && source.kind === "citation") {
        action = (
          await db.query(
            "SELECT a.id FROM action_items a JOIN citations c ON a.dedup_key='M6:broken_citation:'||c.url WHERE c.id=$1 AND c.tenant_id=$2 AND c.project_id=$3 AND a.tenant_id=c.tenant_id AND a.project_id=c.project_id AND a.source_module='M6' AND a.source_id IS NULL AND NOT a.verification_demo ORDER BY a.created_at,a.id LIMIT 1 FOR UPDATE OF a",
            [source.citationId, ctx.tenantId, project],
          )
        ).rows[0]?.id;
      }
      if (!action)
        action = (
          await db.query(
            `INSERT INTO action_items(tenant_id,project_id,title,description,category,source_module,source_id,dedup_key,status,priority_score,impact,confidence,effort,verification_demo)
   VALUES($1,$2,$3,'Review the linked browser evidence. Existing static scores remain unchanged.',$4,$5,$6,$7,'todo',0,5,0,'M',$8) RETURNING id`,
            [
              ctx.tenantId,
              project,
              found.synthetic ? "Synthetic verification remediation" : "Verification finding",
              source.kind === "technical" ? "technical" : "citation",
              module,
              sourceId,
              "verification:" + module + ":" + sourceId,
              found.synthetic,
            ],
          )
        ).rows[0].id;
      await db.query(
        "INSERT INTO action_verification_links(tenant_id,project_id,action_id,attempt_id,source_kind,finding_id,audit_id,citation_id,citation_demo_id,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          ctx.tenantId,
          project,
          action,
          req.attemptId,
          source.kind,
          source.kind === "technical" ? source.findingId : null,
          source.kind === "technical" ? source.auditId : null,
          source.kind === "citation" ? source.citationId : null,
          source.kind === "citation_demo" ? source.citationDemoId : null,
          ctx.userId,
        ],
      );
      const eligibility = remediationEligibility(found.attempt),
        document = found.synthetic ? baselineRevision(found.attempt.target) : null;
      let revision: string | null = null;
      if (
        !(await db.query("SELECT 1 FROM action_remediations WHERE action_id=$1", [action])).rowCount
      ) {
        if (document)
          revision = (
            await db.query(
              "INSERT INTO action_target_revisions(tenant_id,project_id,action_id,body,content_hash,actor_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
              [ctx.tenantId, project, action, document, revisionHash(document), ctx.userId],
            )
          ).rows[0].id;
        const state =
          eligibility.kind === "provider_error"
            ? "provider_error"
            : document && eligibility.canPropose
              ? "awaiting_proposal"
              : "manual_review";
        await db.query(
          "INSERT INTO action_remediations(action_id,tenant_id,project_id,initial_attempt_id,current_attempt_id,baseline_revision_id,current_revision_id,state,iteration_limit) VALUES($1,$2,$3,$4,$4,$5,$5,$6,$7)",
          [action, ctx.tenantId, project, req.attemptId, revision, state, this.limit],
        );
      }
      await this.event(db, ctx, project, action, "finding_received", { attempt: req.attemptId });
      await this.event(
        db,
        ctx,
        project,
        action,
        eligibility.kind === "confirmed"
          ? "browser_failure"
          : eligibility.kind === "provider_error"
            ? "browser_provider_error"
            : eligibility.kind === "successful"
              ? "browser_check_passed"
              : "browser_review_required",
        { attempt: req.attemptId },
      );
      return { actionId: action };
    });
  }
  private async fresh(db: PoolClient, attempt: string) {
    if (
      !(
        await db.query(
          "SELECT 1 FROM verification_runs WHERE id=$1 AND evidence_hash IS NOT NULL AND evidence_until>clock_timestamp()",
          [attempt],
        )
      ).rowCount
    )
      throw conflict("Evidence expired before this transition");
  }
  private async snapshot(ctx: TenantContext, project: string, action: string) {
    return this.scope(ctx, project, async (db) => {
      const cycle = await this.cycle(db, ctx, project, action);
      const revisions = (
        await db.query(
          "SELECT id,parent_id,body,content_hash,actor_id,created_at FROM action_target_revisions WHERE action_id=$1 ORDER BY created_at,id",
          [action],
        )
      ).rows;
      const proposals = (
        await db.query(
          "SELECT q.*,public.savoir_remediation_usage(q.id) AS model_usage,v.evidence_hash IS NOT NULL AND v.evidence_until>now() AS evidence_available FROM action_remediation_proposals q JOIN verification_runs v ON v.id=q.attempt_id WHERE q.action_id=$1 ORDER BY q.created_at DESC,q.id DESC LIMIT 20",
          [action],
        )
      ).rows;
      const events = (
        await db.query(
          "SELECT * FROM action_remediation_events WHERE action_id=$1 ORDER BY created_at,id LIMIT 100",
          [action],
        )
      ).rows;
      const links = (
        await db.query(
          "SELECT l.attempt_id,l.source_kind,l.created_at,v.status,v.expected,v.result->>'observed' AS observed,v.result->>'reason' AS reason,v.credits,v.fixture_revision_id FROM action_verification_links l JOIN verification_runs v ON v.id=l.attempt_id WHERE l.action_id=$1 ORDER BY l.created_at DESC,l.attempt_id DESC LIMIT 50",
          [action],
        )
      ).rows;
      return { cycle, revisions, proposals, events, links };
    });
  }
  async details(ctx: TenantContext, project: string, action: string) {
    let data = await this.snapshot(ctx, project, action);
    const found = await this.finding(ctx, project, data.cycle.current_attempt_id);
    if (["reverification_queued", "reverification_running"].includes(data.cycle.state)) {
      await this.evaluate(ctx, project, action, found);
      data = await this.snapshot(ctx, project, action);
    }
    return {
      ...data,
      context: {
        source: found.source,
        synthetic: found.synthetic,
        handoff: found.handoff,
        objectiveId: found.attempt.objective_version.replace(/-v\d+$/, ""),
        objectiveVersion: found.attempt.objective_version,
        expected: found.attempt.expected,
        observed: found.attempt.result?.observed ?? "unknown",
        status: found.attempt.status,
        reason: found.attempt.result?.reason,
        progress: found.attempt.progress,
        credits: found.attempt.credits,
        evidenceRef: found.attempt.evidenceRef,
        evidenceUntil: found.attempt.evidence_until,
        uncertainty: found.attempt.result?.confidence ?? "uncertain",
        previousAttemptId: found.attempt.previous_id,
      },
      proposals: data.proposals.map((p) => {
        const decision = p.evidence_available ? p.decision : null;
        const base = data.revisions.find((r) => r.id === p.revision_id);
        const after =
          decision && base && decision.operation !== "manual_review"
            ? applyOperation(base.body, decision.operation)
            : null;
        return {
          ...p,
          decision,
          evidenceUnavailable: !p.evidence_available,
          changeSet: after
            ? {
                before: base!.body,
                after,
                fromHash: base!.content_hash,
                toHash: revisionHash(after),
                rollbackRevisionId: data.cycle.baseline_revision_id,
                expectedResult: found.attempt.expected,
              }
            : null,
        };
      }),
      eligibility: remediationEligibility(found.attempt),
      capability: {
        canApprove: true,
        developmentEnabled: fixtureEnabled(this.config),
        modelAvailable: !!this.agent,
        modelApprovalRequired: true,
        liveAcceptance: "pending",
        reservation: this.config.VERIFICATION_CREDIT_RESERVATION,
      },
    };
  }
  async propose(ctx: TenantContext, project: string, action: string, input: unknown) {
    const req = proposalInput.parse(input);
    if (!fixtureEnabled(this.config) || !this.agent)
      throw new ApiError(503, "Development remediation agent unavailable", "REMEDIATION_DISABLED");
    if (this.agent.mode === "simulated" && process.env.NODE_ENV !== "test")
      throw conflict("Simulated model responses are test-only");
    const data = await this.snapshot(ctx, project, action),
      found = await this.finding(ctx, project, data.cycle.current_attempt_id);
    if (!found.synthetic || !remediationEligibility(found.attempt).canPropose)
      throw conflict("A confirmed isolated demonstration finding is required");
    await this.requireEvidence(ctx, project, found);
    const revision = data.revisions.find((r) => r.id === data.cycle.current_revision_id);
    if (!revision) throw conflict("Registered target revision required");
    const document = revisionDocumentSchema.parse(revision.body);
    const agentInput = {
      source: found.source,
      verification: found.handoff,
      classification: found.attempt.result,
      document,
      evidenceRef: found.attempt.id,
      objective: found.attempt.objective,
      expected: found.attempt.expected,
      history: data.proposals.map((p) => ({
        status: p.status,
        decision: p.evidence_available ? p.decision : null,
      })),
      limits: { syntheticOnly: true, policyChanges: false },
    };
    const inputHash = createHash("sha256").update(canonical(agentInput)).digest("hex");
    const started = await this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      const existing = (
        await db.query(
          "SELECT * FROM action_remediation_proposals WHERE tenant_id=$1 AND project_id=$2 AND request_key=$3",
          [ctx.tenantId, project, req.idempotencyKey],
        )
      ).rows[0];
      if (existing) {
        if (existing.action_id !== action)
          throw conflict("Idempotency key belongs to another action");
        return { id: existing.id, reused: true };
      }
      if (
        !["awaiting_proposal", "correction_unsuccessful", "rejected"].includes(c.state) ||
        c.current_revision_id !== revision.id ||
        c.current_attempt_id !== found.attempt.id ||
        c.iterations >= c.iteration_limit
      )
        throw conflict("Proposal is stale, busy or iteration limit reached");
      // Durable admission before the one model call. An interrupted generating row is never automatically replayed.
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,768))", [ctx.tenantId]);
      const used = (
        await db.query(
          "SELECT count(*)::int AS calls FROM action_remediation_proposals WHERE tenant_id=$1",
          [ctx.tenantId],
        )
      ).rows[0].calls;
      if (used >= this.modelCallBudget)
        throw new ApiError(
          429,
          "Remediation model admission budget unavailable",
          "REMEDIATION_MODEL_BUDGET",
        );
      await this.fresh(db, found.attempt.id);
      const id = randomUUID();
      await db.query(
        "INSERT INTO action_remediation_proposals(id,tenant_id,project_id,action_id,request_key,attempt_id,revision_id,status,mode,actor_id,input_hash,input_refs) VALUES($1,$2,$3,$4,$5,$6,$7,'generating',$8,$9,$10,$11)",
        [
          id,
          ctx.tenantId,
          project,
          action,
          req.idempotencyKey,
          found.attempt.id,
          revision.id,
          this.agent!.mode,
          ctx.userId,
          inputHash,
          {
            attemptId: found.attempt.id,
            revisionId: revision.id,
            priorProposalIds: data.proposals.map((p) => p.id),
            priorProposalStates: data.proposals.map((p) => ({
              id: p.id,
              status: p.status,
              included: !!(p.evidence_available && p.decision),
            })),
          },
        ],
      );
      await db.query(
        "UPDATE action_remediations SET state='proposal_generating',iterations=iterations+1 WHERE action_id=$1",
        [action],
      );
      await this.event(db, ctx, project, action, "model_execution_approved", {
        proposal: id,
        attempt: found.attempt.id,
      });
      return { id, reused: false };
    });
    if (started.reused) return { proposalId: started.id, reused: true };
    try {
      const raw = await withShadow(
        this.pool,
        {
          tenantId: ctx.tenantId,
          purpose: "action_remediation",
          rootId: started.id,
          parentId: found.attempt.id,
        },
        () => this.agent!.propose(agentInput, AbortSignal.timeout(20000)),
      );
      const decision = validateAgentOutput(raw, document, found.attempt.id);
      await this.requireEvidence(ctx, project, await this.finding(ctx, project, found.attempt.id));
      await this.scope(ctx, project, async (db) => {
        const c = await this.cycle(db, ctx, project, action);
        if (
          c.state !== "proposal_generating" ||
          c.current_revision_id !== revision.id ||
          c.current_attempt_id !== found.attempt.id
        )
          throw conflict("Proposal context changed");
        await db.query(
          "UPDATE action_remediation_proposals SET status='awaiting_approval',decision=$2 WHERE id=$1 AND status='generating'",
          [started.id, decision],
        );
        await db.query(
          "UPDATE action_remediations SET state='awaiting_approval' WHERE action_id=$1",
          [action],
        );
        await this.event(db, ctx, project, action, "proposal_generated", {
          proposal: started.id,
          revision: revision.id,
          attempt: found.attempt.id,
        });
      });
      return { proposalId: started.id };
    } catch {
      await this.scope(ctx, project, async (db) => {
        await this.cycle(db, ctx, project, action);
        await db.query(
          "UPDATE action_remediation_proposals SET status='error' WHERE id=$1 AND status='generating'",
          [started.id],
        );
        await db.query(
          "UPDATE action_remediations SET state='manual_review' WHERE action_id=$1 AND state='proposal_generating'",
          [action],
        );
        await this.event(db, ctx, project, action, "proposal_failed_request_manual_review", {
          proposal: started.id,
        });
      });
      throw new ApiError(
        502,
        "Model failed or returned an invalid evidence-backed proposal. No automatic retry.",
        "REMEDIATION_MODEL_FAILED",
      );
    }
  }
  async decide(ctx: TenantContext, project: string, action: string, input: unknown) {
    const req = decisionInput.parse(input),
      data = await this.snapshot(ctx, project, action);
    if (req.decision === "approve")
      await this.requireEvidence(
        ctx,
        project,
        await this.finding(ctx, project, data.cycle.current_attempt_id),
      );
    return this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      const p = (
        await db.query("SELECT * FROM action_remediation_proposals WHERE id=$1 AND action_id=$2", [
          req.proposalId,
          action,
        ])
      ).rows[0];
      if (req.decision === "approve") await this.fresh(db, c.current_attempt_id);
      const status = req.decision === "approve" ? "approved" : "rejected";
      if (p?.status === status && p.revision_id === req.revisionId) return { status };
      if (
        !p ||
        p.status !== "awaiting_approval" ||
        c.state !== "awaiting_approval" ||
        p.revision_id !== req.revisionId ||
        c.current_revision_id !== req.revisionId ||
        c.current_attempt_id !== p.attempt_id
      )
        throw conflict("Stale proposal approval");
      await db.query(
        "UPDATE action_remediation_proposals SET status=$2,approved_by=$3,decided_at=now() WHERE id=$1",
        [p.id, status, ctx.userId],
      );
      await db.query("UPDATE action_remediations SET state=$2 WHERE action_id=$1", [
        action,
        status,
      ]);
      await this.event(db, ctx, project, action, "proposal_" + status, {
        proposal: p.id,
        revision: req.revisionId,
      });
      return { status };
    });
  }
  async apply(ctx: TenantContext, project: string, action: string, input: unknown) {
    if (!fixtureEnabled(this.config)) throw conflict("Development correction disabled");
    const req = applyInput.parse(input),
      data = await this.snapshot(ctx, project, action);
    await this.requireEvidence(
      ctx,
      project,
      await this.finding(ctx, project, data.cycle.current_attempt_id),
    );
    return this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action),
        p = (
          await db.query(
            "SELECT * FROM action_remediation_proposals WHERE id=$1 AND action_id=$2",
            [req.proposalId, action],
          )
        ).rows[0];
      if (p?.status === "applied" && p.revision_id === req.revisionId) {
        const applied = (
          await db.query(
            "SELECT id FROM action_target_revisions WHERE action_id=$1 AND parent_id=$2 ORDER BY created_at,id LIMIT 1",
            [action, req.revisionId],
          )
        ).rows[0];
        return { revisionId: applied?.id ?? c.current_revision_id, reused: true };
      }
      if (
        !p ||
        p.status !== "approved" ||
        !p.approved_by ||
        c.state !== "approved" ||
        p.revision_id !== req.revisionId ||
        c.current_revision_id !== req.revisionId ||
        p.attempt_id !== c.current_attempt_id
      )
        throw conflict("Exact approved proposal and current target revision required");
      const old = (
        await db.query("SELECT body FROM action_target_revisions WHERE id=$1 AND action_id=$2", [
          req.revisionId,
          action,
        ])
      ).rows[0];
      const decision = validateAgentOutput(
        p.decision,
        revisionDocumentSchema.parse(old.body),
        p.attempt_id,
      );
      await this.fresh(db, c.current_attempt_id);
      if (decision.operation === "manual_review")
        throw conflict("This proposal requires manual review and permits no correction");
      const body = applyOperation(old.body, decision.operation);
      const id = (
        await db.query(
          "INSERT INTO action_target_revisions(tenant_id,project_id,action_id,parent_id,body,content_hash,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [ctx.tenantId, project, action, req.revisionId, body, revisionHash(body), ctx.userId],
        )
      ).rows[0].id;
      await db.query("UPDATE action_remediation_proposals SET status='applied' WHERE id=$1", [
        p.id,
      ]);
      await db.query(
        "UPDATE action_remediations SET current_revision_id=$2,state='awaiting_reverification_approval',dispatch_key=NULL,dispatch_revision_id=NULL WHERE action_id=$1",
        [action, id],
      );
      await this.event(db, ctx, project, action, "correction_applied", {
        proposal: p.id,
        revision: id,
        attempt: p.attempt_id,
      });
      return { revisionId: id, before: old.body, after: body };
    });
  }
  async reverify(ctx: TenantContext, project: string, action: string, input: unknown) {
    const req = reverifyInput.parse(input);
    if (!fixtureEnabled(this.config)) throw conflict("Development verification disabled");
    const data = await this.snapshot(ctx, project, action);
    const found = await this.finding(ctx, project, data.cycle.current_attempt_id);
    const initial = await this.finding(ctx, project, data.cycle.initial_attempt_id);
    if (
      !found.synthetic ||
      found.attempt.objective !== initial.attempt.objective ||
      found.attempt.expected !== initial.attempt.expected ||
      found.attempt.target !== initial.attempt.target
    )
      throw conflict("Verification policy changed");
    const prepared = await this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      if (
        ["reverification_queued", "reverification_running", "verified_resolution"].includes(
          c.state,
        ) &&
        c.dispatch_key === req.idempotencyKey &&
        c.dispatch_revision_id === req.revisionId
      )
        return { existing: c.current_attempt_id };
      if (
        c.state !== "awaiting_reverification_approval" ||
        c.current_revision_id !== req.revisionId ||
        c.current_attempt_id !== found.attempt.id ||
        (c.dispatch_key && c.dispatch_key !== req.idempotencyKey)
      )
        throw conflict("Stale or conflicting re-verification request");
      await db.query(
        "UPDATE action_remediations SET dispatch_key=$2,dispatch_revision_id=$3 WHERE action_id=$1",
        [action, req.idempotencyKey, req.revisionId],
      );
      return { existing: null };
    });
    if (prepared.existing) return { id: prepared.existing };
    const revision = data.revisions.find((r) => r.id === req.revisionId);
    if (!revision) throw conflict("Revision unavailable");
    const a = found.attempt;
    const source = found.source;
    let citation: CitationLink | undefined;
    if (source.kind === "citation_demo") {
      if (!a.citation_context) throw conflict("Explicit claim association required");
      citation = {
        kind: "demo",
        id: source.citationDemoId,
        context: {
          ...a.citation_context,
          claim: revision.body.claim,
          claimVersion: "corrected",
          semanticApproved: false,
        },
      };
    }
    const request: Request = {
      target: a.target as Request["target"],
      idempotencyKey: req.idempotencyKey,
      approveProviderCredits: true,
      previousAttemptId: a.id,
      ...(source.kind === "technical" ? { issueId: source.findingId } : {}),
    };
    const id = await this.verification.submit(
      ctx,
      project,
      request,
      source.kind === "technical" ? source.auditId : undefined,
      citation,
      { actionId: action, revisionId: req.revisionId },
    );
    const cancelled = await this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      if (c.dispatch_key !== req.idempotencyKey || c.current_revision_id !== req.revisionId)
        throw conflict("Dispatch context changed");
      if (c.current_attempt_id === id) return c.state === "cancelled";
      await db.query(
        "INSERT INTO action_verification_links(tenant_id,project_id,action_id,attempt_id,source_kind,finding_id,audit_id,citation_id,citation_demo_id,actor_id) SELECT tenant_id,project_id,action_id,$2,source_kind,finding_id,audit_id,citation_id,citation_demo_id,$3 FROM action_verification_links WHERE attempt_id=$1 ON CONFLICT DO NOTHING",
        [a.id, id, ctx.userId],
      );
      if (c.state === "cancelled") {
        await db.query("UPDATE action_remediations SET current_attempt_id=$2 WHERE action_id=$1", [
          action,
          id,
        ]);
        await this.event(db, ctx, project, action, "reverification_cancelled_during_dispatch", {
          revision: req.revisionId,
          attempt: id,
        });
        return true;
      }
      if (c.state !== "awaiting_reverification_approval")
        throw conflict("Re-verification state changed during dispatch");
      await db.query(
        "UPDATE action_remediations SET current_attempt_id=$2,state='reverification_queued' WHERE action_id=$1",
        [action, id],
      );
      await this.event(db, ctx, project, action, "reverification_queued", {
        revision: req.revisionId,
        attempt: id,
      });
      return false;
    });
    if (cancelled) await this.verification.cancel(ctx, project, id);
    return { id };
  }
  private async evaluate(ctx: TenantContext, project: string, action: string, found: Found) {
    const a = found.attempt;
    if (a.status === "queued") return;
    let validEvidence = false;
    if (a.status === "verified" && a.evidenceRef) {
      try {
        await this.requireEvidence(ctx, project, found);
        validEvidence = true;
      } catch {
        /* Unavailable evidence never resolves. */
      }
    }
    await this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      if (
        c.current_attempt_id !== a.id ||
        !["reverification_queued", "reverification_running"].includes(c.state)
      )
        return;
      const revision = (
        await db.query("SELECT content_hash FROM action_target_revisions WHERE id=$1", [
          c.current_revision_id,
        ])
      ).rows[0];
      const initial = (
        await db.query(
          "SELECT objective_text AS objective,expected,objective_version,target FROM verification_runs WHERE id=$1 AND tenant_id=$2 AND project_id=$3",
          [c.initial_attempt_id, ctx.tenantId, project],
        )
      ).rows[0];
      const proof =
        found.synthetic &&
        validEvidence &&
        a.result?.testedRevision?.id === c.current_revision_id &&
        a.result.testedRevision.hash === revision?.content_hash &&
        a.fixture_revision_id === c.current_revision_id &&
        a.remediation_action_id === action &&
        a.objective === initial.objective &&
        a.expected === initial.expected &&
        a.objective_version === initial.objective_version &&
        a.target === initial.target &&
        a.previous_id !== null &&
        (!a.result.citation ||
          (a.result.citation.integrity === "verified" &&
            a.result.citation.claimSupport === "supported"));
      const state =
        a.status === "running"
          ? "reverification_running"
          : proof
            ? "verified_resolution"
            : a.status === "issue_detected"
              ? "correction_unsuccessful"
              : ["provider_error", "timed_out", "budget_exceeded"].includes(a.status)
                ? "provider_error"
                : a.status === "cancelled"
                  ? "cancelled"
                  : "inconclusive";
      if (c.state === state) return;
      await db.query("UPDATE action_remediations SET state=$2 WHERE action_id=$1", [action, state]);
      if (proof)
        await db.query(
          "UPDATE action_items SET status='done',resolution_method='browser_verified',verification_status='verified',verification_notes='Registered synthetic correction verified with current evidence.',verified_at=now(),updated_at=now() WHERE id=$1 AND tenant_id=$2 AND project_id=$3 AND verification_demo",
          [action, ctx.tenantId, project],
        );
      await this.event(db, ctx, project, action, state, {
        revision: c.current_revision_id ?? undefined,
        attempt: a.id,
      });
    });
  }
  async rollback(ctx: TenantContext, project: string, action: string, input: unknown) {
    const req = rollbackInput.parse(input);
    if (!fixtureEnabled(this.config)) throw conflict("Development rollback disabled");
    return this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      if (c.state === "rolled_back") {
        const r = (
          await db.query(
            "SELECT parent_id FROM action_target_revisions WHERE id=$1 AND action_id=$2",
            [c.current_revision_id, action],
          )
        ).rows[0];
        if (req.revisionId === c.current_revision_id || req.revisionId === r?.parent_id)
          return { revisionId: c.current_revision_id };
      }
      if (
        c.current_revision_id !== req.revisionId ||
        ![
          "awaiting_reverification_approval",
          "correction_unsuccessful",
          "inconclusive",
          "provider_error",
          "verified_resolution",
          "cancelled",
        ].includes(c.state)
      )
        throw conflict("Rollback is stale or a verification is active");
      const active = (
        await db.query(
          "SELECT 1 FROM verification_runs WHERE remediation_action_id=$1 AND status IN ('queued','running')",
          [action],
        )
      ).rowCount;
      if (active) throw conflict("Cancel the active verification before rollback");
      const current = (
          await db.query("SELECT * FROM action_target_revisions WHERE id=$1", [
            c.current_revision_id,
          ])
        ).rows[0],
        baseline = (
          await db.query("SELECT * FROM action_target_revisions WHERE id=$1", [
            c.baseline_revision_id,
          ])
        ).rows[0];
      if (!current || !baseline) throw conflict("No controlled revision");
      const id = (
        await db.query(
          "INSERT INTO action_target_revisions(tenant_id,project_id,action_id,parent_id,body,content_hash,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [
            ctx.tenantId,
            project,
            action,
            current.id,
            baseline.body,
            baseline.content_hash,
            ctx.userId,
          ],
        )
      ).rows[0].id;
      await db.query(
        "UPDATE action_remediations SET current_revision_id=$2,state='rolled_back',dispatch_key=NULL,dispatch_revision_id=NULL WHERE action_id=$1",
        [action, id],
      );
      await db.query(
        "UPDATE action_items SET status='todo',resolution_method='manual',verification_status='pending',verification_notes=NULL,verified_at=NULL WHERE id=$1 AND verification_demo",
        [action],
      );
      await this.event(db, ctx, project, action, "rolled_back", { revision: id });
      return { revisionId: id, before: current.body, after: baseline.body };
    });
  }
  async cancel(ctx: TenantContext, project: string, action: string) {
    const data = await this.snapshot(ctx, project, action);
    if (data.cycle.state === "cancelled") return { status: "cancelled" };
    if (data.cycle.state === "verified_resolution")
      throw conflict("Use rollback to reverse a verified synthetic correction");
    await this.verification.cancel(ctx, project, data.cycle.current_attempt_id);
    return this.scope(ctx, project, async (db) => {
      const c = await this.cycle(db, ctx, project, action);
      if (c.current_attempt_id !== data.cycle.current_attempt_id)
        throw conflict("Cancellation is stale");
      await db.query(
        "UPDATE action_remediation_proposals SET status='cancelled' WHERE action_id=$1 AND status IN ('generating','awaiting_approval','approved')",
        [action],
      );
      await db.query("UPDATE action_remediations SET state='cancelled' WHERE action_id=$1", [
        action,
      ]);
      await this.event(db, ctx, project, action, "cancelled", { attempt: c.current_attempt_id });
      return { status: "cancelled" };
    });
  }
  async evidence(ctx: TenantContext, project: string, action: string, attempt: string) {
    await this.scope(ctx, project, async (db) => {
      await this.cycle(db, ctx, project, action);
      if (
        !(
          await db.query(
            "SELECT 1 FROM action_verification_links WHERE action_id=$1 AND attempt_id=$2",
            [action, z.uuid().parse(attempt)],
          )
        ).rowCount
      )
        throw new ApiError(404, "Evidence not found");
    });
    return this.verification.readEvidence(ctx, project, attempt);
  }
  async export(ctx: TenantContext, project: string, action: string) {
    const data = await this.details(ctx, project, action);
    return {
      format: "savoir-remediation-v1",
      liveAcceptance: "pending",
      synthetic: data.context.synthetic,
      context: data.context,
      cycle: data.cycle,
      revisions: data.revisions,
      proposals: await Promise.all(
        data.proposals.map(async (p) => {
          let modelInput: unknown = null;
          if (!p.evidenceUnavailable) {
            const f = await this.finding(ctx, project, p.attempt_id);
            const r = data.revisions.find((r) => r.id === p.revision_id);
            const states = p.input_refs.priorProposalStates as {
              id: string;
              status: string;
              included: boolean;
            }[];
            const prior = states.map((state) => ({
              state,
              proposal: data.proposals.find((q) => q.id === state.id),
            }));
            if (r && prior.every((v) => !v.state.included || v.proposal?.decision)) {
              const candidate = {
                source: f.source,
                verification: f.handoff,
                classification: f.attempt.result,
                document: revisionDocumentSchema.parse(r.body),
                evidenceRef: f.attempt.id,
                objective: f.attempt.objective,
                expected: f.attempt.expected,
                history: prior.map((v) => ({
                  status: v.state.status,
                  decision: v.state.included ? v.proposal!.decision : null,
                })),
                limits: { syntheticOnly: true, policyChanges: false },
              };
              if (createHash("sha256").update(canonical(candidate)).digest("hex") === p.input_hash)
                modelInput = candidate;
            }
          }
          return {
            ...p,
            modelInput,
            modelInputAvailability: modelInput
              ? "reconstructed_hash_verified"
              : "unavailable_or_expired",
          };
        }),
      ),
      events: data.events,
      attempts: await Promise.all(
        data.links.map(async (l) => {
          const f = await this.finding(ctx, project, l.attempt_id);
          return {
            id: l.attempt_id,
            status: f.attempt.status,
            objective: f.attempt.objective,
            expected: f.attempt.expected,
            result: f.attempt.result
              ? {
                  observed: f.attempt.result.observed,
                  reason: f.attempt.result.reason,
                  testedRevision: f.attempt.result.testedRevision,
                  resultCode: f.attempt.result.resultCode,
                }
              : null,
            evidenceRef: f.attempt.evidenceRef,
            evidenceUntil: f.attempt.evidence_until,
            credits: f.attempt.credits,
          };
        }),
      ),
    };
  }
}

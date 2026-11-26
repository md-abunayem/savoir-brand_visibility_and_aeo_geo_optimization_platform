import { validateRevision, type FixtureRevision } from "./fixture-revision.js";
import { citationContextSchema, citationDimensions } from "./citation-contract.js";
import { analyzeCitation, type CitationSemanticReviewer } from "./citation-analysis.js";
import { registeredObjective, type FixtureTarget } from "./registry.js";
import type { Pool } from "pg";
import { withTenantClient } from "../../db/tenant.js";
import { fixtureEnabled, type VerificationConfig } from "./config.js";
import { emptyResult, type ExecutionResult, type VerificationProvider } from "./contract.js";
import type { verificationEvidenceStore } from "./evidence.js";

export class VerificationProcessor {
  constructor(
    private pool: Pool,
    private config: VerificationConfig,
    private provider: VerificationProvider,
    private evidence: ReturnType<typeof verificationEvidenceStore>,
    private semantic?: { reviewer: CitationSemanticReviewer; model: string },
  ) {}
  async pending() {
    // Never replay a claimed provider call. An interrupted run may have spent credits.
    await this.pool.query(
      `UPDATE verification_runs SET status='provider_error',result=$1,completed_at=now(),lease_until=NULL
      WHERE status='running' AND lease_until<now()`,
      [emptyResult("provider_error", "worker_lost")],
    );
    return (
      await this.pool.query<{ id: string }>(
        "SELECT id FROM verification_runs WHERE status='queued' ORDER BY created_at LIMIT 100",
      )
    ).rows;
  }
  async expireEvidence() {
    const rows = await this.pool.query(
      "SELECT id,tenant_id,project_id FROM verification_runs WHERE completed_at IS NOT NULL AND evidence_until<now() ORDER BY evidence_until LIMIT 25",
    );
    for (const row of rows.rows) {
      await this.evidence.remove(row.tenant_id, row.project_id, row.id);
      await this.pool.query(
        "UPDATE verification_runs SET evidence_hash=NULL,evidence_until=NULL, result=CASE WHEN result ? 'citation' THEN jsonb_set(jsonb_set(jsonb_set(result,'{citation,evidence}','null'::jsonb),'{citation,analysis,quote}','\"\"'::jsonb),'{citation,explanation}',to_jsonb('Evidence retention window ended. Re-verify after approval.'::text)) ELSE result END WHERE id=$1 AND evidence_until<now()",
        [row.id],
      );
    }
  }
  async process(id: string, shutdown: AbortSignal) {
    const run = (
      await this.pool.query(
        `UPDATE verification_runs SET status='running',started_at=now(),
      lease_until=now()+make_interval(secs=>$2),evidence_until=now()+make_interval(days=>$3)
      WHERE id=$1 AND status='queued' RETURNING fixture_revision_id,remediation_action_id,tenant_id,project_id,user_id,citation_id,citation_demo_id,citation_context,provider,target,objective_version,cancel_requested,reserved`,
        [
          id,
          this.config.VERIFICATION_TIMEOUT_SECONDS + 90,
          this.config.VERIFICATION_RETENTION_DAYS,
        ],
      )
    ).rows[0];
    if (!run) return;
    const controller = new AbortController();
    let steps = 0,
      hash: string | null = null,
      result: ExecutionResult,
      checking = false,
      enteredProvider = false;
    const poll = async () => {
      if (checking) return;
      checking = true;
      try {
        const r = await this.pool.query(
          "UPDATE verification_runs SET progress=$2 WHERE id=$1 AND status='running' RETURNING cancel_requested",
          [id, steps],
        );
        if (!r.rows[0] || r.rows[0].cancel_requested) controller.abort();
      } catch {
        controller.abort();
      } finally {
        checking = false;
      }
    };
    const timer = setInterval(() => void poll(), 1000);
    try {
      const allowed = await withTenantClient(
        this.pool,
        { tenantId: run.tenant_id, userId: run.user_id },
        async (db) =>
          (
            await db.query("SELECT 1 FROM projects WHERE id=$1 AND tenant_id=$2", [
              run.project_id,
              run.tenant_id,
            ])
          ).rowCount === 1,
      );
      if (
        !allowed ||
        run.citation_id != null ||
        run.provider !== this.provider.name ||
        !fixtureEnabled(this.config) ||
        !registeredObjective(run.target) ||
        run.objective_version !== registeredObjective(run.target)?.version
      ) {
        result = { ...emptyResult("provider_error", "execution_disabled"), credits: 0 };
      } else {
        const budget = await this.pool.query(
          `SELECT coalesce(sum(coalesce(credits,reserved)),0) <= $2::numeric AS within_budget,
          count(*) FILTER(WHERE started_at IS NOT NULL AND completed_at IS NOT NULL AND credits IS NULL) uncertain
          FROM verification_runs WHERE tenant_id=$1`,
          [run.tenant_id, this.config.VERIFICATION_CREDIT_BUDGET],
        );
        if (Number(budget.rows[0].uncertain) || !budget.rows[0].within_budget) {
          result = { ...emptyResult("budget_exceeded", "budget_unavailable"), credits: 0 };
        } else {
          await poll();
          let fixtureRevision: FixtureRevision | undefined;
          if (run.fixture_revision_id) {
            const revision = (
              await this.pool.query(
                "SELECT id,content_hash AS hash,body AS document FROM action_target_revisions WHERE id=$1 AND action_id=$2 AND tenant_id=$3 AND project_id=$4",
                [run.fixture_revision_id, run.remediation_action_id, run.tenant_id, run.project_id],
              )
            ).rows[0];
            fixtureRevision = validateRevision(run.target, revision);
          }
          enteredProvider = true;
          result = await this.provider.execute({
            target: run.target as FixtureTarget,
            fixtureRevision,
            signal: AbortSignal.any([controller.signal, shutdown]),
            onProgress: (n) => {
              steps = n;
            },
            saveEvidence: async (manifest, pack) => {
              hash = await this.evidence.put(run.tenant_id, run.project_id, id, manifest, pack);
            },
          });
        }
      }
    } catch {
      result = emptyResult("provider_error", "worker_execution_failed");
      if (!enteredProvider) result.credits = 0;
    } finally {
      clearInterval(timer);
    }
    if (result.credits !== null && result.credits > Number(run.reserved)) {
      result = {
        ...result,
        status: "budget_exceeded",
        reason: "reservation_exceeded",
        confidence: "uncertain",
        nextAction: "review_observation",
      };
    }
    if (run.citation_id || run.citation_demo_id) {
      let dimensions = result.citation ?? citationDimensions(result.status);
      if (["provider_error", "timed_out", "cancelled", "budget_exceeded"].includes(result.status))
        dimensions = citationDimensions(result.status);
      try {
        const context = citationContextSchema.parse(run.citation_context);
        if (!controller.signal.aborted && !shutdown.aborted) {
          dimensions = await analyzeCitation(dimensions, context, {
            reviewer: this.semantic?.reviewer,
            model: this.semantic?.model,
            pool: this.pool,
            tenantId: run.tenant_id,
            attemptId: id,
            signal: AbortSignal.any([controller.signal, shutdown]),
          });
        }
      } catch {
        dimensions = {
          ...dimensions,
          claimSupport: "insufficient_evidence",
          explanation: "The claim association could not be validated.",
        };
      }
      result.citation = dimensions;
    }
    await this.pool.query(
      `UPDATE verification_runs SET
      status=CASE WHEN cancel_requested THEN 'cancelled' ELSE $2 END,
      result=CASE WHEN cancel_requested THEN ($3::jsonb - 'citation') || '{"status":"cancelled","reason":"cancel_requested","confidence":"uncertain","nextAction":"review_observation"}'::jsonb ELSE $3::jsonb END,
      credits=$4,progress=$5,completed_at=now(),lease_until=NULL,evidence_hash=$6,
      evidence_until=now()+make_interval(days=>$7)
      WHERE id=$1 AND status='running'`,
      [
        id,
        result.status,
        result,
        result.credits,
        steps,
        hash,
        this.config.VERIFICATION_RETENTION_DAYS,
      ],
    );
  }
}

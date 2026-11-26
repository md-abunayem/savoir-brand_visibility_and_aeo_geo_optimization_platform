import { normalizeUrl } from "../answer/citation-extractor.js";
import { citationQuerySchema } from "../../validations/citation.validation.js";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { withTenantClient, type TenantContext } from "../../db/tenant.js";
import { ApiError } from "../../utils/ApiError.js";
import { VerificationService } from "../verification/service.js";
import { fixtureEnabled, type VerificationConfig } from "../verification/config.js";
import {
  citationScenarios,
  citationFixture,
  pilotExcerpt,
  citationDimensions,
  type CitationScenario,
  type CitationLink,
} from "../verification/citation-contract.js";
import type { FixtureTarget } from "../verification/registry.js";

export const citationSubmission = z.strictObject({
  idempotencyKey: z.uuid(),
  approveProviderCredits: z.literal(true),
  approveSemanticAnalysis: z.boolean().default(false),
  previousAttemptId: z.uuid().optional(),
  variant: z.enum(["original", "corrected"]).default("original"),
});
export type CitationKind = "records" | "demos";
type RecordRow = {
  id: string;
  url: string;
  answer_id: string | null;
  run_id: string | null;
  claim_id: string | null;
  original_claim: string | null;
  corrected_claim: string | null;
  claim_context: string | null;
  source_identity: string;
  scenario: CitationScenario | null;
};
const missing = () => new ApiError(404, "Citation observation not found", "CITATION_NOT_FOUND");
export class CitationVerificationService {
  constructor(
    private pool: Pool,
    private config: VerificationConfig,
    private verification: VerificationService,
    private semanticAvailable = false,
  ) {}
  private scope<T>(ctx: TenantContext, project: string, fn: (db: PoolClient) => Promise<T>) {
    z.uuid().parse(project);
    return withTenantClient(this.pool, ctx, async (db) => {
      await db.query("SELECT set_config('app.citation_demo','true',true)");
      if (
        !(
          await db.query("SELECT 1 FROM projects WHERE id=$1 AND tenant_id=$2", [
            project,
            ctx.tenantId,
          ])
        ).rowCount
      )
        throw missing();
      return fn(db);
    });
  }
  private async record(
    db: PoolClient,
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
  ): Promise<RecordRow> {
    z.uuid().parse(id);
    if (kind === "demos") {
      const d = (
        await db.query(
          "SELECT * FROM citation_verification_demos WHERE tenant_id=$1 AND project_id=$2 AND id=$3",
          [ctx.tenantId, project, id],
        )
      ).rows[0];
      if (!d) throw missing();
      return {
        ...d,
        url: "savoir:fixture/citation-" + d.scenario + "-v1",
        answer_id: null,
        run_id: null,
      };
    }
    const c = (
      await db.query(
        `SELECT c.id,c.url,c.answer_id,a.run_id,c.anchor_text FROM citations c JOIN answers a ON a.id=c.answer_id AND a.tenant_id=c.tenant_id AND a.project_id=c.project_id
    WHERE c.tenant_id=$1 AND c.project_id=$2 AND c.id=$3`,
        [ctx.tenantId, project, id],
      )
    ).rows[0];
    if (!c) throw missing();
    return {
      ...c,
      claim_id: null,
      original_claim: null,
      corrected_claim: null,
      claim_context: null,
      scenario: null,
      source_identity: c.anchor_text?.slice(0, 200) || c.url.slice(0, 200),
    };
  }
  private capability(record: RecordRow, kind: CitationKind) {
    let supported = kind === "demos";
    if (kind === "records") {
      const normalized = normalizeUrl(record.url);
      supported = !!normalized;
      if (normalized) {
        const url = new URL(normalized.normalizedUrl);
        supported = !url.username && !url.password;
      }
    }
    const code = !supported
      ? "CITATION_UNSUPPORTED_SOURCE"
      : kind === "records"
        ? "CUSTOMER_EXECUTION_NOT_QUALIFIED"
        : !fixtureEnabled(this.config)
          ? "VERIFICATION_DISABLED"
          : "ELIGIBLE";
    return {
      canApprove: true,
      eligible: supported,
      available: code === "ELIGIBLE",
      code,
      synthetic: kind === "demos",
      semanticAvailable: this.semanticAvailable,
      reservation: this.config.VERIFICATION_CREDIT_RESERVATION,
      explanation:
        code === "ELIGIBLE"
          ? "Registered synthetic source. Each browser attempt requires explicit credit approval."
          : code === "CUSTOMER_EXECUTION_NOT_QUALIFIED"
            ? "Customer citation execution awaits independently qualified browser/agent isolation and vendor privacy approval."
            : "Registered development citation execution is unavailable.",
    };
  }
  async list(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    query: { offset?: number; url?: string; days?: number; engine?: string } = {},
  ) {
    const offset = z
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(query.offset ?? 0);
    const inputUrl = query.url ? z.string().max(2048).parse(query.url) : null;
    const url = inputUrl ? (normalizeUrl(inputUrl)?.normalizedUrl ?? inputUrl) : null;
    const window = citationQuerySchema
      .pick({ days: true, engine: true })
      .parse({ days: query.days, engine: query.engine });
    return this.scope(ctx, project, async (db) => {
      if (kind === "demos")
        return {
          available: fixtureEnabled(this.config),
          canApprove: true,
          records: (
            await db.query(
              "SELECT id,scenario,source_identity AS title FROM citation_verification_demos WHERE tenant_id=$1 AND project_id=$2 ORDER BY scenario",
              [ctx.tenantId, project],
            )
          ).rows,
        };
      const rows = await db.query(
        `SELECT c.id,c.url,c.normalized_url,c.domain,c.answer_id,a.run_id,c.created_at,
    v.id AS attempt_id,v.status,v.completed_at,v.evidence_hash IS NOT NULL AND v.evidence_until>now() AS evidence_available,CASE WHEN v.result ? 'citation' THEN jsonb_build_object('accessibility',v.result->'citation'->>'accessibility','integrity',v.result->'citation'->>'integrity','claimSupport',v.result->'citation'->>'claimSupport') ELSE NULL END AS dimensions
    FROM citations c JOIN answers a ON a.id=c.answer_id AND a.project_id=c.project_id AND a.tenant_id=c.tenant_id
    JOIN monitoring_runs r ON r.id=a.run_id AND r.project_id=c.project_id AND r.tenant_id=c.tenant_id
    LEFT JOIN LATERAL(SELECT * FROM verification_runs v WHERE v.tenant_id=c.tenant_id AND v.project_id=c.project_id AND v.citation_id=c.id ORDER BY created_at DESC,id DESC LIMIT 1)v ON true
    WHERE c.tenant_id=$1 AND c.project_id=$2 AND ($3::text IS NULL OR c.normalized_url=$3 OR c.url=$3) AND r.created_at>=now()-make_interval(days=>$5) AND ($6::text='all' OR a.engine=$6) ORDER BY c.created_at DESC,c.id DESC LIMIT 25 OFFSET $4`,
        [ctx.tenantId, project, url, offset, window.days ?? 7, window.engine ?? "all"],
      );
      return {
        records: rows.rows.map((row) => ({
          ...row,
          dimensions: row.dimensions ?? citationDimensions(row.status ?? "queued"),
        })),
        nextOffset: rows.rows.length === 25 ? offset + 25 : null,
      };
    });
  }
  async details(ctx: TenantContext, project: string, kind: CitationKind, id: string) {
    return this.scope(ctx, project, async (db) => {
      const record = await this.record(db, ctx, project, kind, id);
      const history = (
        await db.query(
          "SELECT id,status,created_at,completed_at,previous_id FROM verification_runs WHERE tenant_id=$1 AND project_id=$2 AND citation_id IS NOT DISTINCT FROM $3::uuid AND citation_demo_id IS NOT DISTINCT FROM $4::uuid ORDER BY created_at DESC,id DESC LIMIT 50",
          [ctx.tenantId, project, kind === "records" ? id : null, kind === "demos" ? id : null],
        )
      ).rows;
      return { record, capability: this.capability(record, kind), history };
    });
  }
  async submit(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
    input: unknown,
  ) {
    const req = citationSubmission.parse(input),
      data = await this.details(ctx, project, kind, id);
    if (!data.capability.available)
      throw new ApiError(409, data.capability.explanation, data.capability.code);
    const record = data.record;
    const target = ("savoir:fixture/citation-" +
      record.scenario +
      (req.variant === "corrected" ? "-corrected" : "") +
      "-v1") as FixtureTarget;
    const link: CitationLink = {
      kind: kind === "records" ? "citation" : "demo",
      id,
      context: {
        claimId: record.claim_id,
        claim: req.variant === "corrected" ? record.corrected_claim : record.original_claim,
        claimContext: record.claim_context,
        claimVersion: req.variant,
        semanticApproved: req.approveSemanticAnalysis,
        sourceIdentity: record.source_identity,
      },
    };
    return {
      id: await this.verification.submit(
        ctx,
        project,
        {
          target,
          idempotencyKey: req.idempotencyKey,
          approveProviderCredits: true,
          previousAttemptId: req.previousAttemptId,
        },
        undefined,
        link,
      ),
    };
  }
  private async associated(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
    attemptId: string,
  ) {
    return this.scope(ctx, project, async (db) => {
      const record = await this.record(db, ctx, project, kind, id);
      if (
        !(
          await db.query(
            "SELECT 1 FROM verification_runs WHERE id=$1 AND tenant_id=$2 AND project_id=$3 AND citation_id IS NOT DISTINCT FROM $4::uuid AND citation_demo_id IS NOT DISTINCT FROM $5::uuid",
            [
              z.uuid().parse(attemptId),
              ctx.tenantId,
              project,
              kind === "records" ? id : null,
              kind === "demos" ? id : null,
            ],
          )
        ).rowCount
      )
        throw missing();
      return record;
    });
  }
  async attempt(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
    attemptId: string,
  ) {
    const record = await this.associated(ctx, project, kind, id, attemptId);
    const attempt = await this.verification.get(ctx, project, attemptId);
    const dimensions = attempt.result?.citation ?? citationDimensions(attempt.status);
    return {
      ...attempt,
      dimensions,
      handoff: {
        tenantId: ctx.tenantId,
        projectId: project,
        citationId: kind === "records" ? id : null,
        syntheticCitationId: kind === "demos" ? id : null,
        synthetic: kind === "demos",
        claimKind: kind === "demos" ? "synthetic" : "unassociated",
        objectiveId: attempt.objective_version.replace(/-v\d+$/, ""),
        answerId: record.answer_id,
        runId: record.run_id,
        claimId: attempt.citation_context?.claimId ?? null,
        attemptId,
        objectiveVersion: attempt.objective_version,
        accessibility: dimensions.accessibility,
        destinationIntegrity: dimensions.integrity,
        claimSupport: dimensions.claimSupport,
        expectedSource: attempt.citation_context?.sourceIdentity ?? record.source_identity,
        observedSource: dimensions.evidence?.pageTitle ?? null,
        evidenceRef: attempt.evidenceRef,
        uncertainty: dimensions.uncertainty,
        classification: attempt.status,
        nextAction: dimensions.nextAction,
        previousAttemptId: attempt.previous_id,
      },
    };
  }
  async cancel(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
    attempt: string,
  ) {
    await this.associated(ctx, project, kind, id, attempt);
    return this.verification.cancel(ctx, project, attempt);
  }
  async evidence(
    ctx: TenantContext,
    project: string,
    kind: CitationKind,
    id: string,
    attempt: string,
  ) {
    await this.associated(ctx, project, kind, id, attempt);
    return this.verification.readEvidence(ctx, project, attempt);
  }
  async summary(
    ctx: TenantContext,
    project: string,
    query: { days?: number; engine?: string } = {},
  ) {
    const window = citationQuerySchema.pick({ days: true, engine: true }).parse(query);
    return this.scope(
      ctx,
      project,
      async (db) =>
        (
          await db.query(
            `SELECT count(*)::int AS eligible,
   count(*) FILTER(WHERE v.result->'citation'->>'accessibility' IN ('accessible','redirect_detected'))::int AS accessible,
   count(*) FILTER(WHERE v.result->'citation'->>'accessibility'='broken_destination')::int AS broken,
   count(*) FILTER(WHERE v.result->'citation'->>'integrity'='verified')::int AS integrity_verified,
   count(*) FILTER(WHERE v.result->'citation'->>'claimSupport' IN ('unsupported','contradicted'))::int AS unsupported_claims,
   count(*) FILTER(WHERE v.status IN ('inconclusive','provider_error','timed_out'))::int AS inconclusive,
   count(*) FILTER(WHERE v.id IS NULL)::int AS unverified,
   count(*) FILTER(WHERE v.status IN ('queued','running'))::int AS active
   FROM citations c JOIN answers a ON a.id=c.answer_id AND a.project_id=c.project_id AND a.tenant_id=c.tenant_id JOIN monitoring_runs r ON r.id=a.run_id AND r.project_id=c.project_id AND r.tenant_id=c.tenant_id LEFT JOIN LATERAL(SELECT * FROM verification_runs v WHERE v.tenant_id=c.tenant_id AND v.project_id=c.project_id AND v.citation_id=c.id ORDER BY created_at DESC,id DESC LIMIT 1)v ON true
   WHERE c.tenant_id=$1 AND c.project_id=$2 AND c.normalized_url ~ '^https?://' AND r.created_at>=now()-make_interval(days=>$3) AND ($4::text='all' OR a.engine=$4)`,
            [ctx.tenantId, project, window.days ?? 7, window.engine ?? "all"],
          )
        ).rows[0],
    );
  }
  async createDemos(ctx: TenantContext, project: string) {
    if (!fixtureEnabled(this.config))
      throw new ApiError(503, "Development citation fixtures disabled", "VERIFICATION_DISABLED");
    return this.scope(ctx, project, async (db) => {
      for (const scenario of citationScenarios) {
        const source = citationFixture("savoir:fixture/citation-" + scenario + "-v1")!;
        await db.query(
          `INSERT INTO citation_verification_demos(tenant_id,project_id,scenario,original_claim,corrected_claim,claim_context,source_identity)
     VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(tenant_id,project_id,scenario) DO NOTHING`,
          [
            ctx.tenantId,
            project,
            scenario,
            source.claim,
            pilotExcerpt,
            source.context,
            source.expectedTitle,
          ],
        );
      }
      return { created: true };
    });
  }
}

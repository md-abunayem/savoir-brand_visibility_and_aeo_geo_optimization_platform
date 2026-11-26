import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { ApiError } from "../../utils/ApiError.js";
import { simulate } from "./calculator.js";
import {
  benchmarkPlan,
  cardInput,
  featureStatus,
  planInput,
  reasonInput,
  responseCount,
  weightedUnits,
  type RateCard,
} from "./model.js";

export type Capability =
  "catalog_editor" | "finance_approver" | "platform_admin" | "sandbox_merchant";
const state = z.enum(["draft", "approved", "archived"]);
export const saveInput = z.strictObject({
  plan: planInput,
  previous: z.uuid().nullable(),
  expectedState: state,
  cloneFrom: z.uuid().nullable(),
  reason: reasonInput,
});
export const actionInput = z.strictObject({
  id: z.uuid(),
  action: z.enum(["approve", "archive", "delete"]),
  expectedState: state,
  reason: reasonInput,
});
export const rateInput = z.strictObject({
  previous: z.int().positive(),
  card: cardInput,
  reason: reasonInput,
});
const conflict = () =>
  new ApiError(409, "The draft or rate card changed. Reload before continuing.", "METER_CONFLICT");
const invalid = (s: string) => new ApiError(422, s, "METER_INVALID");
const denied = () => new ApiError(403, "Meter permission required", "METER_FORBIDDEN");
function validated<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  // Never echo supplied values, extra keys, SQL, or provider payloads in HTTP errors.
  const path = issue.path
    .filter((k) => typeof k === "string" && /^[a-zA-Z]{1,24}$/.test(k))
    .join(".");
  throw new ApiError(
    400,
    "Invalid " +
      (path || "request") +
      ". " +
      (issue.code === "custom" ? issue.message : "Check the field type, range and format."),
    "METER_VALIDATION",
  );
}
const selection = `SELECT v.*, f.segment, CASE WHEN EXISTS(SELECT FROM meter_plan_decisions d WHERE d.version_id=v.id AND d.decision='archived') THEN 'archived'
  WHEN EXISTS(SELECT FROM meter_plan_decisions d WHERE d.version_id=v.id AND d.decision='approved') THEN 'approved' ELSE 'draft' END AS workflow
  FROM meter_plan_versions v JOIN meter_plan_families f ON f.slug=v.family_slug`;
type VersionRow = Parameters<typeof benchmarkPlan>[0] & {
  id: string;
  version: number;
  workflow: z.infer<typeof state>;
  created_at: Date;
  cost_assumptions: {
    calculation?: ReturnType<typeof simulate>;
    editor?: unknown;
    actor?: string;
    reason?: string;
  };
};
function planFrom(row: VersionRow) {
  return row.cost_assumptions.editor
    ? planInput.parse(row.cost_assumptions.editor)
    : benchmarkPlan(row);
}
export class MeterCatalogService {
  constructor(private pool: Pool) {}
  async roles(id: string): Promise<Capability[]> {
    return (
      await this.pool.query("SELECT capability FROM meter_permissions WHERE user_id=$1", [id])
    ).rows.map((r) => r.capability);
  }
  async authorize(id: string, role?: Capability) {
    const roles = await this.roles(id);
    if (role ? !roles.includes(role) : !roles.length) throw denied();
    return roles;
  }
  private async transaction<T>(actor: string, reason: string, fn: (c: PoolClient) => Promise<T>) {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(
        "SELECT set_config('savoir.operator_id',$1,true),set_config('savoir.meter_reason',$2,true)",
        [actor, reason],
      );
      // The private editor is low-volume. Serialize all catalog commands, including clone, decision and delete.
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended('meter-catalog-seed-v4',0))");
      const result = await fn(c);
      await c.query("COMMIT");
      return result;
    } catch (err) {
      await c.query("ROLLBACK");
      if (["23503", "23505"].includes((err as { code: string }).code)) throw conflict();
      throw err;
    } finally {
      c.release();
    }
  }
  private async card(db: Pool | PoolClient, version: number) {
    const row = (await db.query("SELECT card FROM meter_rate_cards WHERE version=$1", [version]))
      .rows[0];
    if (!row) throw invalid("Unknown rate-card version.");
    return cardInput.parse(row.card);
  }
  async preview(raw: unknown) {
    const p = validated(planInput, raw);
    return simulate(p, await this.card(this.pool, p.rateVersion));
  }
  async workspace(actor: string) {
    const roles = await this.authorize(actor);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const [versions, rates, events] = [
        await client.query<VersionRow>(
          selection + " ORDER BY f.segment,v.price_usd,v.family_slug,v.version DESC",
        ),
        await client.query(
          "SELECT version,card,created_at,reason FROM meter_rate_cards ORDER BY version DESC",
        ),
        await client.query(
          `SELECT operator_id AS actor,action,created_at,coalesce(details->>'reason',details->'snapshot'->>'reason') AS reason, coalesce(details->'snapshot'->>'family_slug', details->'snapshot'->>'version_id') AS subject FROM operator_audit_logs WHERE left(action,6)='meter_' ORDER BY created_at DESC,id DESC LIMIT 100`,
        ),
      ];
      await client.query("COMMIT");
      const cards = new Map<number, RateCard>(
        rates.rows.map((r) => [r.version, cardInput.parse(r.card)]),
      );
      const template = benchmarkPlan({
        segment: "individual_brand",
        family_slug: "brand-new",
        tier: "New draft",
        price_usd: "0",
        cadence: "free_acquisition",
        cycles: 0,
        crawl_pages: 0,
        studio_documents: 0,
        grader_scans: 0,
        explicit_reviews: 0,
        brands: 1,
        seats: 1,
        source_row: { allocated_infra: "0" },
      });
      template.infra = null;
      return {
        roles,
        featureStatus,
        template,
        cards: rates.rows.map((r) => ({
          version: r.version,
          card: cards.get(r.version),
          date: r.created_at,
          reason: r.reason,
        })),
        events: events.rows,
        versions: versions.rows.map((r) => {
          const plan = planFrom(r),
            calc = r.cost_assumptions.calculation ?? simulate(plan, cards.get(plan.rateVersion)!);
          return {
            id: r.id,
            version: r.version,
            state: r.workflow,
            date: r.created_at,
            editor: r.cost_assumptions.actor ?? "v4 import",
            plan,
            summary: {
              base: calc.base.providerInfra,
              stress: calc.stress.providerInfra,
              fee: calc.base.fee,
              margin: calc.base.contributionMargin,
              complete: calc.base.complete && calc.stress.complete,
              capacity: calc.stress.capacity.every((e) => e.feasible),
              gated: calc.featureWarnings.length > 0,
            },
          };
        }),
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async save(actor: string, raw: unknown) {
    await this.authorize(actor, "catalog_editor");
    const { plan: p, previous, expectedState, cloneFrom, reason } = validated(saveInput, raw);
    return this.transaction(actor, reason, async (c) => {
      const head = (
        await c.query<VersionRow>(selection + " WHERE f.slug=$1 ORDER BY version DESC LIMIT 1", [
          p.slug,
        ])
      ).rows[0];
      if (
        (head?.id ?? null) !== previous ||
        (head?.workflow ?? "draft") !== expectedState ||
        head?.workflow === "archived" ||
        (head && cloneFrom)
      )
        throw conflict();
      if (
        cloneFrom &&
        !(await c.query("SELECT id FROM meter_plan_versions WHERE id=$1", [cloneFrom])).rowCount
      )
        throw conflict();
      const rates = await this.card(c, p.rateVersion);
      const calculation = simulate(p, rates);
      const ver = (head?.version ?? 0) + 1;
      const evidence = {
        classification: "illustrative",
        editor: p,
        actor,
        reason,
        rateCard: rates,
        calculation,
      };
      await c.query(
        "INSERT INTO meter_plan_families(slug,segment) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [p.slug, p.segment],
      );
      const record = {
        family_slug: p.slug,
        version: ver,
        previous_version: head?.version ?? null,
        tier: p.label,
        price_usd: p.price,
        cadence: p.cadence,
        cycles: p.cycles,
        monitoring_credits: weightedUnits(p).toString(),
        responses_if_equal_engines: responseCount(p).toString(),
        crawl_pages: p.pages,
        studio_documents: p.documents,
        grader_scans: p.scans,
        explicit_reviews: p.reviews,
        brands: p.brands,
        seats: p.seats,
        source_row: { kind: "operator_draft", previous, cloneFrom },
        cost_assumptions: evidence,
      };
      const result = await c.query(
        `INSERT INTO meter_plan_versions(family_slug,version,previous_version,tier,price_usd,cadence,cycles,monitoring_credits,responses_if_equal_engines,crawl_pages,studio_documents,grader_scans,explicit_reviews,brands,seats,source_row,cost_assumptions,source_sha256)
        SELECT family_slug,version,previous_version,tier,price_usd,cadence,cycles,monitoring_credits,responses_if_equal_engines,crawl_pages,studio_documents,grader_scans,explicit_reviews,brands,seats,source_row,cost_assumptions,encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex')
        FROM jsonb_populate_record(NULL::meter_plan_versions,$1::jsonb) RETURNING id`,
        [JSON.stringify(record)],
      );
      const id = result.rows[0].id;
      await c.query(
        "INSERT INTO meter_version_sources(version_id,rate_version,cloned_from) VALUES($1,$2,$3)",
        [id, p.rateVersion, cloneFrom],
      );
      return { id, version: ver };
    });
  }
  async decide(actor: string, raw: unknown) {
    const { id, action, expectedState, reason } = validated(actionInput, raw);
    await this.authorize(
      actor,
      action === "approve"
        ? "finance_approver"
        : action === "archive"
          ? "platform_admin"
          : "catalog_editor",
    );
    return this.transaction(actor, reason, async (c) => {
      const row = (await c.query<VersionRow>(selection + " WHERE v.id=$1", [id])).rows[0];
      if (
        !row ||
        row.workflow !== expectedState ||
        row.workflow === "archived" ||
        (
          await c.query("SELECT FROM meter_plan_versions WHERE family_slug=$1 AND version>$2", [
            row.family_slug,
            row.version,
          ])
        ).rowCount
      )
        throw conflict();
      if (action === "delete") {
        if (row.workflow !== "draft") throw conflict();
        await c.query("DELETE FROM meter_plan_versions WHERE id=$1", [id]);
        if (row.version === 1)
          await c.query("DELETE FROM meter_plan_families WHERE slug=$1", [row.family_slug]);
      } else {
        const p = planFrom(row),
          result = simulate(p, await this.card(c, p.rateVersion));
        if (
          action === "approve" &&
          (row.workflow !== "draft" ||
            actor === row.cost_assumptions.actor ||
            !result.base.complete ||
            !result.stress.complete)
        )
          throw invalid("Draft approval requires a different reviewer and complete modeled costs.");
        await c.query(
          "INSERT INTO meter_plan_decisions(version_id,decision,actor,reason,calculation) VALUES($1,$2,$3,$4,$5)",
          [
            id,
            action === "approve" ? "approved" : "archived",
            actor,
            reason,
            JSON.stringify(result),
          ],
        );
      }
      return { id, action };
    });
  }
  async saveRate(actor: string, raw: unknown) {
    await this.authorize(actor, "finance_approver");
    const { previous, card, reason } = validated(rateInput, raw);
    return this.transaction(actor, reason, async (c) => {
      const current = (await c.query("SELECT max(version) AS version FROM meter_rate_cards"))
        .rows[0].version;
      if (previous !== current) throw conflict();
      await c.query("INSERT INTO meter_rate_cards(version,card,actor,reason) VALUES($1,$2,$3,$4)", [
        current + 1,
        card,
        actor,
        reason,
      ]);
      return { version: current + 1 };
    });
  }
}

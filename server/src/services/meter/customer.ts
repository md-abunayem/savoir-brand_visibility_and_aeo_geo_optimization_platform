import type { Pool } from "pg";
import { z } from "zod";
import { observationUnits, featureStatus, featureKeys } from "./model.js";
import { quoteFeatureUnits } from "./calculator.js";
import { monitoringEngine } from "../../validations/monitoring.validation.js";

const quantities = z.strictObject({
  pages: z.int().min(0).max(10000).default(0),
  documents: z.int().min(0).max(1000).default(0),
  scans: z.int().min(0).max(1000).default(0),
  reviews: z.int().min(0).max(1000).default(0),
});
const input = z
  .strictObject({
    engines: z
      .array(monitoringEngine)
      .max(5)
      .refine((v) => new Set(v).size === v.length),
    prompts: z.int().min(0).max(100),
    samples: z.int().min(1).max(5),
    markets: z
      .array(
        z.strictObject({
          country: z.string().regex(/^[A-Z]{2}$/),
          language: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
        }),
      )
      .min(1)
      .max(100)
      .refine((v) => new Set(v.map((m) => m.country + "/" + m.language)).size === v.length),
    features: quantities,
  })
  .refine(
    (x) => (x.engines.length > 0 && x.prompts > 0) || Object.values(x.features).some((v) => v > 0),
  );

export function quoteSelection(
  raw: unknown,
  configured: { engine: string; configured: boolean; model?: string }[],
) {
  const q = input.parse(raw);
  const rows = q.engines.flatMap((engine) => {
    const config = configured.find((x) => x.engine === engine);
    // The simulator and the legacy reservation preview share the same observation count.
    const perMarket = Number(observationUnits(q.prompts, 1, q.samples));
    return q.markets.map((m) => ({
      ...m,
      engine,
      configured: !!config?.configured,
      model: config?.configured && !engine.startsWith("google_ai_") ? (config.model ?? null) : null,
      prompts: q.prompts,
      samples: q.samples,
      credits: perMarket,
    }));
  });
  return {
    rows,
    credits: rows.reduce((n, r) => n + r.credits, 0),
    ...quoteFeatureUnits(q.features),
    expiresAt: new Date(Date.now() + 300000).toISOString(),
    policy: "legacy-one-credit-per-observation",
  };
}

export async function publicPlans(pool: Pool) {
  const { rows } = await pool.query(
    "SELECT * FROM public.savoir_meter_public_plans() ORDER BY segment,price::numeric,slug",
  );
  return rows.map((p) => ({
    slug: p.slug,
    segment: p.segment,
    version: p.version,
    label: p.label,
    price: p.price,
    currency: p.currency,
    cadence: p.cadence,
    cycles: p.cycles,
    credits: p.credits,
    responses: p.responses,
    pages: p.pages,
    documents: p.documents,
    scans: p.scans,
    reviews: p.reviews,
    brands: p.brands,
    seats: p.seats,
    features: featureKeys.map((key) => {
      const quantity = (
        { crawl: p.pages, studio: p.documents, grader: p.scans, review: p.reviews } as Record<
          string,
          number
        >
      )[key];
      const source = p.readiness?.[key] ?? featureStatus[key];
      const readiness = [source, featureStatus[key]].includes("missing")
        ? "missing"
        : [source, featureStatus[key]].includes("gated")
          ? "gated"
          : "implemented";
      const intent = p.features?.[key] ?? (quantity > 0 ? "included" : "off");
      return {
        key,
        readiness,
        access: intent === "included" && readiness !== "implemented" ? "planned" : intent,
      };
    }),
  }));
}

// Caller supplies the owner-authorized transaction. Read every field at one SQL snapshot.
export async function customerUsage(pool: Pool, tenantId: string) {
  const {
    rows: [row],
  } = await pool.query(
    `WITH usage AS (
 SELECT r.project_id,p.brand_name AS project,coalesce(r.request->>'engine','gemini') AS engine,
 count(*) FILTER(WHERE r.status IN ('succeeded','refused') AND r.completed_at >= now()-interval '30 days')::int AS used,
 count(*) FILTER(WHERE r.status='queued')::int AS queued,count(*) FILTER(WHERE r.status='processing')::int AS processing
 FROM monitoring_runs r JOIN projects p ON (p.id,p.tenant_id)=(r.project_id,r.tenant_id)
 WHERE r.tenant_id=$1 AND (r.status IN ('queued','processing') OR (r.status IN ('succeeded','refused') AND r.completed_at>=now()-interval '30 days'))
 GROUP BY 1,2,3)
 SELECT now() AS "asOf",now()-interval '30 days' AS "windowStart",
 (SELECT jsonb_build_object('tier',plan_tier,'status',status,'periodEnd',current_period_end,'cancelAtPeriodEnd',cancel_at_period_end,
 'monitoringAllowance',monthly_credits,'crawlAllowance',monthly_crawl_credits,'hasPortal',stripe_customer_id IS NOT NULL) FROM tenant_subscriptions WHERE tenant_id=$1) AS subscription,
 (SELECT jsonb_build_object('available',available,'reserved',reserved,'used',used) FROM monitoring_credits WHERE tenant_id=$1) AS balance,
 (SELECT jsonb_build_object('available',available,'used',used) FROM crawl_credits WHERE tenant_id=$1) AS crawl,
 (SELECT count(*)::int FROM projects WHERE tenant_id=$1 AND status<>'archived') AS projects,
 savoir_meter_seats()::int AS seats,
 coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY project,project_id,engine) FROM usage u),'[]'::jsonb) AS usage`,
    [tenantId],
  );
  const consumed = (row.usage as { used: number }[]).reduce((n, r) => n + r.used, 0);
  const available: number | undefined = row.balance?.available;
  return {
    ...row,
    tenantId,
    planVersion: null,
    daysRemaining:
      available === undefined
        ? null
        : available === 0
          ? 0
          : consumed
            ? Math.floor((30 * available) / consumed)
            : null,
    lowBalance:
      available !== undefined &&
      (available === 0 || (consumed > 0 && available * 30 <= 7 * consumed)),
  };
}

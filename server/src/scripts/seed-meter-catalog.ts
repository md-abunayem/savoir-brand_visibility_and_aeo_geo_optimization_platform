import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { z } from "zod";
import { parseCsvRows } from "../utils/csv.js";

export const catalogSource = new URL(
  "../../../Savoir_Meter_Codex_Implementation_Kit/V4_ALL_24_PRICING_CANDIDATES.csv",
  import.meta.url,
);
const sourceHash = "aae5219e59e37efc2af4f382e1c0dfa2fbba4171363a112de9bb408a0dd95af8";
const assumptions = {
  classification: "illustrative",
  currency: "USD",
  source: "Savoir_Competitive_Pricing_and_Business_Model_v4.pdf pp. 4-5",
  pdf_sha256: "63c6191b5f1bce628884dca872fb34f7ca44bc876e727cda7f0645342d608e8a",
  model_workload: {
    input_tokens: 2000,
    billed_output_tokens: 500,
    openai_model: "gpt-6-luna",
    gemini_model: "gemini-3.8-flash",
    base_search_actions_per_model: 1,
    stress_search_actions_per_model: 2,
  },
  weights: { direct_luna: 12, gemini_grounded: 20, serper_overview: 2, dataforseo_standard: 2 },
  // The PDF models two search actions/queries and Live AI Mode in the stress case.
  base: {
    direct_luna: "0.010450",
    gemini_grounded: "0.017375",
    serper: "0.001000",
    dataforseo_standard: "0.001200",
    attempt_factor: "1.20",
    cycle: "0.036030",
    page: "0.0025",
    studio: "0.08",
    grader: "0.75",
    review: "0.04",
    infra_factor: "1",
  },
  stress: {
    direct_luna: "0.020450",
    gemini_grounded: "0.031375",
    serper: "0.001000",
    dataforseo_live: "0.004000",
    attempt_factor: "1.10",
    cycle: "0.0625075",
    page: "0.0050",
    studio: "0.15",
    grader: "1.50",
    review: "0.10",
    infra_factor: "1.40",
  },
  paid_transaction_fee: { rate: "0.036", fixed_usd: "0.30" },
};

const quotaFields = [
  "cycles",
  "monitoring_credits",
  "responses_if_equal_engines",
  "crawl_pages",
  "studio_documents",
  "grader_scans",
  "explicit_reviews",
  "brands",
  "seats",
] as const;
const decimalFields = [
  "allocated_infra",
  "monitoring_cost_base",
  "crawl_cost_base",
  "studio_cost_base",
  "grader_cost_base",
  "review_cost_base",
  "base_cost",
  "stress_cost",
  "stripe_fee",
] as const;
const nullableFields = [
  "base_margin",
  "stress_margin",
  "base_contribution",
  "stress_contribution",
] as const;
const decimal = z.string().regex(/^\d+(?:\.\d+)?$/);
const whole = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().nonnegative().max(2147483647));

export function parseCatalog(csv: string) {
  // The manifest hashes the distributed CRLF file. Git may check it out with LF.
  const digest = createHash("sha256").update(csv.replace(/\r?\n/g, "\r\n")).digest("hex");
  if (digest !== sourceHash) throw new Error("Catalog source differs from the v4 manifest");
  const [headers, ...rows] = parseCsvRows(csv, 24, "plan");
  const seen = new Set<string>();
  const candidates = rows.map((cells) => {
    if (cells.length !== headers.length) throw new Error("Incomplete plan row");
    const source = Object.fromEntries(headers.map((name, i) => [name, cells[i] || null]));
    const brand =
      z.enum(["Individual Brand", "Agencies / Companies"]).parse(source.segment) ===
      "Individual Brand";
    const price = z
      .int()
      .nonnegative()
      .parse(Number(decimal.parse(source.price)));
    const slug = (brand ? "brand-" : "agency-") + (price || "free");
    if (seen.has(slug)) throw new Error("Duplicate plan slug: " + slug);
    seen.add(slug);
    for (const field of decimalFields) decimal.parse(source[field]);
    for (const field of nullableFields) (price ? decimal : z.null()).parse(source[field]);
    const quotas = Object.fromEntries(
      quotaFields.map((field) => [field, whole.parse(source[field])]),
    );
    if (
      quotas.monitoring_credits !== quotas.cycles * 36 ||
      quotas.responses_if_equal_engines !== quotas.cycles * 4
    )
      throw new Error("Invalid v4 monitoring units");
    return {
      segment: brand ? "individual_brand" : "agency_company",
      snapshot: {
        family_slug: slug,
        version: 1,
        previous_version: null,
        tier: z.string().min(1).parse(source.tier),
        price_usd: price,
        cadence: price === 0 ? "free_acquisition" : brand && price === 5 ? "one_time" : "monthly",
        status: "draft",
        public_visibility: false,
        stripe_price_id: null,
        customer_charge_enabled: false,
        ...quotas,
        source_sha256: digest,
        source_row: source,
        cost_assumptions: assumptions,
      },
    };
  });
  if (
    candidates.length !== 24 ||
    candidates.filter((c) => c.segment === "individual_brand").length !== 13
  )
    throw new Error("Expected 13 Brand and 11 Agency plans");
  return candidates;
}

export async function seedMeterCatalog(pool: Pool, csv: string) {
  const candidates = parseCatalog(csv);
  const families = JSON.stringify(
    candidates.map(({ segment, snapshot }) => ({ segment, slug: snapshot.family_slug })),
  );
  const versions = JSON.stringify(candidates.map(({ snapshot }) => snapshot));
  const columns = [
    "family_slug",
    "version",
    "previous_version",
    "tier",
    "price_usd",
    "cadence",
    ...quotaFields,
    "source_sha256",
    "source_row",
    "cost_assumptions",
  ];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE savoir_operator");
    await client.query("SET LOCAL savoir.meter_import = 'v4-development-seed'");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('meter-catalog-seed-v4', 0))",
    );
    await client.query(
      `INSERT INTO public.meter_plan_families (slug, segment)
      SELECT slug, segment FROM jsonb_populate_recordset(NULL::public.meter_plan_families, $1)
      ON CONFLICT (slug) DO NOTHING`,
      [families],
    );
    const inserted = await client.query(
      `INSERT INTO public.meter_plan_versions (${columns.join(", ")})
      SELECT ${columns.join(", ")} FROM jsonb_populate_recordset(NULL::public.meter_plan_versions, $1)
      ON CONFLICT (family_slug, version) DO NOTHING`,
      [versions],
    );
    const verified = await client.query(
      `SELECT count(*)::int AS matches
      FROM jsonb_array_elements($1::jsonb) AS seed(snapshot)
      JOIN public.meter_plan_versions v ON v.family_slug = snapshot->>'family_slug' AND v.version = 1
      WHERE to_jsonb(v) - 'id' - 'created_at' = snapshot`,
      [versions],
    );
    if (verified.rows[0].matches !== candidates.length)
      throw new Error("Existing draft differs from v4. Import rolled back.");
    await client.query("COMMIT");
    return { inserted: inserted.rowCount, verified: candidates.length };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const url = new URL(z.string().min(1).parse(process.env.METER_DEV_DATABASE_URL));
  if (
    process.env.NODE_ENV === "production" ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.search
  ) {
    throw new Error(
      "Set METER_DEV_DATABASE_URL to an explicit local development PostgreSQL database",
    );
  }
  const pool = new Pool({ connectionString: url.href });
  try {
    console.log(await seedMeterCatalog(pool, await readFile(catalogSource, "utf8")));
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Catalog import failed");
    process.exitCode = 1;
  });
}

import { z } from "zod";

export const engines = ["openai", "gemini", "serper", "dataforseo", "openrouter"] as const;
export type Engine = (typeof engines)[number];
export const models = ["openai", "gemini", "openrouter"] as const;
export const featureStatus = {
  crawl: "implemented",
  studio: "gated",
  grader: "implemented",
  review: "implemented",
  reporting: "implemented",
  integrations: "gated",
  api: "gated",
  exports: "gated",
  retention: "gated",
  prioritySupport: "missing",
  whiteLabel: "missing",
  agencyRoles: "gated",
} as const;
export const featureKeys = Object.keys(featureStatus) as (keyof typeof featureStatus)[];
const dec = z.string().regex(/^(0|[1-9]\d{0,8})(\.\d{1,8})?$/);
const fraction = dec.refine((x) => Number(x) <= 1);
const qty = z.int().min(0).max(1_000_000);
const positive = z.int().min(1).max(1_000_000);
const plain = z
  .string()
  .trim()
  .max(180)
  .regex(/^[\p{L}\p{N} .,/$()_+%&@:#'-]*$/u);
export const reasonInput = plain.refine((x) => x.length >= 4, "Enter a reason (4–180 characters)");
const model = z.strictObject({
  model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}$/),
  input: dec.nullable(),
  cached: dec.nullable(),
  cacheWrite: dec.nullable(),
  output: dec.nullable(),
  tool: dec.nullable(),
});
const rates = z.strictObject({
  page: dec.nullable(),
  studio: dec.nullable(),
  grader: dec.nullable(),
  review: dec.nullable(),
});
export const cardInput = z
  .strictObject({
    source: reasonInput,
    effectiveFrom: z.iso.date(),
    effectiveTo: z.iso.date().nullable(),
    openai: model,
    gemini: model,
    openrouter: model,
    serper: dec.nullable(),
    standard: dec.nullable(),
    live: dec.nullable(),
    base: rates,
    stress: rates,
    packPrice: dec.nullable(),
    packCredits: positive,
    storageGbMonth: dec.nullable(),
    computeHour: dec.nullable(),
    supportHour: dec.nullable(),
    paymentRate: fraction.nullable(),
    billingRate: fraction.nullable(),
    transactionFee: dec.nullable(),
  })
  .refine((c) => !c.effectiveTo || c.effectiveTo >= c.effectiveFrom, "Invalid rate window");
export type RateCard = z.infer<typeof cardInput>;
export const benchmarkCard: RateCard = {
  source: "Savoir v4 pp. 4-5 and repository pricing audit",
  effectiveFrom: "2026-11-23",
  effectiveTo: "2026-12-31",
  openai: {
    model: "gpt-6-luna",
    input: "0.10",
    cached: "0.01",
    cacheWrite: null,
    output: "0.50",
    tool: "0.010",
  },
  gemini: {
    model: "gemini-3.8-flash",
    input: "0.75",
    cached: "0.075",
    cacheWrite: null,
    output: "3.75",
    tool: "0.014",
  },
  openrouter: {
    model: "openai/gpt-6-luna",
    input: null,
    cached: null,
    cacheWrite: null,
    output: null,
    tool: null,
  },
  serper: "0.001",
  standard: "0.0012",
  live: "0.004",
  base: { page: "0.0025", studio: "0.08", grader: "0.75", review: "0.04" },
  stress: { page: "0.005", studio: "0.15", grader: "1.50", review: "0.10" },
  packPrice: null,
  packCredits: 100000,
  storageGbMonth: null,
  computeHour: null,
  supportHour: null,
  paymentRate: "0.029",
  billingRate: "0.007",
  transactionFee: "0.30",
};
const workload = z.strictObject({
  responses: qty,
  weight: qty,
  capacity: qty,
  otherDaily: qty,
  inputTokens: qty,
  cachedTokens: qty,
  cacheWriteTokens: qty,
  outputTokens: qty,
  thinkingTokens: qty,
  baseTools: qty,
  stressTools: qty,
});
const engineRecord = z.record(z.enum(engines), workload);
const features = z.record(z.enum(featureKeys), z.enum(["off", "planned", "included"]));
export const planInput = z
  .strictObject({
    segment: z.enum(["individual_brand", "agency_company"]),
    slug: z
      .string()
      .max(72)
      .regex(/^(brand|agency)-[a-z0-9]+(-[a-z0-9]+)*$/),
    label: plain.refine(Boolean),
    description: plain,
    audience: plain,
    badge: plain,
    price: z.string().regex(/^(0|[1-9]\d{0,8})(\.\d{1,2})?$/),
    cadence: z.enum(["free_acquisition", "one_time", "monthly"]),
    rateVersion: positive,
    asOf: z.iso.date(),
    cycles: qty,
    locales: positive,
    samples: positive,
    days: z.int().min(1).max(366),
    engines: engineRecord,
    pages: qty,
    documents: qty,
    scans: qty,
    reviews: qty,
    brands: positive,
    seats: positive,
    permittedRoles: z
      .array(z.enum(["owner", "admin", "analyst", "viewer"]))
      .max(4)
      .refine((x) => new Set(x).size === x.length),
    tokenLimit: qty,
    wordLimit: qty,
    retentionDays: qty,
    features,
    readiness: z.record(z.enum(featureKeys), z.enum(["implemented", "gated", "missing"])),
    baseAttempts: dec.refine((x) => Number(x) >= 1),
    stressAttempts: dec.refine((x) => Number(x) >= 1),
    baseMode: z.enum(["standard", "live"]),
    stressMode: z.enum(["standard", "live"]),
    crawlMode: z.enum(["incremental", "pack"]),
    creditsPerPage: positive,
    packRemaining: qty,
    groundingAllowance: qty,
    infra: dec.nullable(),
    stressInfraFactor: dec,
    storageGbMonths: dec,
    computeHours: dec,
    supportHours: dec,
    discount: fraction,
    paymentCount: positive,
    billingApplies: z.boolean(),
    target: fraction,
    stressTarget: fraction,
    spendLimit: dec.nullable(),
    globalDaily: qty.nullable(),
    alertFraction: fraction,
    budgets: z.record(z.enum(["crawl", "studio", "grader", "review", "resources"]), dec.nullable()),
    proposedDate: z.iso.date().nullable(),
    decision: plain,
  })
  .superRefine((p, ctx) => {
    const issue = (path: string[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    if (!p.slug.startsWith(p.segment === "individual_brand" ? "brand-" : "agency-"))
      issue(["slug"], "Slug must match segment");
    if ((Number(p.price) === 0) !== (p.cadence === "free_acquisition"))
      issue(
        ["price"],
        "Free acquisition requires a zero price; paid plans require a positive price",
      );
    const ranks = { implemented: 2, gated: 1, missing: 0 };
    for (const key of featureKeys) {
      if (ranks[p.readiness[key]] > ranks[featureStatus[key]])
        issue(["readiness", key], "Readiness exceeds repository evidence");
      if (p.features[key] === "included" && p.readiness[key] !== "implemented")
        issue(["features", key], "Included access requires implementation");
    }
    for (const [feature, units] of [
      ["crawl", p.pages],
      ["studio", p.documents],
      ["grader", p.scans],
      ["review", p.reviews],
    ] as const)
      if (units > 0 && p.features[feature] === "off")
        issue(["features", feature], "A positive allowance requires planned or included access");
    for (const e of engines)
      if (p.engines[e].cachedTokens + p.engines[e].cacheWriteTokens > p.engines[e].inputTokens)
        issue(["engines", e], "Cached tokens exceed total input");
    if (weightedUnits(p) > 2147483647n || responseCount(p) > 2147483647n)
      issue(["engines"], "Plan allowance exceeds database range");
  });
export type PlanInput = z.infer<typeof planInput>;
type Mix = { engines: z.infer<typeof engineRecord>; locales: number; samples: number };
// Commercial feature quantities are independent of internal provider retries and pack accounting.
export function featureQuantities(p: Pick<PlanInput, "pages" | "documents" | "scans" | "reviews">) {
  return { pages: p.pages, documents: p.documents, scans: p.scans, reviews: p.reviews };
}
export function observationUnits(prompts: number, locales: number, samples: number) {
  return BigInt(prompts) * BigInt(locales) * BigInt(samples);
}
export function responseCount(p: Mix) {
  return engines.reduce(
    (n, e) => n + observationUnits(p.engines[e].responses, p.locales, p.samples),
    0n,
  );
}
export function weightedUnits(p: Mix) {
  return (
    engines.reduce((n, e) => n + BigInt(p.engines[e].responses) * BigInt(p.engines[e].weight), 0n) *
    BigInt(p.locales) *
    BigInt(p.samples)
  );
}
export function benchmarkPlan(row: {
  segment: string;
  family_slug: string;
  tier: string;
  price_usd: string;
  cadence: string;
  cycles: number;
  crawl_pages: number;
  studio_documents: number;
  grader_scans: number;
  explicit_reviews: number;
  brands: number;
  seats: number;
  source_row: { allocated_infra: string };
}): PlanInput {
  return planInput.parse({
    segment: row.segment,
    slug: row.family_slug,
    label: row.tier,
    description: "",
    audience: "",
    badge: "",
    price: row.price_usd,
    cadence: row.cadence,
    rateVersion: 1,
    asOf: "2026-11-23",
    cycles: row.cycles,
    locales: 1,
    samples: 1,
    days: 30,
    engines: Object.fromEntries(
      engines.map((e, i) => [
        e,
        {
          responses: e === "openrouter" ? 0 : row.cycles,
          weight: [12, 20, 2, 2, 0][i],
          capacity: 100,
          otherDaily: 0,
          inputTokens: 2000,
          cachedTokens: 0,
          cacheWriteTokens: 0,
          outputTokens: 500,
          thinkingTokens: 0,
          baseTools: 1,
          stressTools: 2,
        },
      ]),
    ),
    pages: row.crawl_pages,
    documents: row.studio_documents,
    scans: row.grader_scans,
    reviews: row.explicit_reviews,
    brands: row.brands,
    seats: row.seats,
    permittedRoles: [],
    tokenLimit: 0,
    wordLimit: 0,
    retentionDays: 0,
    readiness: { ...featureStatus },
    features: Object.fromEntries(
      featureKeys.map((k) => [
        k,
        (
          {
            crawl: row.crawl_pages,
            studio: row.studio_documents,
            grader: row.grader_scans,
            review: row.explicit_reviews,
          } as Record<string, number>
        )[k]
          ? featureStatus[k] === "implemented"
            ? "included"
            : "planned"
          : "off",
      ]),
    ),
    baseAttempts: "1.20",
    stressAttempts: "1.10",
    baseMode: "standard",
    stressMode: "live",
    crawlMode: "incremental",
    creditsPerPage: 1,
    packRemaining: 0,
    groundingAllowance: 0,
    infra: row.source_row.allocated_infra,
    stressInfraFactor: "1.40",
    storageGbMonths: "0",
    computeHours: "0",
    supportHours: "0",
    discount: "0",
    paymentCount: 1,
    billingApplies: true,
    target: "0.70",
    stressTarget: "0.50",
    spendLimit: null,
    globalDaily: null,
    alertFraction: "0.80",
    budgets: { crawl: null, studio: null, grader: null, review: null, resources: null },
    proposedDate: null,
    decision: "",
  });
}

export type Engine =
  "openai" | "gemini" | "serper" | "dataforseo" | "openrouter";
type Feature =
  | "crawl"
  | "studio"
  | "grader"
  | "review"
  | "reporting"
  | "integrations"
  | "api"
  | "exports"
  | "retention"
  | "prioritySupport"
  | "whiteLabel"
  | "agencyRoles";
type Workload = Record<
  | "responses"
  | "weight"
  | "capacity"
  | "otherDaily"
  | "inputTokens"
  | "cachedTokens"
  | "cacheWriteTokens"
  | "outputTokens"
  | "thinkingTokens"
  | "baseTools"
  | "stressTools",
  number
>;
export type PlanInput = {
  segment: "individual_brand" | "agency_company";
  cadence: "free_acquisition" | "one_time" | "monthly";
  engines: Record<Engine, Workload>;
  readiness: Record<Feature, "implemented" | "gated" | "missing">;
  features: Record<Feature, "off" | "planned" | "included">;
  baseMode: "standard" | "live";
  stressMode: "standard" | "live";
  crawlMode: "pack" | "incremental";
  billingApplies: boolean;
  infra: string | null;
  spendLimit: string | null;
  discount: string;
  tokenLimit: number;
  permittedRoles: ("owner" | "admin" | "analyst" | "viewer")[];
  globalDaily: number | null;
  alertFraction: string;
  budgets: Record<
    "crawl" | "studio" | "grader" | "review" | "resources",
    string | null
  >;
  proposedDate: string | null;
} & Record<
  | "slug"
  | "label"
  | "description"
  | "audience"
  | "badge"
  | "price"
  | "asOf"
  | "decision"
  | "baseAttempts"
  | "stressAttempts"
  | "stressInfraFactor"
  | "storageGbMonths"
  | "computeHours"
  | "supportHours"
  | "target"
  | "stressTarget",
  string
> &
  Record<
    | "cycles"
    | "rateVersion"
    | "locales"
    | "samples"
    | "days"
    | "pages"
    | "documents"
    | "scans"
    | "reviews"
    | "brands"
    | "seats"
    | "wordLimit"
    | "retentionDays"
    | "creditsPerPage"
    | "packRemaining"
    | "groundingAllowance"
    | "paymentCount",
    number
  >;
type ModelRates = { model: string } & Record<
  "input" | "cached" | "cacheWrite" | "output" | "tool",
  string | null
>;
export type RateCard = {
  source: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  packCredits: number;
} & Record<"openai" | "gemini" | "openrouter", ModelRates> &
  Record<
    "base" | "stress",
    Record<"page" | "studio" | "grader" | "review", string | null>
  > &
  Record<
    | "serper"
    | "standard"
    | "live"
    | "packPrice"
    | "storageGbMonth"
    | "computeHour"
    | "supportHour"
    | "paymentRate"
    | "billingRate"
    | "transactionFee",
    string | null
  >;
type Capacity = {
  engine: string;
  demand: string;
  available: string;
  feasible: boolean;
};
type Scenario = {
  complete: boolean;
  warnings: string[];
  missing: string[];
  capacity: Capacity[];
  knownCostFloor: string;
  knownTotalFloor: string;
  lines: {
    group: string;
    component: string;
    quantity: string;
    unitRate: string | null;
    cost: string | null;
  }[];
} & Record<
  | "providerInfra"
  | "fee"
  | "total"
  | "grossMargin"
  | "contribution"
  | "contributionMargin"
  | "effectiveFee"
  | "minimumPrice",
  string | null
>;
export type Result = {
  base: Scenario;
  stress: Scenario;
  rateVersion: number;
  asOf: string;
  proposedCredits: string;
  observations: string;
  featureWarnings: string[];
  actualReconciledCost: null;
  sensitivity: {
    customers: number;
    baseCost: string | null;
    stressCost: string | null;
    baseContribution: string | null;
    stressContribution: string | null;
    baseCapacity: Capacity[];
    stressCapacity: Capacity[];
  }[];
};

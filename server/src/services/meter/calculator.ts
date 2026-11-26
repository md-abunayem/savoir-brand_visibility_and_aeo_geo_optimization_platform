import {
  engines,
  models,
  featureKeys,
  weightedUnits,
  responseCount,
  observationUnits,
  featureQuantities,
  type RateCard,
  type PlanInput,
} from "./model.js";

// USD fixed point with 24 fractional places. Inputs have at most eight places.
// Target prices round upward to cents. No financial amount passes through a JS float.
const scale = 10n ** 24n;
function decimal(value: string | number) {
  const [whole, fraction = ""] = String(value).split(".");
  return BigInt(whole) * scale + BigInt(fraction.padEnd(24, "0"));
}
const mul = (a: bigint, b: bigint) => (a * b) / scale;
const ratio = (a: bigint, b: bigint) => (a * scale) / b;
const positive = (n: bigint) => (n > 0n ? n : 0n);
function show(n: bigint): string {
  if (n < 0n) return "-" + show(-n);
  const frac = (n % scale).toString().padStart(24, "0").replace(/0+$/, "");
  return (n / scale).toString() + (frac ? "." + frac : "");
}
type Line = {
  group: string;
  component: string;
  quantity: string;
  unitRate: string | null;
  cost: string | null;
};
const calculatorVersion = "stage2-decimal-v1";
function extendedAmount(quantity: bigint, rate: string | null) {
  return quantity === 0n ? 0n : rate === null ? null : mul(quantity, decimal(rate));
}
// Customer feature tariffs have not been approved. Keep a monetary quote unknown for each requested unit.
export function quoteFeatureUnits(
  features: Pick<PlanInput, "pages" | "documents" | "scans" | "reviews">,
) {
  const quantities = featureQuantities(features);
  const requested = Object.values(quantities).filter((n) => n > 0);
  const amounts = requested.map((n) => extendedAmount(decimal(n), null));
  const total =
    amounts.length && amounts.every((v): v is bigint => v !== null)
      ? show(amounts.reduce((a, b) => a + b, 0n))
      : null;
  return { features: quantities, featureCharge: total, calculatorVersion };
}
function scenario(p: PlanInput, card: RateCard, mode: "base" | "stress", customers: number) {
  const stress = mode === "stress";
  const cohort = BigInt(customers);
  const attempts = decimal(stress ? p.stressAttempts : p.baseAttempts);
  const lines: Line[] = [];
  const missing: string[] = [];
  const capacity: { engine: string; demand: string; available: string; feasible: boolean }[] = [];
  let cost = 0n;
  const inPeriod =
    card.effectiveFrom <= p.asOf && (!card.effectiveTo || p.asOf <= card.effectiveTo);
  function amount(group: string, component: string, quantity: bigint, rate: string | null) {
    const applicable = inPeriod ? rate : null;
    const value = extendedAmount(quantity, applicable);
    lines.push({
      group,
      component,
      quantity: show(quantity),
      unitRate: applicable,
      cost: value === null ? null : show(value),
    });
    if (value === null) missing.push(group + " / " + component);
    return value;
  }
  function charge(group: string, key: string, units: bigint, rate: string | null) {
    cost += amount(group, key, units, rate) ?? 0n;
  }
  const calls = (e: (typeof engines)[number]) =>
    observationUnits(p.engines[e].responses, p.locales, p.samples) * cohort * attempts;
  for (const e of engines) {
    const supply =
      positive(BigInt(p.engines[e].capacity - p.engines[e].otherDaily)) * BigInt(p.days) * scale;
    capacity.push({
      engine: e,
      demand: show(calls(e)),
      available: show(supply),
      feasible: calls(e) <= supply,
    });
  }
  if (p.globalDaily !== null) {
    const booked = engines.reduce((n, e) => n + BigInt(p.engines[e].otherDaily), 0n);
    const available = positive(BigInt(p.globalDaily) - booked) * BigInt(p.days) * scale;
    const demand = engines.reduce((n, e) => n + calls(e), 0n);
    capacity.push({
      engine: "all engines",
      demand: show(demand),
      available: show(available),
      feasible: demand <= available,
    });
  }
  for (const e of models) {
    const w = p.engines[e],
      r = card[e],
      count = calls(e),
      group = e + " / " + r.model;
    charge(
      group,
      "uncached input (million tokens)",
      (count * BigInt(w.inputTokens - w.cachedTokens - w.cacheWriteTokens)) / 1000000n,
      r.input,
    );
    charge(
      group,
      "cached input (million tokens)",
      (count * BigInt(w.cachedTokens)) / 1000000n,
      r.cached,
    );
    charge(
      group,
      "cache writes (million tokens)",
      (count * BigInt(w.cacheWriteTokens)) / 1000000n,
      r.cacheWrite,
    );
    charge(
      group,
      "output including thinking (million tokens)",
      (count * BigInt(w.outputTokens + w.thinkingTokens)) / 1000000n,
      r.output,
    );
    const tools = count * BigInt(stress ? w.stressTools : w.baseTools);
    charge(
      group,
      "paid tool actions",
      positive(tools - (e === "gemini" ? decimal(p.groundingAllowance) : 0n)),
      r.tool,
    );
  }
  charge("serper", "search", calls("serper"), card.serper);
  const dfs = stress ? p.stressMode : p.baseMode;
  charge("dataforseo", dfs, calls("dataforseo"), card[dfs]);
  const features = featureQuantities(p);
  const credits = BigInt(features.pages) * BigInt(p.creditsPerPage) * cohort;
  let incremental = credits;
  if (p.crawlMode === "pack") {
    // Existing prepaid capacity is shared across the cohort. Model one newly
    // purchased pack only if that remainder is exhausted, then incremental usage.
    const uncovered = positive(credits - BigInt(p.packRemaining));
    // Attribute the consumed portion of an already-purchased pack at its supplied unit cost.
    const packedRate =
      card.packPrice === null ? null : show(decimal(card.packPrice) / BigInt(card.packCredits));
    charge("crawl", "allocated prepaid credits", (credits - uncovered) * scale, packedRate);
    charge("crawl", "one shared pack", uncovered > 0n ? scale : 0n, card.packPrice);
    incremental = positive(uncovered - BigInt(card.packCredits));
  }
  charge("crawl", "incremental credits", incremental * scale, card[mode].page);
  charge("studio", "documents", decimal(features.documents) * cohort, card[mode].studio);
  charge("grader", "fresh scans", decimal(features.scans) * cohort, card[mode].grader);
  charge("review", "explicit reviews", decimal(features.reviews) * cohort, card[mode].review);
  charge(
    "resources",
    "allocated infrastructure",
    cohort * (stress ? decimal(p.stressInfraFactor) : scale),
    p.infra,
  );
  charge("resources", "storage GB-month", decimal(p.storageGbMonths) * cohort, card.storageGbMonth);
  charge("resources", "compute hours", decimal(p.computeHours) * cohort, card.computeHour);
  charge(
    "resources",
    "attributable support hours",
    decimal(p.supportHours) * cohort,
    card.supportHour,
  );
  const costComplete = missing.length === 0;
  const retainedPrice = scale - decimal(p.discount);
  const revenue = mul(decimal(p.price), retainedPrice) * cohort;
  const fees = [
    amount("Stripe", "payment", revenue, card.paymentRate),
    amount("Stripe", "Billing", p.billingApplies ? revenue : 0n, card.billingRate),
    amount(
      "Stripe",
      "transactions",
      revenue ? decimal(p.paymentCount) * cohort : 0n,
      card.transactionFee,
    ),
  ];
  const fee = fees.reduce<bigint>((sum, x) => sum + (x ?? 0n), 0n);
  const complete = missing.length === 0;
  const contribution = revenue - cost - fee;
  const denominator =
    inPeriod && card.paymentRate !== null && (!p.billingApplies || card.billingRate !== null)
      ? mul(
          retainedPrice,
          scale -
            decimal(stress ? p.stressTarget : p.target) -
            decimal(card.paymentRate) -
            (p.billingApplies ? decimal(card.billingRate!) : 0n),
        )
      : 0n;
  const priceNumerator =
    card.transactionFee === null
      ? null
      : (cost + (decimal(p.paymentCount) * cohort * decimal(card.transactionFee)) / scale) * 100n;
  const minimum =
    complete && denominator > 0n && priceNumerator !== null
      ? (((priceNumerator + denominator * cohort - 1n) / (denominator * cohort)) * scale) / 100n
      : null;
  const warnings: string[] = [];
  if (!inPeriod) warnings.push("Select a rate card effective on the simulation date.");
  if (!complete)
    warnings.push("Supply evidence for the unpriced components before relying on a total.");
  if (denominator <= 0n)
    warnings.push("Review the target margin and payment rates before setting a minimum price.");
  if (
    revenue &&
    complete &&
    ratio(contribution, revenue) < decimal(stress ? p.stressTarget : p.target)
  )
    warnings.push("Reduce allowances or review the proposed price to meet the margin target.");
  for (const [group, limit] of Object.entries(p.budgets)) {
    if (limit === null) continue;
    const floor = lines
      .filter((l) => l.group === group && l.cost !== null)
      .reduce((sum, l) => sum + decimal(l.cost!), 0n);
    if (floor > decimal(limit) * cohort)
      warnings.push(group + " exceeds its feature budget. Review volume or allocation.");
    else if (floor > 0n && floor >= mul(decimal(limit) * cohort, decimal(p.alertFraction)))
      warnings.push(group + " reached its configured budget alert threshold.");
  }
  if (p.spendLimit !== null && cost > decimal(p.spendLimit) * cohort)
    warnings.push("Known provider and resource costs exceed the configured spend ceiling.");
  if (capacity.some((e) => !e.feasible))
    warnings.push("Reduce planned observations or verify additional shared engine capacity.");
  return {
    lines,
    capacity,
    missing,
    warnings,
    complete,
    knownCostFloor: show(cost),
    providerInfra: costComplete ? show(cost) : null,
    fee: fees.every((f) => f !== null) ? show(fee) : null,
    knownTotalFloor: show(cost + fee),
    total: complete ? show(cost + fee) : null,
    grossMargin: costComplete && revenue ? show(ratio(revenue - cost, revenue)) : null,
    contribution: complete ? show(contribution) : null,
    contributionMargin: complete && revenue ? show(ratio(contribution, revenue)) : null,
    effectiveFee: fees.every((f) => f !== null) && revenue ? show(ratio(fee, revenue)) : null,
    minimumPrice: minimum === null ? null : show(minimum),
  };
}
export function simulate(plan: PlanInput, card: RateCard) {
  const base = scenario(plan, card, "base", 1),
    stress = scenario(plan, card, "stress", 1);
  const sensitivity = [1, 10, 100, 1000].map((customers) => {
    const b = customers === 1 ? base : scenario(plan, card, "base", customers);
    const s = customers === 1 ? stress : scenario(plan, card, "stress", customers);
    return {
      customers,
      baseCost: b.providerInfra,
      baseContribution: b.contribution,
      stressCost: s.providerInfra,
      stressContribution: s.contribution,
      baseCapacity: b.capacity,
      stressCapacity: s.capacity,
    };
  });
  return {
    proposedCredits: weightedUnits(plan).toString(),
    observations: responseCount(plan).toString(),
    calculatorVersion,
    classification: "illustrative",
    actualReconciledCost: null,
    rateVersion: plan.rateVersion,
    asOf: plan.asOf,
    base,
    stress,
    sensitivity,
    featureWarnings: featureKeys
      .filter((k) => plan.features[k] !== "off" && plan.readiness[k] !== "implemented")
      .map((k) => k + " is " + plan.readiness[k] + ". Verify readiness before advertising access."),
  };
}

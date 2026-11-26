import { describe, it, expect } from "vitest";
import { benchmarkCard, benchmarkPlan, cardInput, planInput } from "../src/services/meter/model.js";
import { simulate } from "../src/services/meter/calculator.js";
export const brand = () =>
  benchmarkPlan({
    family_slug: "brand-49",
    tier: "$49",
    segment: "individual_brand",
    cadence: "monthly",
    price_usd: "49.00",
    cycles: 195,
    crawl_pages: 300,
    studio_documents: 5,
    grader_scans: 1,
    explicit_reviews: 3,
    brands: 1,
    seats: 1,
    source_row: { allocated_infra: "3.0" },
  });
describe("canonical draft simulator", () => {
  it("reproduces both exact v4 benchmarks from disjoint inputs", () => {
    const p = brand(),
      b = simulate(p, benchmarkCard);
    expect(b.base).toMatchObject({
      providerInfra: "12.04585",
      fee: "2.064",
      contribution: "34.89015",
      minimumPrice: "46.77",
    });
    expect(b.stress).toMatchObject({ providerInfra: "20.4389625", contribution: "26.4970375" });
    expect(b).toMatchObject({
      proposedCredits: "7020",
      observations: "780",
      actualReconciledCost: null,
    });
    expect(simulate({ ...p, discount: "0.10" }, benchmarkCard).base).toMatchObject({
      fee: "1.8876",
      contribution: "30.16655",
      minimumPrice: "51.97",
    });
    const agency = {
      ...p,
      price: "299",
      cycles: 1140,
      pages: 1200,
      documents: 15,
      scans: 8,
      reviews: 10,
      infra: "20",
    };
    for (const [k, e] of Object.entries(agency.engines))
      e.responses = k === "openrouter" ? 0 : 1140;
    expect(simulate(agency, benchmarkCard).base).toMatchObject({
      providerInfra: "71.6742",
      fee: "11.064",
      contribution: "216.2618",
    });
  });
  it("keeps a known subtotal and propagates unknowns only for consumed units", () => {
    const p = brand();
    p.engines.openrouter.responses = 1;
    const r = simulate(p, benchmarkCard);
    expect(r.base).toMatchObject({
      knownCostFloor: "12.04585",
      providerInfra: null,
      total: null,
      contribution: null,
      minimumPrice: null,
      complete: false,
    });
    expect(r.base.missing.every((k) => k.startsWith("openrouter"))).toBe(true);
    p.engines.openrouter.responses = 0;
    const f = simulate(p, { ...benchmarkCard, transactionFee: null }).base;
    expect(f).toMatchObject({
      providerInfra: "12.04585",
      knownTotalFloor: "13.80985",
      fee: null,
      total: null,
      minimumPrice: null,
    });
    expect(simulate({ ...p, asOf: "2027-01-01" }, benchmarkCard).base.total).toBeNull();
    expect(simulate({ ...p, target: "1" }, benchmarkCard).base.minimumPrice).toBeNull();
  });
  it("allocates shared grounding and packed credits once across the cohort", () => {
    const p = brand();
    p.groundingAllowance = 234;
    p.crawlMode = "pack";
    p.packRemaining = 0;
    const card = { ...benchmarkCard, packPrice: "2", packCredits: 1000 };
    const result = simulate(p, card);
    expect(
      result.base.lines.find(
        (x) => x.group.startsWith("gemini") && x.component === "paid tool actions",
      )?.cost,
    ).toBe("0");
    expect(result.base.lines.find((x) => x.component === "one shared pack")?.cost).toBe("2");
    // Ten baseline customers: 120.4585 - 7.5 incremental + 2 pack + 5 overage - 3.276 shared grounding.
    expect(result.sensitivity[1].baseCost).toBe("116.6825");
    expect(result.sensitivity[2].baseCapacity.find((x) => x.engine === "gemini")).toMatchObject({
      demand: "23400",
      available: "3000",
      feasible: false,
    });
  });
  it("prices cached tokens without rebilling input; includes thinking and only enabled engines", () => {
    const p = brand();
    p.engines.openai.cachedTokens = 2000;
    p.engines.openai.thinkingTokens = 100;
    p.engines.dataforseo.responses = 0;
    p.baseMode = "live";
    p.engines.openai.otherDaily = 99;
    const r = simulate(p, benchmarkCard).base;
    const lines = r.lines.filter((l) => l.group.startsWith("openai"));
    expect(lines.map((l) => l.cost)).toEqual(["0", "0.00468", "0", "0.0702", "2.34"]);
    expect(r.capacity[0]).toMatchObject({ available: "30", feasible: false });
    expect(r.lines.find((l) => l.group === "dataforseo")?.cost).toBe("0");
  });
  it("allocates prepaid use once and warns about shared constraints and feature budgets", () => {
    const p = brand();
    p.crawlMode = "pack";
    p.packRemaining = 500;
    p.globalDaily = 20;
    p.budgets.crawl = "0.5";
    const b = simulate(p, { ...benchmarkCard, packCredits: 1000, packPrice: "2" }).base;
    expect(b.lines.find((l) => l.component === "allocated prepaid credits")?.cost).toBe("0.6");
    expect(b.lines.find((l) => l.component === "one shared pack")?.cost).toBe("0");
    expect(b.warnings.some((w) => w.includes("crawl exceeds"))).toBe(true);
    expect(b.capacity.find((c) => c.engine === "all engines")).toMatchObject({
      demand: "936",
      available: "600",
      feasible: false,
    });
    p.engines.openai.cacheWriteTokens = 10;
    expect(simulate(p, benchmarkCard).base.missing).toContain(
      "openai / gpt-6-luna / cache writes (million tokens)",
    );
  });
  it("rejects unsafe decimals, unknown keys, gated advertisements and hostile text", () => {
    for (const price of ["-1", "1e2", "NaN", "Infinity", "0.001", "1; DROP TABLE", "1000000000"])
      expect(planInput.safeParse({ ...brand(), price }).success).toBe(false);
    const p = brand();
    p.features.studio = "included";
    expect(planInput.safeParse(p).success).toBe(false);
    expect(planInput.safeParse({ ...brand(), label: "<script>alert(1)</script>" }).success).toBe(
      false,
    );
    expect(planInput.safeParse({ ...brand(), customer_charge_enabled: true }).success).toBe(false);
    expect(cardInput.safeParse({ ...benchmarkCard, paymentRate: "1.1" }).success).toBe(false);
    expect(cardInput.safeParse({ ...benchmarkCard, apiKey: "private" }).success).toBe(false);
  });
});

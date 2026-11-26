import { describe, expect, it } from "vitest";
import {
  calculateFairShare,
  calculateHeadToHead,
  calculateShareOfVoice,
  isBrandedPrompt,
  metricValue,
} from "../src/services/analytics/competitor-metrics.service.js";

describe("competitor metric calculations", () => {
  it("calculates share of voice and fair share as 0-1 ratios", () => {
    const visibility = new Map([
      ["brand", 0.6],
      ["competitor", 0.3],
    ]);

    expect(calculateShareOfVoice(visibility, "brand", 10).value).toBeCloseTo(2 / 3);
    expect(calculateShareOfVoice(visibility, "competitor", 10).value).toBeCloseTo(1 / 3);
    expect(calculateFairShare(1, 10).value).toBe(0.5);
  });

  it("uses prompt-level outcomes, tie bands, and excludes neither prompts", () => {
    const record = calculateHeadToHead([
      { promptId: "win", brandVisibility: 0.8, competitorVisibility: 0.2, n: 10 },
      { promptId: "loss", brandVisibility: 0.1, competitorVisibility: 0.8, n: 10 },
      { promptId: "tie", brandVisibility: 0.6, competitorVisibility: 0.55, n: 10 },
      { promptId: "neither", brandVisibility: 0, competitorVisibility: 0, n: 10 },
      { promptId: "win-2", brandVisibility: 1, competitorVisibility: 0, n: 10 },
      { promptId: "win-3", brandVisibility: 0.7, competitorVisibility: 0.1, n: 10 },
      { promptId: "tie-2", brandVisibility: 0.4, competitorVisibility: 0.35, n: 10 },
    ]);

    expect(record.prompts.map((prompt) => prompt.outcome)).toEqual([
      "win",
      "loss",
      "tie",
      "neither",
      "win",
      "win",
      "tie",
    ]);
    expect(record.qualifyingPrompts).toBe(6);
    expect(record.winRate.value).toBe(0.5);
  });

  it("gates numeric values below three and marks samples under five low confidence", () => {
    expect(metricValue(0.7, 2, "observed").value).toBeNull();
    expect(metricValue(0.7, 2, "observed").low_confidence).toBe(true);

    const lowConfidence = metricValue(0.7, 4, "observed");
    expect(lowConfidence.value).toBe(0.7);
    expect(lowConfidence.low_confidence).toBe(true);

    const position = metricValue(2.4, 4, "observed", { minimumSample: 5 });
    expect(position.value).toBeNull();
  });

  it("does not publish a head-to-head rate before five qualifying prompts", () => {
    const record = calculateHeadToHead([
      { promptId: "one", brandVisibility: 1, competitorVisibility: 0, n: 5 },
      { promptId: "two", brandVisibility: 1, competitorVisibility: 0, n: 5 },
      { promptId: "three", brandVisibility: 0, competitorVisibility: 0, n: 5 },
    ]);

    expect(record.qualifyingPrompts).toBe(2);
    expect(record.winRate.value).toBeNull();
  });

  it("detects branded prompts using whole brand and alias terms", () => {
    expect(isBrandedPrompt("Compare Savoir AI with competitors", ["Savoir AI", "Savoir"])).toBe(
      true,
    );
    expect(isBrandedPrompt("Savoirly's best alternatives", ["Savoir"])).toBe(false);
    expect(isBrandedPrompt("Best tools for GEO", ["Savoir", "Savoir AI"])).toBe(false);
  });
});

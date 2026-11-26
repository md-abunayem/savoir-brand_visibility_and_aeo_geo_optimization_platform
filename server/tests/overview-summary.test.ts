import { describe, expect, it } from "vitest";
import {
  toVisibilityOverviewSummary,
  toVisibilityTrendSummary,
} from "../src/routes/visibility.routes.js";

describe("overview summary responses", () => {
  it("keeps the visibility overview fields consumed by the dashboard", () => {
    const engine = {
      engine: "gemini" as const,
      name: "Gemini",
      visibilityRate: 0.64,
      n: 100,
      rawResponses: ["not returned"],
    };
    const metric = {
      value: 0.62,
      label: "Observed" as const,
      n: 10,
      confidenceTier: "adequate" as const,
      confidenceLabel: "Adequate sample",
      displayable: true,
    };
    const summary = toVisibilityOverviewSummary({
      composite: { score: 69, grade: "C" },
      metrics: {
        visibilityRate: metric,
        shareOfVoice: { ...metric, value: 0.31 },
        citationRate: { ...metric, value: 0.38 },
      },
      sampleSummary: { brandCitedRuns: 38, runsWithCitations: 100 },
      competitors: [{ name: "Atlas", evidence: "not returned" }],
      engines: [engine],
    });

    expect(summary).toEqual({
      composite: { score: 69, grade: "C" },
      metrics: {
        visibilityRate: metric,
        shareOfVoice: { ...metric, value: 0.31 },
        citationRate: { ...metric, value: 0.38 },
      },
      sampleSummary: { brandCitedRuns: 38, runsWithCitations: 100 },
      competitorsCount: 1,
      engines: [{ engine: "gemini", name: "Gemini", visibilityRate: 0.64, n: 100 }],
    });
  });

  it("omits trend fields not used by the dashboard chart", () => {
    const point = {
      date: "2026-11-15",
      visibilityRate: 0.62,
      sampleSize: 10,
      shareOfVoice: 0.31,
      fullAnswerData: "not returned",
    };
    expect(
      toVisibilityTrendSummary({
        points: [point],
      }),
    ).toEqual({
      points: [{ date: "2026-11-15", visibilityRate: 0.62, sampleSize: 10 }],
    });
  });
});

import { it, expect } from "vitest";
import { quoteSelection } from "../src/services/meter/customer.js";
const selection = {
  engines: ["openai", "google_ai_mode", "gemini"],
  markets: [
    { country: "US", language: "en" },
    { country: "CA", language: "fr" },
  ],
  prompts: 2,
  samples: 3,
  features: { pages: 5, reviews: 1 },
};
it("quotes each selected market and engine using legacy units and exposes only configured model targets", () => {
  const quote = quoteSelection(selection, [
    { engine: "openai", model: "gpt-fixture", configured: true },
    { engine: "google_ai_mode", model: "surface", configured: true },
    { engine: "gemini", model: "unavailable", configured: false },
  ]);
  expect(quote.credits).toBe(36);
  expect(quote.rows).toHaveLength(6);
  expect(quote.rows.every((r) => r.credits === 6)).toBe(true);
  expect(quote.rows.map((r) => r.model)).toEqual([
    "gpt-fixture",
    "gpt-fixture",
    null,
    null,
    null,
    null,
  ]);
  expect(quote.featureCharge).toBeNull();
  expect(quote.features).toEqual({ pages: 5, documents: 0, scans: 0, reviews: 1 });
  expect(quote).not.toHaveProperty("providerInfra");
  expect(Date.parse(quote.expiresAt)).toBeGreaterThan(Date.now());
});
it("rejects duplicated market pairs, negative quotas, and injected finance inputs", () => {
  for (const invalid of [
    { markets: [selection.markets[0], selection.markets[0]] },
    { features: { pages: -1 } },
    { unitPrice: "10" },
    { engines: ["openai", "openai"] },
  ])
    expect(() => quoteSelection({ ...selection, ...invalid }, [])).toThrow();
});

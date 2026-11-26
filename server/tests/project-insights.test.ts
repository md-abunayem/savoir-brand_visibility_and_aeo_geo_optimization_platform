import { expect, it } from "vitest";
import { isBrandedPrompt, setupProgress } from "../src/services/project-insights.js";
it("detects names and aliases without matching inside a word", () => {
  expect(isBrandedPrompt("Compare SAVOIR and others", ["Savoir"])).toBe(true);
  expect(isBrandedPrompt("Savoire faire", ["Savoir"])).toBe(false);
});
it("counts saved setup steps without counting lifecycle", () => {
  expect(
    setupProgress({
      brandName: "A",
      domain: "a.example",
      markets: [{}],
      activePrompts: 0,
      launches: 0,
      lifecycle: "active",
    }),
  ).toMatchObject({ completed: 2, total: 4 });
});

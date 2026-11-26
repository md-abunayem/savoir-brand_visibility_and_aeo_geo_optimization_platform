import { describe, it, expect } from "vitest";
import { scoreReadiness } from "../src/services/axo/readiness.js";
describe("AXO modeled readiness", () => {
  it("does not convert fetch failures into zero scores or fabricate a total", () => {
    const result = scoreReadiness(null, null, null);
    expect(result.score).toBeNull();
    expect(result.areas.every((area) => area.score === null)).toBe(true);
  });
  it("applies the five weights exactly", () => {
    const result = scoreReadiness("", 1, "");
    expect(result.areas.map((area) => area.score)).toEqual([100, 0, 0, 0, 0]);
    expect(result.score).toBe(25);
    expect(result.areas.reduce((sum, area) => sum + area.weight!, 0)).toBe(100);
  });
  it("derives content, schema and action scores from observed HTML", () => {
    const html =
      "<title>Test</title><h1>Test</h1><p>" +
      "word ".repeat(400) +
      '</p><script type="application/ld+json">{"@context":"https://schema.org","@type":"SearchAction"}</script>';
    const result = scoreReadiness(
      html,
      1,
      "# Test\n> A description long enough for the validator.\n## Documentation\n- [Docs](/docs): Documentation",
    );
    expect(result.score).toBe(100);
  });
});

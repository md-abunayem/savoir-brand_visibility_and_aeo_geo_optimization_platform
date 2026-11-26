import { describe, expect, it } from "vitest";
import {
  candidateDiscoverySchema,
  candidateListQuerySchema,
  competitorQuerySchema,
  exportCompetitorQuerySchema,
} from "../src/validations/competitor.validation.js";

describe("competitor analytics query validation", () => {
  it("parses boolean query values without treating the string false as true", () => {
    expect(
      competitorQuerySchema.parse({ query: { nonBrandedOnly: "false" } }).query.nonBrandedOnly,
    ).toBe(false);
    expect(
      exportCompetitorQuerySchema.parse({
        query: { nonBrandedOnly: "true" },
      }).query.nonBrandedOnly,
    ).toBe(true);
  });

  it("supports branded inclusion and discovery source/status filters", () => {
    expect(
      competitorQuerySchema.parse({
        query: { nonBrandedOnly: "false", includeBranded: "true" },
      }).query,
    ).toMatchObject({ nonBrandedOnly: false, includeBranded: true });
    expect(
      candidateListQuerySchema.parse({
        query: { status: "needs_review", source: "cited_domains" },
      }).query,
    ).toMatchObject({ status: "needs_review", source: "cited_domains" });
    expect(
      candidateDiscoverySchema.parse({
        body: { source: "cited_domains" },
      }).body.source,
    ).toBe("cited_domains");
  });
});

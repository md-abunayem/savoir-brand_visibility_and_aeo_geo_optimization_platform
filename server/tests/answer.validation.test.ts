import { describe, expect, it } from "vitest";
import { listAnswersQuerySchema } from "../src/validations/answer.validation.js";

describe("answer query validation", () => {
  it("accepts supported answer feature and mention filters", () => {
    expect(
      listAnswersQuerySchema.parse({
        feature: "web_search",
        brandMentioned: "true",
        competitorMentioned: "false",
      }),
    ).toMatchObject({
      feature: "web_search",
      brandMentioned: "true",
      competitorMentioned: "false",
    });
  });

  it("rejects unsupported answer features", () => {
    expect(() => listAnswersQuerySchema.parse({ feature: "unknown" })).toThrow();
  });
});

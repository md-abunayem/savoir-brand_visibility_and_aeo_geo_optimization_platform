import { describe, expect, it } from "vitest";
import { normalizeUsage } from "../src/services/meter/provider-usage.js";

describe("disjoint provider evidence", () => {
  it("counts OpenAI actions rather than query strings and charges inclusive output once", () => {
    const r = normalizeUsage(
      "openai.responses",
      {
        model: "returned-42",
        id: "private-id",
        usage: {
          input_tokens: 120,
          input_tokens_details: { cached_tokens: 20 },
          output_tokens: 50,
          output_tokens_details: { reasoning_tokens: 35 },
          total_tokens: 170,
        },
        output: [
          { type: "web_search_call", action: { type: "search", queries: ["secret", "secret2"] } },
          { type: "web_search_call", action: { type: "open_page" } },
          { type: "message", content: "private answer" },
        ],
      },
      "key",
      true,
    );
    expect(r.units).toEqual({
      input_uncached: 100,
      input_cached: 20,
      output_billed: 50,
      web_calls: 2,
    });
    expect(r.detail.reasoning).toBe(35);
    expect(r.returnedModel).toBe("returned-42");
    for (const privateText of ["secret", "private answer", "private-id"])
      expect(JSON.stringify(r)).not.toContain(privateText);
  });
  it("keeps Gemini thinking disjoint from candidates and account grounding unresolved", () => {
    const r = normalizeUsage(
      "gemini.generate",
      {
        modelVersion: "returned",
        usageMetadata: {
          promptTokenCount: 60,
          cachedContentTokenCount: 5,
          candidatesTokenCount: 10,
          thoughtsTokenCount: 20,
          totalTokenCount: 90,
        },
        candidates: [{ groundingMetadata: { webSearchQueries: ["x", "y"] } }],
      },
      null,
      true,
    );
    expect(r.units).toEqual({
      input_uncached: 55,
      input_cached: 5,
      output_billed: 30,
      grounding_billed_queries: null,
    });
    expect(r.detail.groundingQueries).toBe(2);
    expect(
      normalizeUsage(
        "gemini.generate",
        { usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 5, totalTokenCount: 8 } },
        null,
        false,
      ).units.output_billed,
    ).toBe(5);
    expect(normalizeUsage("gemini.generate", {}, null, true).units.output_billed).toBeNull();
  });
  it("keeps missing credit and embedding evidence unknown and never doubles task costs", () => {
    expect(
      normalizeUsage("serper.overview", { aiOverview: {} }, null, false).units.serper_credits,
    ).toBeNull();
    expect(
      normalizeUsage("serper.overview", { credits: 1 }, null, false).units.serper_credits,
    ).toBe(1);
    expect(
      normalizeUsage("firecrawl.scrape", { data: { metadata: { creditsUsed: 3 } } }, null, false)
        .units.crawl_credits,
    ).toBe(3);
    expect(
      normalizeUsage(
        "dataforseo.live",
        { cost: "0.005", tasks: [{ id: "task", cost: "0.005", status_code: 20000 }] },
        null,
        false,
      ),
    ).toMatchObject({ reportedUsd: "0.005", returnedModel: null, units: { live_tasks: 1 } });
    expect(
      normalizeUsage("gemini.embed", { embeddings: [{ values: [1, 2, 3] }] }, null, false).units
        .embedding_tokens,
    ).toBeNull();
    expect(
      normalizeUsage(
        "openrouter.chat",
        {
          model: "vendor/model",
          usage: { completion_tokens: 20, completion_tokens_details: { reasoning_tokens: 10 } },
        },
        null,
        true,
      ),
    ).toMatchObject({
      returnedModel: "vendor/model",
      units: { output_billed: 20, native_search: null },
    });
  });
});

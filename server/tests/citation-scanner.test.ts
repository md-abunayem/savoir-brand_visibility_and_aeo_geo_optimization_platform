import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { CitationService } from "../src/services/analytics/citation.service.js";

describe("citation scanner", () => {
  it("checks cited pages with bounded concurrency and records failures", async () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({
      citation_id: `${i}`,
      url: `https://example.com/${i}`,
      normalized_url: `https://example.com/${i}`,
      domain: "example.com",
    }));
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("FROM public.projects"))
        return { rows: [{ id: "p", domain: "example.com" }] };
      if (sql.includes("SELECT DISTINCT ON")) return { rows };
      if (sql.includes("INSERT INTO public.broken_citations")) return { rows: [{ id: "broken" }] };
      throw new Error(`Unexpected query: ${sql}`);
    });
    let active = 0;
    let maxActive = 0;
    const fetcher = vi.fn<typeof fetch>(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return new Response(null, { status: 404 });
    });
    const service = new CitationService({ query } as unknown as Pool, fetcher);
    const result = await service.detectBrokenBrandCitations({ tenantId: "t", userId: "u" }, "p");
    expect(result.checkedCount).toBe(8);
    expect(result.brokenCount).toBe(8);
    expect(maxActive).toBe(5);
  });
});

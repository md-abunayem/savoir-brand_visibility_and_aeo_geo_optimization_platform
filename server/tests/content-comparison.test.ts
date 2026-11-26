import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/services/publishing/public-http.js", () => ({ publicHttpsRequest: request }));
import { ContentService } from "../src/services/content/content.service.js";

describe("content page comparison", () => {
  it("scores the actual fetched pages and requires the owned domain", async () => {
    const pool = {
      query: vi
        .fn()
        .mockResolvedValue({ rows: [{ id: "p", brandName: "Acme", domain: "acme.example" }] }),
    } as unknown as Pool;
    request.mockImplementation(
      async (url: URL) =>
        new Response(
          url.hostname === "acme.example"
            ? "<html><title>Owned</title><h1>Owned</h1><p>Short page.</p></html>"
            : "<html><title>Rival</title><h1>Rival</h1><h2>Details</h2><p>Detailed evidence based comparison.</p></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        ),
    );
    const service = new ContentService(pool);
    const comparison = await service.comparePageAgainstCompetitor(
      "t",
      "p",
      "https://acme.example/page",
      "https://rival.example/page",
    );
    expect(request).toHaveBeenCalledTimes(2);
    expect(comparison.wordCountDelta).toBeLessThan(0);
    await expect(
      service.comparePageAgainstCompetitor(
        "t",
        "p",
        "https://other.example/page",
        "https://rival.example/page",
      ),
    ).rejects.toMatchObject({ code: "INVALID_OWNED_URL" });
  });
});

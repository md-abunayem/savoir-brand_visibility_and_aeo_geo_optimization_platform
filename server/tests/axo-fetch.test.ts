import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Pool } from "pg";
vi.mock("../src/services/publishing/public-http.js", () => ({ publicHttpsRequest: vi.fn() }));
import { publicHttpsRequest } from "../src/services/publishing/public-http.js";
import { fetchWebsite, websiteOrigin } from "../src/services/axo/website-fetch.js";
import { AxoService } from "../src/services/axo/axo.service.js";
const request = vi.mocked(publicHttpsRequest);
const pool = {
  query: vi.fn().mockResolvedValue({ rows: [{ domain: "https://example.com/path", id: "p" }] }),
} as unknown as Pool;
beforeEach(() => request.mockReset());
describe("AXO website fetching", () => {
  it("normalizes a project URL to its HTTPS origin", () => {
    expect(websiteOrigin("http://example.com/path")).toBe("https://example.com");
  });
  it("follows a canonical redirect through the public HTTP helper", async () => {
    request
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: "https://www.example.com/robots.txt" },
        }),
      )
      .mockResolvedValueOnce(new Response("User-agent: *\nDisallow: /"));
    const result = await new AxoService(pool).fetchLiveRobots("t", "p");
    expect(request.mock.calls[1]?.[0].href).toBe("https://www.example.com/robots.txt");
    expect(result.rules.GPTBot).toBe("disallowed");
    expect(result.statusCode).toBe(200);
  });
  it("rejects an HTTPS downgrade redirect", async () => {
    request.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "http://example.com/file" } }),
    );
    await expect(fetchWebsite(new URL("https://example.com"), 1000)).rejects.toThrow("HTTPS");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("reports network failures rather than presenting an empty live file", async () => {
    request.mockRejectedValueOnce(new Error("timeout"));
    await expect(new AxoService(pool).fetchLiveRobots("t", "p")).rejects.toMatchObject({
      code: "ROBOTS_FETCH_FAILED",
    });
  });
  it("distinguishes a missing text file from an HTML fallback page", async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect((await new AxoService(pool).fetchLiveRobots("t", "p")).statusCode).toBe(404);
    request.mockResolvedValueOnce(new Response("<!doctype html><html>Not found</html>"));
    await expect(new AxoService(pool).fetchLiveRobots("t", "p")).rejects.toMatchObject({
      code: "ROBOTS_FETCH_FAILED",
    });
  });
  it("fetches and validates llms.txt and checks the full file", async () => {
    request
      .mockResolvedValueOnce(
        new Response(
          "# Example\n> A descriptive overview of this website.\n## Docs\n- [Docs](https://example.com/docs): Documentation",
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const result = await new AxoService(pool).validateLiveLlms("t", "p");
    expect(request.mock.calls[0]?.[0].href).toBe("https://example.com/llms.txt");
    expect(result.validation.totalLinks).toBe(1);
    expect(result.fullTxtAvailable).toBe(true);
  });
});

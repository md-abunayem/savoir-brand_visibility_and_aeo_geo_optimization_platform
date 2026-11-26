import { test, expect } from "@playwright/test";

test("citation intelligence uses the API contract across its tabs and actions", async ({ page }) => {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    calls.push(`${request.method()} ${path}${url.search}`);
    let data: unknown;
    if (path.endsWith("/auth/me")) data = { user: { id: "u", name: "Test", email: "test@example.com" } };
    else if (path === "/v1/projects") data = { projects: [{ id: "p", tenantId: "t", brandName: "Northstar", domain: "northstar.example", status: "active" }], nextCursor: null };
    else if (path.endsWith("/auth/csrf")) data = { csrfToken: "token" };
    else if (path.endsWith("/citations")) data = { summary: { totalCitationsCount: 4, uniqueDomainsCount: 1, uniquePagesCount: 1, brandCitationRate: { value: 0.5, ciLow: 0.2, ciHigh: 0.8, confidenceLabel: "Low confidence", n: 4 }, sourceTypeDistribution: { news_media: { count: 4, share: 1 } }, gapsCount: 1, brokenCitationsCount: 1 } };
    else if (path.endsWith("/domains")) data = [{ domain: "news.example", sourceType: "news_media", citationCount: 4, citationShare: 1, distinctPagesCount: 1, engines: ["gemini"], trendStatus: "new", delta: 4, isAllowed: true, isDenied: false, citesBrand: false, citesCompetitors: [] }];
    else if (path.endsWith("/pages")) data = [];
    else if (path.endsWith("/gaps")) data = [{ domain: "news.example", pageUrl: "https://news.example/article", sourceType: "news_media", gapRunsCount: 2, opportunityScore: 20, competitorNames: ["Rival"], prompts: [], suggestedAction: "Contact the editor" }];
    else if (path.endsWith("/broken/detect")) data = { checkedCount: 1, brokenCount: 1, brokenCitations: [{ id: "b", url: "https://northstar.example/missing", domain: "northstar.example", statusCode: 404, redirectUrl: null, errorMessage: "HTTP 404", taskStatus: "open" }] };
    else if (path.endsWith("/broken/b")) data = { id: "b", taskStatus: "resolved" };
    else if (path.endsWith("/broken")) data = [{ id: "b", url: "https://northstar.example/missing", domain: "northstar.example", statusCode: 404, redirectUrl: null, errorMessage: "HTTP 404", taskStatus: "open" }];
    else if (path.endsWith("/sources")) data = [];
    else { await route.fulfill({ status: 404, json: { detail: "Resource not found" } }); return; }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/citations?project=p");
  await expect(page.getByText("50.0%", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("news.example", { exact: true }).first()).toBeVisible();
  const initialSummaryCalls = calls.filter(call => call.startsWith("GET ") && call.includes("/citations?")).length;
  await page.getByRole("button", { name: "Citation Gaps", exact: true }).click();
  await expect(page.getByText("Contact the editor")).toBeVisible();
  await page.getByRole("button", { name: /Broken Citations/ }).last().click();
  await expect(page.getByText("HTTP ERROR")).toBeVisible();
  await page.locator("select").filter({ has: page.locator('option[value="ignored"]') }).selectOption("resolved");
  await expect.poll(() => calls.some(call => call.startsWith("PATCH ") && call.includes("/broken/b"))).toBe(true);
  await page.getByRole("button", { name: "Source Overrides" }).click();
  await expect.poll(() => calls.some(call => call.includes("/citations/sources"))).toBe(true);
  expect(calls.filter(call => call.startsWith("GET ") && call.includes("/citations?")).length).toBe(initialSummaryCalls);
  expect(calls.some(call => call.includes("/citations/overview"))).toBe(false);
  expect(errors).toEqual([]);
});


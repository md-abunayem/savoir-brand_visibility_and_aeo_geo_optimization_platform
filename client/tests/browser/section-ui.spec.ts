import { expect, test, type Page } from "@playwright/test";

const projectId = "11111111-1111-4111-8111-111111111111";
const tenantId = "22222222-2222-4222-8222-222222222222";
const project = {
  id: projectId,
  tenantId,
  brandName: "Sample Brand",
  domain: "sample.example",
  status: "active",
  description: "",
  aliases: [],
  markets: [{ country: "US", language: "en" }],
};

async function mockWorkspace(page: Page) {
  const state = {
    authRequests: 0,
    comparisons: 0,
    competitorQueries: [] as string[],
    competitorPaths: [] as string[],
    answerQueries: [] as string[],
  };
  await page.route("**/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const url = new URL(request.url());
    if (path.includes("/competitors")) {
      state.competitorQueries.push(url.searchParams.toString());
      state.competitorPaths.push(path);
    }
    if (path.includes("/answers")) {
      state.answerQueries.push(url.searchParams.toString());
    }
    let data: unknown = {};

    if (path === "/v1/auth/me") {
      state.authRequests += 1;
      data = {
        user: {
          id: "33333333-3333-4333-8333-333333333333",
          email: "preview@example.test",
          name: "Preview User",
        },
      };
    } else if (path === "/v1/auth/csrf") {
      data = { csrfToken: "test-csrf" };
    } else if (path === "/v1/projects") {
      data = { projects: [project], nextCursor: null };
    } else if (path.endsWith("/competitors/topics")) {
      data = { topics: ["Visibility", "Research"] };
    } else if (path.endsWith("/competitors/leaderboard")) {
      data = {
        items: [
          {
            rank: 1,
            rankDelta: 0,
            entityId: projectId,
            name: "Sample Brand",
            domain: "sample.example",
            isBrand: true,
            competitorType: null,
            visibilityRate: 0.75,
            ciLow: 0.6,
            ciHigh: 0.85,
            shareOfVoice: 0.6,
            fairShare: 0.5,
            positionScore: 0.8,
            avgPosition: 1.5,
            sentimentScore: 0.8,
            citationShare: 0.6,
            headToHeadWinRate: 1,
            metrics: {
              visibilityRate: { value: 0.75, n: 12, ci_low: 0.5, ci_high: 0.9, label: "observed", low_confidence: false },
              shareOfVoice: { value: 0.6, n: 12, ci_low: null, ci_high: null, label: "modeled", low_confidence: false },
              fairShare: { value: 0.5, n: 12, ci_low: null, ci_high: null, label: "modeled", low_confidence: false },
              avgPosition: { value: 1.5, n: 7, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
              sentimentScore: { value: 0.8, n: 7, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
              citationShare: { value: 0.6, n: 12, ci_low: null, ci_high: null, label: "estimated", low_confidence: false },
              headToHeadWinRate: { value: 1, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
            },
          },
          {
            rank: 2,
            rankDelta: -1,
            entityId: "44444444-4444-4444-8444-444444444444",
            name: "ApexScale",
            domain: "apexscale.example",
            isBrand: false,
            competitorType: "direct",
            visibilityRate: 0.5,
            ciLow: 0.35,
            ciHigh: 0.65,
            shareOfVoice: 0.4,
            fairShare: 0.5,
            positionScore: 0.5,
            avgPosition: 2,
            sentimentScore: 0.7,
            citationShare: 0.4,
            headToHeadWinRate: 0.5,
            metrics: {
              visibilityRate: { value: 0.5, n: 12, ci_low: 0.3, ci_high: 0.7, label: "observed", low_confidence: false },
              shareOfVoice: { value: 0.4, n: 12, ci_low: null, ci_high: null, label: "modeled", low_confidence: false },
              fairShare: { value: 0.5, n: 12, ci_low: null, ci_high: null, label: "modeled", low_confidence: false },
              avgPosition: { value: 2, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
              sentimentScore: { value: 0.7, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
              citationShare: { value: 0.4, n: 12, ci_low: null, ci_high: null, label: "estimated", low_confidence: false },
              headToHeadWinRate: { value: 0.5, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
            },
          },
        ],
      };
    } else if (path.endsWith("/competitors/gaps")) {
      data = {
        items: [
          {
            promptId: "55555555-5555-4555-8555-555555555555",
            promptText: "Which visibility tools are best?",
            priority: 3,
            competitorId: "44444444-4444-4444-8444-444444444444",
            competitorName: "ApexScale",
            competitorVis: 0.7,
            brandVis: 0.4,
            gapScore: 6,
            promptWeight: 0.2,
            demandIndex: 50,
            reasons: ["Brand visibility trails competitor"],
            engines: ["openai"],
          },
        ],
      };
    } else if (path.endsWith("/competitors/candidates")) {
      data = { items: [] };
    } else if (
      path.endsWith(
        "/competitors/44444444-4444-4444-8444-444444444444/head-to-head",
      )
    ) {
      data = {
        competitor: {
          id: "44444444-4444-4444-8444-444444444444",
          name: "ApexScale",
          domain: "apexscale.example",
          competitorType: "direct",
        },
        summary: {
          wins: 3,
          losses: 2,
          ties: 1,
          totalPrompts: 6,
          winRate: 50,
          brandVisibilityRate: 0.7,
          competitorVisibilityRate: 0.5,
        },
        prompts: [],
      };
    } else if (path.endsWith("/competitors")) {
      data = {
        items: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            name: "ApexScale",
            domain: "apexscale.example",
            aliases: [],
            competitorType: "direct",
            discoveredVia: "manual",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            metrics: {
              visibilityRate: 0.5,
              shareOfVoice: 40,
              avgPosition: 2,
              sentimentScore: 0.7,
              citationsCount: 2,
              headToHead: { wins: 3, losses: 2, ties: 1, neither: 0, winRate: 0.5 },
              metricDetails: {
                visibilityRate: { value: 0.5, n: 12, ci_low: 0.3, ci_high: 0.7, label: "observed", low_confidence: false },
                avgPosition: { value: 2, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
                sentimentScore: { value: 0.7, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
                citationShare: { value: 0.4, n: 12, ci_low: null, ci_high: null, label: "estimated", low_confidence: false },
                headToHeadWinRate: { value: 0.5, n: 6, ci_low: null, ci_high: null, label: "observed", low_confidence: false },
              },
            },
            status: "active",
            source: "manual",
            groupIds: [],
            archivedAt: null,
          },
        ],
      };
    } else if (path.endsWith("/answers/data-sufficiency")) {
      data = { module: "answers", runs_collected: 4, runs_required: 1 };
    } else if (path.endsWith("/answers/compare")) {
      data = { type: "cross_engine_compare", engines: [] };
    } else if (path.endsWith("/answers")) {
      const answer = {
        id: "66666666-6666-4666-8666-666666666666",
        tenantId,
        projectId,
        runId: "77777777-7777-4777-8777-777777777777",
        promptId: "88888888-8888-4888-8888-888888888888",
        promptText: "Which QR menu tools are best for restaurants?",
        brandName: "Sample Brand",
        engine: "openai",
        engineModel: "gpt-test",
        geo: "US",
        language: "en",
        text: "Sample Brand **helps** restaurants share digital menus.",
        parserVersion: "openai-v1",
        hasCitations: true,
        groundingStatus: "grounded",
        providerCitations: [],
        answerTextUrls: [],
        refusalFlag: false,
        sourceType: "official_api",
        features: { web_search: true, shopping: false },
        fanOutQueries: [],
        searchQueries: ["QR menu tools for restaurants"],
        latencyMs: 1200,
        tokensUsed: 100,
        createdAt: "2026-11-13T10:00:00.000Z",
        brandMentioned: true,
        brandSentiment: 1,
        brandPosition: 0,
        brandListRank: 1,
        citationsCount: 1,
        citationDomains: ["sample.example"],
        flagsCount: 0,
        label: "observed",
        n: 1,
        mentions: [
          {
            id: "99999999-9999-4999-8999-999999999999",
            entityType: "brand",
            entityName: "Sample Brand",
            matchedText: "Sample Brand",
            positionIndex: 0,
            sentiment: 1,
            confidence: 1,
            label: "Observed",
            reviewStatus: "auto",
          },
        ],
        citations: [
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            url: "https://sample.example/source",
            domain: "sample.example",
            sourceType: "web",
            sourceTypeLabel: "Web source",
          },
        ],
        claims: [],
        flags: [],
        sourceDisclosure: {
          sourceType: "official_api",
          disclosureNote: "Captured from an official provider API.",
        },
      };
      data = url.searchParams.get("groupBy") === "prompt"
        ? {
            groups: [
              {
                promptId: answer.promptId,
                promptText: answer.promptText,
                answers: [answer],
                label: "observed",
                n: 1,
              },
            ],
            total: 1,
            limit: 100,
            offset: 0,
          }
        : { answers: [answer], total: 1, limit: 100, offset: 0 };
    } else if (path.includes("/answers/")) {
      data = {
        id: "66666666-6666-4666-8666-666666666666",
        tenantId,
        projectId,
        runId: "77777777-7777-4777-8777-777777777777",
        promptId: "88888888-8888-4888-8888-888888888888",
        promptText: "Which QR menu tools are best for restaurants?",
        engine: "openai",
        engineModel: "gpt-test",
        geo: "US",
        language: "en",
        text: "Sample Brand **helps** restaurants share digital menus.",
        parserVersion: "openai-v1",
        hasCitations: true,
        groundingStatus: "grounded",
        providerCitations: [],
        answerTextUrls: [],
        refusalFlag: false,
        sourceType: "official_api",
        features: { web_search: true, shopping: false },
        fanOutQueries: [],
        searchQueries: ["QR menu tools for restaurants"],
        latencyMs: 1200,
        tokensUsed: 100,
        createdAt: "2026-11-13T10:00:00.000Z",
        brandMentioned: true,
        brandSentiment: 1,
        brandPosition: 0,
        brandListRank: 1,
        citationsCount: 1,
        citationDomains: ["sample.example"],
        flagsCount: 0,
        mentions: [
          {
            id: "99999999-9999-4999-8999-999999999999",
            entityType: "brand",
            entityName: "Sample Brand",
            matchedText: "Sample Brand",
            positionIndex: 0,
            sentiment: 1,
            confidence: 1,
            label: "Observed",
            reviewStatus: "auto",
          },
        ],
        citations: [
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            url: "https://sample.example/source",
            domain: "sample.example",
            sourceType: "web",
            sourceTypeLabel: "Web source",
          },
        ],
        claims: [],
        flags: [],
        sourceDisclosure: {
          sourceType: "official_api",
          disclosureNote: "Captured from an official provider API.",
        },
      };
    } else if (path.includes("/monitoring/")) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          code: "UNAVAILABLE",
          detail: "Monitoring is offline",
        }),
      });
      return;
    } else if (path.endsWith("/axo/policy")) {
      data = {
        id: "policy-1",
        tenantId,
        projectId,
        policyPreset: "search_only",
        robotsTxtContent: "User-agent: *\nAllow: /",
        botRules: {},
        trainingBotsDisallowed: true,
        searchBotsAllowed: true,
        customDirectives: null,
        llmsTxtDraft: null,
        llmsFullTxtDraft: null,
        llmsValidation: {
          score: 82,
          status: "warning",
          title: "Sample",
          summary: "A sample file",
          sections: [],
          totalLinks: 8,
          internalLinksCount: 6,
          externalLinksCount: 2,
          brokenLinksCount: 1,
          byteLength: 80,
          lineCount: 10,
          issues: [
            {
              severity: "high",
              code: "INVALID_URL",
              message: "A listed URL could not be parsed.",
              line: 4,
            },
            {
              severity: "low",
              code: "MULTIPLE_H1",
              message: "A single H1 is recommended.",
              line: 8,
            },
          ],
        },
        schemaTemplates: {},
      };
    } else if (path.endsWith("/content/inventory")) {
      data = {
        items: [
          {
            id: "page-1",
            tenantId,
            projectId,
            url: "https://sample.example/guides/overview",
            path: "/guides/overview",
            title: "A sample guide",
            metaDescription: "Sample summary.",
            wordCount: 860,
            contentScore: 74,
            answerFirstScore: 19,
            entityClarityScore: 14,
            schemaScore: 7,
            structureScore: 8,
            credibilityScore: 9,
            mappedPromptIds: ["prompt-1"],
            promptClusters: ["Getting started"],
            lastModified: null,
            isStale: true,
            cannibalizedPromptIds: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        total: 1,
      };
    } else if (path.endsWith("/content/gaps")) {
      data = [];
    } else if (path.endsWith("/content/briefs")) {
      data = [];
    } else if (
      path.endsWith("/content/compare") &&
      request.method() === "POST"
    ) {
      state.comparisons += 1;
      data = {
        ownedUrl: "https://sample.example/guides/overview",
        ownedScore: 74,
        competitorUrl: "https://competitor.example/guide",
        competitorScore: 78,
        structuralDifferences: [],
        missingEntities: [],
        schemaGaps: [],
        actionableSummary: "Review the compared page structure.",
      };
    } else if (path.endsWith("/actions") && request.method() === "GET") {
      data = {
        items: [
          {
            id: "action-1",
            tenantId,
            projectId,
            title: "Review the page structure",
            description: "The page may be difficult to scan.",
            category: "content",
            sourceModule: "content",
            dedupKey: "action-1",
            status: "todo",
            priorityScore: 68,
            impact: 5,
            confidence: 0.8,
            effort: "M",
            evidence: [{ url: "https://sample.example/guides/overview" }],
            fixGuidance: {
              title: "Improve page outline",
              instructions: "Review the headings and their order.",
              label: "Estimated",
              disclaimer: "Review before applying.",
            },
            verificationStatus: "pending",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        total: 1,
        stats: {
          total: 1,
          todo: 1,
          inProgress: 0,
          done: 0,
          dismissed: 0,
          backlog: 0,
          avgPriority: 68,
          byCategory: { content: 1 },
        },
      };
    } else if (path.endsWith("/comments")) {
      data = [];
    } else if (path.endsWith("/monitoring/health")) {
      data = { credits: { available: 100, reserved: 0, used: 0 } };
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  return state;
}

test("sidebar navigation preserves the loaded workspace between sections", async ({
  page,
}) => {
  const state = await mockWorkspace(page);
  let documentRequests = 0;
  page.on("request", (request) => {
    if (request.resourceType() === "document") documentRequests += 1;
  });

  await page.goto(`/axo?project=${projectId}`);
  await expect(
    page.getByRole("heading", { name: "Agent Experience Optimization" }),
  ).toBeVisible();
  const initialAuthRequests = state.authRequests;
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator(".workspace-shell")).toHaveClass(/sidebar-collapsed/);
  await page.getByRole("link", { name: "Content Intelligence", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Content Intelligence", exact: true })).toBeVisible();
  await expect(page.locator(".workspace-shell")).toHaveClass(/sidebar-collapsed/);
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await page
    .getByRole("link", { name: "Content Intelligence", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A sample guide" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Action Center", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Prioritize and manage recommendations",
    }),
  ).toBeVisible();

  expect(initialAuthRequests).toBeGreaterThan(0);
  expect(state.authRequests).toBe(initialAuthRequests);
  expect(documentRequests).toBe(1);
});

test("Answer Explorer uses the shared workspace and connected answer data", async ({
  page,
}) => {
  const state = await mockWorkspace(page);
  await page.goto(`/answers?project=${projectId}`);

  const title = page.getByRole("heading", {
    name: "Explore what AI engines tell the world.",
  });
  await expect(title).toBeVisible();
  await expect(title).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Answer Explorer", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", {
      name: "Which QR menu tools are best for restaurants?",
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Open ChatGPT answer for Which QR menu tools are best for restaurants?" })).toBeVisible();
  await expect(page.locator(".answer-full-text article")).toContainText("helps");
  await expect(page.locator(".answer-full-text article")).not.toContainText("**");
  await expect(page.locator(".answer-card-excerpt")).not.toContainText("**");
  await expect(
    page.locator(".answer-full-text article .answer-mention-highlight"),
  ).toContainText("Sample Brand");
  await expect.poll(() =>
    state.answerQueries.some((query) => query.includes("groupBy=prompt")),
  ).toBe(true);

  await page.getByRole("button", { name: "Web search" }).click();
  await expect.poll(() =>
    state.answerQueries.some((query) => query.includes("feature=web_search")),
  ).toBe(true);
  await page.getByRole("tab", { name: "Mentions and claims" }).click();
  await expect(page.getByText(/Your brand/)).toBeVisible();
  await page.getByRole("tab", { name: "Citations" }).click();
  await expect(page.locator(".answer-citation-list")).toContainText(
    "sample.example",
  );
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.setViewportSize({ width: 1024, height: 768 });
  const desktopColumns = await page.evaluate(() => {
    const results = document.querySelector(".answer-results");
    const detail = document.querySelector(".answer-detail-panel");
    return results && detail
      ? {
          resultsTop: results.getBoundingClientRect().top,
          detailTop: detail.getBoundingClientRect().top,
        }
      : null;
  });
  expect(desktopColumns).not.toBeNull();
  expect(Math.abs(desktopColumns!.resultsTop - desktopColumns!.detailTop)).toBeLessThan(3);

  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", {
      name: "Open ChatGPT answer for Which QR menu tools are best for restaurants?",
    })
    .click();
  const mobileDetail = page.getByRole("complementary", {
    name: "Answer details",
  });
  await expect(mobileDetail).toHaveClass(/is-open/);
  await expect(mobileDetail).toHaveCSS("position", "fixed");
  await page.getByRole("button", { name: "Close answer details" }).click();
  await expect(
    page.locator(".answer-detail-panel.is-open"),
  ).toHaveCount(0);

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("the three intelligence sections stay readable across themes and viewport sizes", async ({
  page,
}) => {
  const state = await mockWorkspace(page);
  await page.addInitScript(() => localStorage.setItem("savoir-theme", "light"));
  const sections = [
    {
      path: "axo",
      heading: "Agent Experience Optimization",
      nav: "Agent Experience (AXO)",
    },
    {
      path: "content",
      heading: "Content Intelligence",
      nav: "Content Intelligence",
    },
    {
      path: "actions",
      heading: "Prioritize and manage recommendations",
      nav: "Action Center",
    },
  ];

  for (const section of sections) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/${section.path}?project=${projectId}`);
    await expect(
      page.getByRole("heading", { name: section.heading }),
    ).toBeVisible();
    await expect(page.getByLabel("Select project")).toHaveValue(projectId);
    await expect(
      page.getByRole("link", { name: section.nav, exact: true }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    await page.screenshot({
      path: test.info().outputPath(`${section.path}-desktop-light.png`),
      fullPage: true,
    });

    await page.evaluate(() => {
      localStorage.setItem("savoir-theme", "dark");
      document.documentElement.classList.add("dark");
    });
    await page.screenshot({
      path: test.info().outputPath(`${section.path}-desktop-dark.png`),
      fullPage: true,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`${section.path}-mobile-dark.png`),
      fullPage: true,
    });
    await page.evaluate(() => {
      localStorage.setItem("savoir-theme", "light");
      document.documentElement.classList.remove("dark");
    });
    await page.screenshot({
      path: test.info().outputPath(`${section.path}-mobile-light.png`),
      fullPage: true,
    });
  }

  await page.goto(`/content?project=${projectId}`);
  await expect(
    page.getByRole("heading", { name: "A sample guide" }),
  ).toBeVisible();
  await expect(page.getByLabel("Sort inventory")).toBeVisible();
  await page.getByRole("button", { name: /Compare A sample guide/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Compare content pages" }),
  ).toBeVisible();
  expect(state.comparisons).toBe(0);
  await page
    .getByLabel("Competitor page URL")
    .fill("https://competitor.example/guide");
  await page.getByRole("button", { name: "Run comparison" }).click();
  await expect(
    page.getByRole("heading", { name: "Owned vs Competitor Page Comparison" }),
  ).toBeVisible();
  expect(state.comparisons).toBe(1);

  await page.goto(`/actions?project=${projectId}`);
  await page
    .getByRole("button", {
      name: "Open recommendation: Review the page structure",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Why it matters" }),
  ).toBeVisible();
  await expect(
    page.getByText("Recommended fix", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Affected page", { exact: true })).toBeVisible();

  await page.goto(`/axo?project=${projectId}`);
  await page.getByRole("tab", { name: /LLMS.txt Validator/ }).click();
  await expect(
    page.getByText("Verified finding", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Suggestion", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Technical evidence", { exact: true }).first(),
  ).toBeVisible();
});

test("competitor intelligence filters, custom periods, and trend reports stay connected", async ({
  page,
}) => {
  const state = await mockWorkspace(page);
  await page.goto(`/competitors?project=${projectId}`);

  await expect(
    page.getByRole("heading", {
      name: "Competitor Intelligence & Gap Analysis",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /Competitor Leaderboard/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Filter by topic")).toHaveValue("all");
  await expect(page.getByText("60.0%", { exact: true }).first()).toBeVisible();

  await page.getByLabel("Filter by topic").selectOption("Research");
  await page.getByLabel("Non-branded prompts only").check();
  await page.getByRole("button", { name: "Custom" }).click();

  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 6);
  await page
    .getByLabel("Custom date range start")
    .fill(start.toISOString().slice(0, 10));
  await page
    .getByLabel("Custom date range end")
    .fill(end.toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Apply dates" }).click();

  await page.getByRole("tab", { name: "Trends & Reports" }).click();
  await expect(
    page.getByRole("heading", { name: "Visibility Trends & Reports" }),
  ).toBeVisible();
  await page.getByLabel("Compare to previous period").check();

  await expect
    .poll(() =>
      state.competitorQueries.some(
        (query) =>
          query.includes("topic=Research") &&
          query.includes("nonBrandedOnly=true") &&
          query.includes("dateFrom="),
      ),
    )
    .toBe(true);
});

test("competitor reports load when their tabs are opened", async ({ page }) => {
  const state = await mockWorkspace(page);
  await page.goto(`/competitors?project=${projectId}`);
  await expect(page.getByText("60.0%", { exact: true }).first()).toBeVisible();
  expect(state.competitorPaths.some((path) => path.endsWith("/gaps"))).toBe(false);
  expect(state.competitorPaths.some((path) => path.endsWith("/candidates"))).toBe(false);
  await page.getByRole("tab", { name: /Competitive Gaps/ }).click();
  await expect(page.getByText("Which visibility tools are best?")).toBeVisible();
  expect(state.competitorPaths.some((path) => path.endsWith("/gaps"))).toBe(true);
});

test("agent policy toggles and custom directives match the generated preview", async ({ page }) => {
  await mockWorkspace(page);
  let generated: { preset: string; customBotRules: Record<string, boolean>; customDirectives: string } | undefined;
  await page.route("**/axo/robots/generate", async (route) => {
    generated = route.request().postDataJSON();
    await route.fulfill({ json: { success: true, data: { preset: generated!.preset, generatedContent: `User-agent: OAI-SearchBot\n${generated!.customBotRules["OAI-SearchBot"] ? "Allow" : "Disallow"}: /\n${generated!.customDirectives}`, comparison: { searchBotsAllowed: 6, searchBotsBlocked: 1, trainingBotsAllowed: 0, trainingBotsBlocked: 9, diffs: [], netImpact: "Custom policy" } } } });
  });
  await page.goto(`/axo?project=${projectId}`);
  const botRow = page.getByRole("radiogroup", { name: "OAI-SearchBot proposed policy" });
  await expect(botRow.getByRole("radio", { name: "Allow", exact: true })).toHaveAttribute("aria-checked", "true");
  await botRow.getByRole("radio", { name: "Disallow", exact: true }).click();
  await expect(botRow.getByRole("radio", { name: "Disallow", exact: true })).toHaveAttribute("aria-checked", "true");
  expect(generated?.customBotRules["OAI-SearchBot"]).toBe(false);
  expect(generated?.customBotRules.GPTBot).toBe(false);
  const custom = page.getByPlaceholder("e.g. Disallow: /staging/ or Crawl-delay: 5");
  await custom.fill("Disallow: /private/");
  await expect(page.getByRole("button", { name: "Save Configuration" })).toBeDisabled();
  await page.getByRole("button", { name: "Apply directives to preview" }).click();
  await expect(page.getByRole("button", { name: "Save Configuration" })).toBeEnabled();
  expect(generated?.customDirectives).toBe("Disallow: /private/");
});

test("content filters send the selected state immediately", async ({ page }) => {
  await mockWorkspace(page);
  const paths: string[] = [];
  page.on("request", request => { if (request.url().includes("/content/")) paths.push(request.url()); });
  await page.goto(`/content?project=${projectId}`);
  await expect(page.getByRole("heading", { name: "A sample guide" })).toBeVisible();
  await page.getByRole("button", { name: "Stale Pages Only" }).click();
  await expect.poll(() => paths.some(path => path.includes("/inventory?") && path.includes("isStale=true"))).toBe(true);
  const before = paths.length;
  await page.getByRole("button", { name: "Stale Pages Only" }).click();
  await expect.poll(() => paths.slice(before).some(path => path.includes("/inventory?") && !path.includes("isStale="))).toBe(true);
  await page.getByLabel("Sort inventory").selectOption("title");
  await expect.poll(() => paths.some(path => path.includes("/inventory?") && path.includes("sort=title"))).toBe(true);
  await page.getByRole("tab", { name: /Content Gap Identification/ }).click();
  await page.getByRole("button", { name: "resolved", exact: true }).click();
  await expect.poll(() => paths.some(path => path.includes("/gaps?") && path.includes("status=resolved"))).toBe(true);
});

test("auto-discovery keeps controls usable while switching candidate sources", async ({ page }) => {
  const state = await mockWorkspace(page);
  await page.goto(`/competitors?project=${projectId}`);
  await page.getByRole("tab", { name: /Auto-Discovery/ }).click();
  await expect(page.getByRole("heading", { name: "Competitor discovery" })).toBeVisible();
  await page.getByRole("button", { name: "Cited domains" }).click();
  await expect(page.getByRole("button", { name: "Cited domains" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => state.competitorQueries.some(query => query.includes("source=cited_domains"))).toBe(true);
  await page.getByRole("button", { name: "Accepted", exact: true }).click();
  await expect.poll(() => state.competitorQueries.some(query => query.includes("status=accepted") && query.includes("source=cited_domains"))).toBe(true);
});

for (const width of [1440, 390]) {
  test(`AXO browser controls and layout at ${width}px`, async ({ page, context }) => {
    await mockWorkspace(page);
    let saved: Record<string, unknown> | null = null;
    let task: Record<string, unknown> | null = null;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("**/axo/policy", async (route) => {
      if (route.request().method() === "POST") saved = route.request().postDataJSON();
      await route.fulfill({ json: { success: true, data: saved ?? { policyPreset: "search_only", robotsTxtContent: "User-agent: *\nAllow: /", botRules: {} } } });
    });
    await page.route("**/axo/robots/live", route => route.fulfill({ json: { success: true, data: { content: "User-agent: *\nDisallow: /", rules: { GPTBot: "disallowed" }, statusCode: 200 } } }));
    await page.route("**/axo/scan", route => route.fulfill({ json: { success: true, data: { score: 50, scope: "Homepage test fixture", methodology: "Fixture methodology", failures: [], llmsValidation: null, llmsUrl: "https://sample.example/llms.txt", areas: ["Robots policy", "Agent-readable content", "Schema", "llms.txt", "Actions and tools"].map((name, i) => ({ name, score: 50, weight: [25,25,20,15,15][i] })) } } }));
    await page.route("**/axo/robots/generate", async route => {
      const body = route.request().postDataJSON();
      await route.fulfill({ json: { success: true, data: { preset: body.preset, generatedContent: `User-agent: *\nAllow: /\n${body.customDirectives}`, comparison: { searchBotsAllowed: 8, trainingBotsBlocked: 9, netImpact: "Fixture", diffs: [] } } } });
    });
    await page.route("**/projects/*/actions", async route => { task = route.request().postDataJSON(); await route.fulfill({ json: { success: true, data: { id: "task" } } }); });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`/axo?project=${projectId}`);
    await expect(page.getByRole("heading", { name: "Agent Experience Optimization" })).toBeVisible();
    await page.getByRole("button", { name: "Re-scan site", exact: true }).click();
    await expect(page.getByRole("region", { name: "Agent readiness score: 50" })).toBeVisible();
    const panel = page.getByRole("region", { name: "Generated robots.txt" });
    await panel.getByRole("radio", { name: "Diff vs live" }).click();
    await expect(panel.getByText("Fetch live robots.txt to compare files.")).toBeVisible();
    await page.getByRole("button", { name: "Fetch live robots.txt", exact: true }).click();
    await expect(panel.getByText("Disallow: /", { exact: true })).toBeVisible();
    await panel.getByRole("radio", { name: "Full file" }).click();
    await panel.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(panel.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe("User-agent: *\nAllow: /");
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("robots.txt");
    await page.getByRole("radiogroup", { name: "Content Signals", exact: true }).getByRole("radio", { name: "On", exact: true }).click();
    await expect(panel).toContainText("Content-Signal: search=yes, ai-train=no");
    await page.getByRole("button", { name: "Save Configuration", exact: true }).click();
    await expect.poll(() => saved?.customDirectives).toBe("Content-Signal: search=yes, ai-train=no");
    await page.reload();
    await expect(page.getByRole("radiogroup", { name: "Content Signals", exact: true }).getByRole("radio", { name: "On", exact: true })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Create Action Center task", exact: true }).click();
    await expect.poll(() => task?.category).toBe("agent_readiness");
    await page.screenshot({ path: `test-results/axo-${width}.png`, fullPage: true });
    const overflow = await page.evaluate(() => ({ width: window.innerWidth, scroll: document.documentElement.scrollWidth, elements: [...document.querySelectorAll("main *")].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 12).map(el => ({ tag: el.tagName, cls: el.className, right: el.getBoundingClientRect().right, text: el.textContent?.slice(0,60) })) }));
    expect(overflow.scroll, JSON.stringify(overflow)).toBeLessThanOrEqual(width);
    if (width === 1440) {
      const tiles = await page.getByRole("region", { name: /Agent readiness score/ }).locator('[class*="axoScore"] > strong').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
      expect(new Set(tiles).size).toBe(1);
    }
    await page.screenshot({ path: `test-results/axo-${width}.png`, fullPage: true });
    await page.route("**/axo/robots/live", route => route.fulfill({ status: 502, json: { success: false, message: "Unable to fetch live robots.txt" } }));
    await page.getByRole("button", { name: "Fetch live robots.txt", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Unable to fetch");
  });
}

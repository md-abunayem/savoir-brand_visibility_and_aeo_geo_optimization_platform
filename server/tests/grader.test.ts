import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type { Pool } from "pg";
import { GraderService, type GraderReportData } from "../src/services/grader/grader.service.js";
import type { MultiEngineProvider } from "../src/services/monitoring/multi-engine.provider.js";
import { graderRoutes } from "../src/routes/grader.routes.js";
import { printableGraderReport } from "../src/services/grader/printable-report.js";

afterEach(() => vi.unstubAllGlobals());

function pool(domainCount = 0) {
  const query = vi.fn(async (sql: string) => ({
    rows: sql.includes("daily_spend")
      ? [{ daily_spend: "0" }]
      : sql.includes("count(*)")
        ? [{ count: sql.includes("normalized_domain =") ? domainCount : 0 }]
        : [],
    rowCount: 0,
  }));
  return { query, db: { query } as unknown as Pool };
}
function report(status: GraderReportData["status"] = "completed"): GraderReportData {
  return {
    id: "report-id",
    shareToken: "a".repeat(32),
    status,
    brandName: "Acme <script>alert(1)</script>",
    domain: "acme.example",
    normalizedDomain: "acme.example",
    country: "GB",
    language: "en",
    category: "CRM",
    competitors: [{ name: "Other", domain: "other.example" }],
    progress: 100,
    currentStage: "Completed",
    score: 60,
    grade: "C",
    metrics: {
      visibilityRate: 0.5,
      shareOfVoice: 0.5,
      fairShare: 0.5,
      positionScore: 0.5,
      avgPosition: 2,
      sentimentScore: 0.5,
      citationScore: 0.5,
      engineScores: { gemini: 50 },
      formula: "formula",
    },
    prompts: [
      {
        id: "p1",
        text: "Compare CRM",
        intent: "comparison",
        priority: 1,
        brandMentioned: true,
        brandRank: 2,
        competitorsMentioned: [],
        sampleAnswers: [],
      },
    ],
    brandPerception: {
      descriptors: [],
      positioning: "",
      strengths: [],
      weaknesses: [],
      inaccuracies: [],
    },
    technicalAudit: {
      statusCode: 200,
      homepageRenderable: true,
      llmsTxt: false,
      schemaOrg: true,
      robotsTxt: {
        accessible: false,
        bots: {
          GPTBot: "unknown",
          "ChatGPT-User": "unknown",
          "Google-Extended": "unknown",
          ClaudeBot: "unknown",
          PerplexityBot: "unknown",
        },
      },
      notes: [],
    },
    recommendations: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    expiresAt: new Date().toISOString(),
  };
}

describe("grader correctness", () => {
  it("queues work instead of executing it in the API process", async () => {
    const { db, query } = pool();
    query.mockImplementation(
      async (sql: string) =>
        ({
          rows: sql.includes("INSERT INTO")
            ? [{ id: "report-id" }]
            : sql.includes("daily_spend")
              ? [{ daily_spend: "0" }]
              : sql.includes("count(*)")
                ? [{ count: 0 }]
                : [],
          rowCount: 0,
        }) as never,
    );
    const enqueueReport = vi.fn().mockResolvedValue(undefined);
    const service = new GraderService(
      db,
      { isEngineConfigured: () => true } as unknown as MultiEngineProvider,
      { enqueueReport },
    );
    vi.spyOn(service, "validateAbuseAndLimits").mockResolvedValue({
      ipHash: "hash",
      normalizedDomain: "acme.example",
    });
    const execute = vi.spyOn(service, "executeGraderPipeline");
    const result = await service.submitGrader(
      { brandName: "Acme", domain: "acme.example", forceRefresh: true },
      "1.2.3.4",
    );
    expect(result.status).toBe("pending");
    expect(enqueueReport).toHaveBeenCalledWith("report-id");
    expect(execute).not.toHaveBeenCalled();
    enqueueReport.mockRejectedValue(new Error("queue offline"));
    await expect(
      service.submitGrader(
        { brandName: "Acme", domain: "acme.example", forceRefresh: true },
        "1.2.3.4",
      ),
    ).rejects.toMatchObject({ code: "GRADER_QUEUE_UNAVAILABLE" });
  });

  it("does not execute completed or previously claimed jobs again", async () => {
    const { db, query } = pool();
    const service = new GraderService(db);
    await service.executeGraderPipeline("report-id");
    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]![0]).toContain("status = 'pending'");
  });
  it("does not let forceRefresh bypass the domain generation limit", async () => {
    const { db } = pool(2);
    const service = new GraderService(db, undefined, { allowLocalTest: true });
    await expect(
      service.validateAbuseAndLimits({ ip: "1.2.3.4", domain: "acme.example", forceRefresh: true }),
    ).rejects.toMatchObject({ code: "DOMAIN_RATE_LIMIT_EXCEEDED" });
  });

  it("verifies test-looking CAPTCHA tokens in production", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false })));
    vi.stubGlobal("fetch", fetcher);
    const service = new GraderService(pool().db, undefined, {
      turnstileSecretKey: "configured-secret",
    });
    await expect(
      service.validateAbuseAndLimits({
        ip: "1.2.3.4",
        domain: "acme.example",
        turnstileToken: "test-turnstile-token",
      }),
    ).rejects.toMatchObject({ code: "CAPTCHA_FAILED" });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("reuses a completed cache entry without consuming fresh generation limits", async () => {
    const service = new GraderService(pool(2).db);
    vi.spyOn(service, "checkCache").mockResolvedValue(report());
    const validate = vi.spyOn(service, "validateAbuseAndLimits");
    expect(
      (
        await service.submitGrader(
          { brandName: "Acme", domain: "acme.example", category: "CRM", country: "GB" },
          "1.2.3.4",
        )
      ).isCached,
    ).toBe(true);
    expect(validate).not.toHaveBeenCalled();
    expect(service.checkCache).toHaveBeenCalledWith("Acme", "acme.example", "GB", "CRM", []);
  });

  it("uses the selected country and rejects empty or refused provider answers", async () => {
    const execute = vi.fn().mockResolvedValue({
      status: "succeeded",
      text: "Acme is a CRM",
      citations: [],
      estimatedCostUsd: 0,
    });
    const service = new GraderService(pool().db, {
      execute,
      isEngineConfigured: () => true,
    } as unknown as MultiEngineProvider);
    const prompts = [
      { id: "p1", text: "Which CRM?", intent: "category_discovery" as const, priority: 1 },
    ];
    await service["queryEnginesAndCollectAnswers"]("Acme", "acme.example", [], prompts, "GB");
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ geo: "GB", sample: 1 }));
    execute.mockResolvedValue({ status: "refused", text: "Cannot answer", citations: [] });
    await expect(
      service["queryEnginesAndCollectAnswers"]("Acme", "acme.example", [], prompts),
    ).rejects.toMatchObject({ code: "GRADER_PROVIDER_FAILED" });
  });

  it("does not count lookalike domains or query parameters as brand citations", () => {
    const service = new GraderService(pool().db);
    const metrics = service["computeGraderMetrics"](
      "Acme",
      "acme.example",
      [],
      [],
      [
        {
          promptId: "p1",
          engine: "gemini",
          brandMentioned: true,
          brandRank: 1,
          sentiment: 0,
          competitorsMentioned: [],
          citations: ["https://acme.example.evil.com", "https://other.example/?site=acme.example"],
        },
      ],
    );
    expect(metrics.citationScore).toBe(0);
    expect(metrics.fairShare).toBe(1);
  });

  it("produces a draft the current project portal can restore", async () => {
    const { db, query } = pool();
    const service = new GraderService(db);
    vi.spyOn(service, "getReportByShareToken").mockResolvedValue(report());
    await service.convertToProject("user-id", "a".repeat(32));
    const saved = query.mock.calls.find(([sql]) => sql.includes("savoir_save_onboarding_draft"))!;
    const args = (saved as unknown as [string, unknown[]])[1];
    const draft = JSON.parse(args[2] as string);
    expect(draft).toMatchObject({
      selfService: true,
      brandName: report().brandName,
      markets: [{ country: "GB", language: "en" }],
      prompts: [{ body: "Compare CRM", active: true }],
      engines: ["gemini"],
      competitors: [{ aliases: [] }],
    });
  });

  it("rejects export, capture, and conversion of unfinished reports", async () => {
    const service = new GraderService(pool().db);
    vi.spyOn(service, "getReportByShareToken").mockResolvedValue(report("failed"));
    await expect(service.convertToProject("user", "token")).rejects.toMatchObject({
      code: "REPORT_NOT_READY",
    });
    await expect(service.saveEmailCapture("token", "a@example.com", true)).rejects.toMatchObject({
      code: "REPORT_NOT_READY",
    });
    await expect(service.getPdfData("token")).rejects.toMatchObject({ code: "REPORT_NOT_READY" });
  });

  it("renders a printable export with escaped user content", async () => {
    const service = new GraderService(pool().db);
    vi.spyOn(service, "getPdfData").mockResolvedValue({
      title: "Report",
      generatedAt: "now",
      report: report(),
    });
    const app = express();
    app.use("/v1/grader", graderRoutes(service));
    const response = await request(app)
      .get(`/v1/grader/reports/${"a".repeat(32)}/pdf`)
      .expect(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text).toContain("Save as PDF");
    expect(response.text).toContain("&lt;script&gt;");
    expect(printableGraderReport(report())).not.toContain("<script>");
  });

  it("keeps robots groups separate and reports failed homepage retrieval honestly", async () => {
    const service = new GraderService(pool().db);
    const fetchAudit = vi.spyOn(
      service as never,
      "fetchAuditUrl" as never,
    ) as unknown as ReturnType<typeof vi.fn>;
    fetchAudit.mockImplementation(async (url: string) => {
      if (url.endsWith("robots.txt"))
        return new Response("User-agent: GPTBot\nAllow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n");
      throw new Error("network failed");
    });
    const audit = await service["runLightTechnicalCheck"]("acme.example");
    expect(audit.robotsTxt.bots.GPTBot).toBe("allowed");
    expect(audit.robotsTxt.bots.ClaudeBot).toBe("disallowed");
    expect(audit.statusCode).toBe(0);
    expect(audit.homepageRenderable).toBe(false);
  });
});

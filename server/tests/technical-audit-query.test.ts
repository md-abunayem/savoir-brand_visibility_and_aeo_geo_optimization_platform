import { Pool } from "pg";
import { describe, expect, it } from "vitest";
import { TechnicalAuditService } from "../src/services/technical/technical-audit.service.js";

describe("technical audit read projections", () => {
  it("avoids hydrating audit and page columns not used by the response", async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const pool = new Pool({ connectionString: "postgres://user:pass@127.0.0.1:1/test" });
    const pageRow = {
      id: "page-id",
      url: "https://example.com/",
      final_url: null,
      crawl_source: "http",
      fallback_reason: null,
      duplicate_of: null,
      path: "/",
      status_code: 200,
      crawl_status: "fetched",
      fetch_error: null,
      excluded: false,
      exclusion_reason: null,
      is_indexable: true,
      canonical_url: null,
      canonical_status: "match",
      page_score: 90,
      word_count: 10,
      heading_counts: { h1: 1 },
      answer_first_detected: true,
      faq_blocks_detected: false,
      schemas_detected: [],
      has_js_dom_diff: false,
      dom_diff_metrics: { largeInternalPayload: "not selected" },
      load_time_ms: 20,
      issues_count: 0,
      created_at: new Date("2026-01-01T00:00:00.000Z"),
    };
    const issueRow = {
      id: "issue-id",
      page_id: "page-id",
      category: "schema",
      severity: "medium",
      code: "MISSING_SCHEMA",
      title: "Schema missing",
      description: "No schema was detected.",
      recommendation: "Add schema.",
      fix_snippet: null,
      affected_url: "https://example.com/",
      status: "open",
      created_at: new Date("2026-01-01T00:00:00.000Z"),
    };

    Object.defineProperty(pool, "query", {
      configurable: true,
      value: async (text: string, values?: unknown[]) => {
        calls.push({ text, values });
        if (text.includes("SELECT 1 FROM public.technical_audits"))
          return { rows: [{ "?column?": 1 }], rowCount: 1 };
        if (text.includes("COUNT(*)::int as total")) return { rows: [{ total: 1 }], rowCount: 1 };
        if (text.includes("FROM public.technical_audit_pages"))
          return { rows: [pageRow], rowCount: 1 };
        if (text.includes("FROM public.technical_audit_issues"))
          return { rows: [issueRow], rowCount: 1 };
        throw new Error(`Unexpected query: ${text}`);
      },
    });

    try {
      const service = new TechnicalAuditService(pool);
      const pages = await service.getAuditPages("tenant-id", "project-id", "audit-id");
      const issues = await service.getAuditIssues("tenant-id", "project-id", "audit-id");

      expect(pages.pages[0]).toMatchObject({
        id: "page-id",
        url: "https://example.com/",
        headingCounts: { h1: 1 },
        loadTimeMs: 20,
      });
      expect(pages.pages[0]).not.toHaveProperty("domDiffMetrics");
      expect(issues[0]).toMatchObject({ id: "issue-id", title: "Schema missing" });

      const existenceChecks = calls.filter((call) =>
        call.text.includes("SELECT 1 FROM public.technical_audits"),
      );
      expect(existenceChecks).toHaveLength(2);
      expect(existenceChecks[0]?.values).toEqual(["audit-id", "project-id", "tenant-id"]);

      const pageQuery = calls.find((call) =>
        call.text.includes("FROM public.technical_audit_pages"),
      );
      expect(pageQuery?.text).not.toMatch(/SELECT\s+\*/i);
      expect(pageQuery?.text).not.toContain("dom_diff_metrics");

      const issueQuery = calls.find((call) =>
        call.text.includes("FROM public.technical_audit_issues"),
      );
      expect(issueQuery?.text).not.toMatch(/SELECT\s+\*/i);
    } finally {
      await pool.end();
    }
  });
});

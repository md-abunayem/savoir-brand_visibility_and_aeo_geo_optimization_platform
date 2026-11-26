import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CitationResult,
  dimensionLabel,
} from "../components/citation-verification";
import { VerificationState } from "../components/technical-verification";
it("renders independent provider, integrity and claim outcomes without fabricated evidence", () => {
  const attempt: Parameters<typeof CitationResult>[0]["attempt"] = {
    id: "simulated",
    status: "provider_error",
    objective: "Registered policy",
    expected: "Source",
    created_at: "2026-11-25T00:00:00Z",
    completed_at: null,
    evidenceRef: null,
    citation_context: null,
    result: {
      credits: null,
      durationSeconds: null,
      reason: "infra_error.screenshot_failed",
    },
    dimensions: {
      accessibility: "provider_error",
      integrity: "unknown",
      claimSupport: "not_evaluated",
      explanation: "Browser capture failed.",
      nextAction: "investigate_provider",
      uncertainty: "uncertain",
      evidence: null,
      analysis: { method: "none", status: "not_evaluated", quote: "" },
    },
  };
  const html = renderToStaticMarkup(createElement(CitationResult, { attempt }));
  expect(html).toContain("Provider error");
  expect(html).toContain("Not evaluated");
  expect(html).not.toContain("Validated source evidence");
  expect(html).not.toContain("Broken destination");
  expect(html).toContain("No explicit claim-to-source association");
});
it("provides accessible loading, error and permission states using the shared verification view", () => {
  const render = (props: Parameters<typeof VerificationState>[0]) =>
    renderToStaticMarkup(createElement(VerificationState, props));
  expect(
    render({ loading: true, error: null, canWrite: false, available: false }),
  ).toContain('role="status"');
  expect(
    render({
      loading: false,
      error: "Access denied",
      canWrite: false,
      available: false,
    }),
  ).toContain('role="alert"');
  expect(
    render({ loading: false, error: null, canWrite: false, available: false }),
  ).toContain("Owner access is required");
  expect(dimensionLabel("partially_supported")).toBe("Partially supported");
});

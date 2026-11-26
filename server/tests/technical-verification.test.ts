// Deterministic fixtures and provider responses. No Kane execution or provider credits.
import { describe, it, expect } from "vitest";
import {
  fixtureTargets,
  registeredObjective,
  issueScenario,
} from "../src/services/verification/registry.js";
import { KaneStream } from "../src/services/verification/stream.js";
import { startFixture } from "../src/services/verification/fixture.js";
import { findingVerificationInput } from "../src/services/technical/browser-verification.service.js";
import { randomUUID } from "node:crypto";
describe("registered technical objectives", () => {
  it("maps only existing browser candidates and preserves assertions across corrections", () => {
    expect(issueScenario("HEADING_H1_MISSING")).toBe("heading");
    expect(issueScenario("CSR_CONTENT_GAP")).toBe("render");
    expect(issueScenario("HTTP_404")).toBe("navigation");
    expect(issueScenario("SCHEMA_FAQPAGE_INCOMPLETE")).toBe("faq");
    for (const code of ["SITEMAP_MISSING", "META_ROBOTS_NOINDEX", "BOT_GPTBOT_DECLARED_DISALLOW"])
      expect(issueScenario(code)).toBeNull();
    for (const scenario of ["heading", "render", "navigation", "faq"]) {
      expect(registeredObjective("savoir:fixture/" + scenario + "-broken-v1")).toEqual(
        registeredObjective("savoir:fixture/" + scenario + "-fixed-v1"),
      );
    }
    expect(registeredObjective("http://localhost:3000")).toBeNull();
  });
  it("requires approval and rejects caller instructions and URLs", () => {
    const request = { idempotencyKey: randomUUID(), approveProviderCredits: true };
    expect(findingVerificationInput.safeParse(request).success).toBe(true);
    for (const patch of [
      { approveProviderCredits: false },
      { objective: "click anything" },
      { target: "https://example.org" },
      { variant: "other" },
    ])
      expect(findingVerificationInput.safeParse({ ...request, ...patch }).success).toBe(false);
  });
  it("serves only controlled routes with native FAQ interaction and no external resources", async () => {
    for (const target of fixtureTargets) {
      const fixture = await startFixture(target);
      try {
        const page = await fetch(fixture.url);
        const html = await page.text();
        expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
        expect(html).not.toMatch(/<script|<iframe|https?:\/\//);
        expect((await fetch(fixture.url + "?next=http://169.254.169.254/")).status).toBe(404);
        if (target.includes("navigation-"))
          expect((await fetch(fixture.url + "destination")).status).toBe(
            target.includes("-fixed-") ? 200 : 404,
          );
        if (target.includes("faq-fixed")) expect(html).toContain("<details>");
        if (target.includes("faq-broken"))
          expect(html).not.toContain("Savoir verifies with evidence.");
      } finally {
        await fixture.close();
      }
    }
  });
  it("uses extracted registered observations and keeps screenshot failure a provider error", () => {
    const spec = registeredObjective("savoir:fixture/faq-broken-v1")!;
    const events = [
      { type: "stream_start", surface: "run", v: 1, cli_version: "0.10.9" },
      { step: 1, status: "failed" },
      {
        type: "run_end",
        status: "failed",
        result_code: 710,
        final_state: { verification_state: "missing" },
        credits_consumed: 2,
      },
    ];
    const stream = new KaneStream(() => {}, spec);
    stream.push(Buffer.from(events.map((e) => JSON.stringify(e)).join("\n")));
    expect(stream.finish(1, { present: true, failedStepScreenshot: true }).status).toBe(
      "issue_detected",
    );
    const failure = new KaneStream(() => {}, spec);
    failure.push(
      Buffer.from(
        JSON.stringify({
          ...events[2],
          result_code: 510,
          reason_code: "infra_error.screenshot_failed",
        }),
      ),
    );
    expect(failure.finish(1, { present: true, failedStepScreenshot: true }).status).toBe(
      "provider_error",
    );
  });
});

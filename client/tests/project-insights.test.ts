import { describe, expect, it } from "vitest";
import { connectionStatus, isBrandedPrompt, projectProgress, providerCounts } from "../lib/project-insights";
describe("project insights", () => {
  it("counts only saved setup steps", () => { expect(projectProgress({ brandName: "Savoir", domain: "savoir.example", markets: [{}] }, [{ active: false }], [])).toMatchObject({ completed: 2, total: 4 }); });
  it("detects brand names and aliases without partial-word matches", () => { expect(isBrandedPrompt("Compare SAVOIR with others", ["Savoir"])).toBe(true); expect(isBrandedPrompt("A savoire faire guide", ["Savoir"])).toBe(false); expect(isBrandedPrompt("Visit example.com", ["example.com"])).toBe(true); });
  it("prioritizes credential failures before rate limits", () => { expect(connectionStatus({ configured: true, observationStatus: "failed", errorCode: "PROVIDER_HTTP_401" }).order).toBeLessThan(connectionStatus({ configured: true, observationStatus: "failed", errorCode: "PROVIDER_RATE_LIMITED" }).order); });
  it("counts failed, uncertain and unconfigured providers for the badge", () => { const c = providerCounts([{ configured: true, observationStatus: "failed" }, { configured: true, observationStatus: "uncertain" }, { configured: false }, { configured: true, observationStatus: "succeeded" }, { configured: true }]); expect(c.attention + c.notConfigured).toBe(3); expect(c.working).toBe(1); expect(c.configured).toBe(1); });
});

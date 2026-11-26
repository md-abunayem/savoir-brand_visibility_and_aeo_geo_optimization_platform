import { afterEach, describe, expect, it, vi } from "vitest";
import { graderReturnTo } from "../lib/grader-return";

afterEach(() => vi.unstubAllGlobals());
describe("grader auth handoff", () => {
  it("preserves only valid report tokens across sign-in", () => {
    const getItem = vi.fn().mockReturnValue("a".repeat(32));
    vi.stubGlobal("window", { sessionStorage: { getItem } });
    expect(graderReturnTo("/dashboard")).toBe(`/onboarding?fromGrader=${"a".repeat(32)}`);
    getItem.mockReturnValue("https://evil.example");
    expect(graderReturnTo("/dashboard")).toBe("/dashboard");
  });
  it("works when optional session storage is unavailable", () => {
    vi.stubGlobal("window", { get sessionStorage() { throw new Error("blocked"); } });
    expect(graderReturnTo("/dashboard")).toBe("/dashboard");
  });
});

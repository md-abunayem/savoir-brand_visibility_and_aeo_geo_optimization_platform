import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  VerificationState,
  verificationLabel,
} from "../components/technical-verification";
it("renders loading, API errors and permission feedback accessibly", () => {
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
  const denied = render({
    loading: false,
    error: null,
    canWrite: false,
    available: false,
  });
  expect(denied).toContain("Owner access is required");
  expect(denied).toContain("Verification unavailable");
  expect(denied).not.toContain("<button");
});
it("distinguishes website evidence, provider failures and uncertain results", () => {
  expect(verificationLabel("issue_detected")).toBe("Issue confirmed");
  expect(verificationLabel("provider_error")).toBe("Provider error");
  expect(verificationLabel("inconclusive")).toBe("Inconclusive");
  expect(verificationLabel("queued")).toBe("Queued");
});

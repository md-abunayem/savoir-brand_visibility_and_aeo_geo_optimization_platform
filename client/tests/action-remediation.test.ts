import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  RemediationState,
  RemediationTimeline,
  ActionRemediation,
} from "../components/action-remediation";
it("uses accessible loading, permission and error feedback before showing approval controls", () => {
  const render = (props: Parameters<typeof RemediationState>[0]) =>
    renderToStaticMarkup(createElement(RemediationState, props));
  expect(render({ loading: true })).toContain('role="status"');
  expect(render({ error: "Approval rejected" })).toContain('role="alert"');
  expect(render({ canApprove: false })).toContain("Owner access is required");
  expect(render({ canApprove: false })).not.toContain("<button");
  expect(
    renderToStaticMarkup(
      createElement(ActionRemediation, {
        base: "/actions",
        actionId: "simulated",
      }),
    ),
  ).toContain("Loading browser verification");
});
it("renders only persisted timeline events and escapes untrusted content", () => {
  const html = renderToStaticMarkup(
    createElement(RemediationTimeline, {
      events: [
        {
          id: "1",
          event: "proposal_approved",
          actor_id: "owner",
          created_at: "2026-11-25T00:00:00Z",
          proposal_id: "p",
          revision_id: "r",
          attempt_id: "<script>untrusted</script>",
        },
      ],
    }),
  );
  expect(html).toContain("proposal approved");
  expect(html).toContain("revision r");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("verified resolution");
  expect(
    renderToStaticMarkup(createElement(RemediationTimeline, { events: [] })),
  ).not.toContain("<li>");
});

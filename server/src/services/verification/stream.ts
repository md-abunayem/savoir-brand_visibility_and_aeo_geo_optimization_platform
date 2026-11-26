import { citationCandidateSchema, type CitationCandidate } from "./citation-contract.js";
import { StringDecoder } from "node:string_decoder";
import { emptyResult, objective, type ExecutionResult } from "./contract.js";

const number = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
const knownReasons = new Set([
  "stuck.max_steps",
  "stuck.dag_cycle",
  "stuck.ap_stuck",
  "agent_error.ap_no_action",
  "agent_error.reasoning_failure",
  "agent_error.clean_start_invalid",
  "agent_error.child_failed",
  "infra_error.event_dispatch",
  "blocker.captcha",
  "blocker.paywall",
  "blocker.blocked",
  "blocker.error_page",
  "blocker.auth_no_credentials",
  "assertion_error.no_branch_matched",
  "infra_error.screenshot_failed",
  "infra_error.timeout",
  "infra_error.controller_auth",
  "infra_error.browser_crashed",
  "infra_error.credits_exhausted",
  "cancelled.user",
  "success.complete",
  "assertion_error.final_verification",
  "assertion_error.checkpoint_failed",
]);
export class KaneStream {
  private citationCandidate: CitationCandidate | null = null;
  takeCitationCandidate() {
    return this.citationCandidate;
  }
  citationCompletionValid(exit: number | null) {
    return (
      this.ended &&
      !this.invalid &&
      !this.errored &&
      !this.result.malformed &&
      !this.result.warnings &&
      !!this.result.providerVersion &&
      ((exit === 0 && this.providerStatus === "passed") ||
        (exit === 1 && this.providerStatus === "failed"))
    );
  }
  private decoder = new StringDecoder("utf8");
  private pending = "";
  private ended = false;
  private invalid = false;
  private errored = false;
  private auth = false;
  private failedSteps = 0;
  private providerStatus: unknown;
  private result = emptyResult("inconclusive", "missing_completion");
  constructor(
    private onProgress: (steps: number) => void = () => {},
    private assertion = { field: "page_title", expected: objective.expected as string },
  ) {}
  push(chunk: Buffer) {
    this.pending += this.decoder.write(chunk);
    const lines = this.pending.split("\n");
    this.pending = lines.pop()!;
    if (this.pending.length > 131072) throw new Error("line_limit");
    for (const line of lines) this.line(line);
  }
  private line(line: string) {
    if (!line.trim()) return;
    if (line.length > 131072) throw new Error("line_limit");
    let event;
    try {
      event = JSON.parse(line);
      if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error();
    } catch {
      this.result.malformed++;
      return;
    }
    if (this.ended) {
      this.invalid = true;
      return;
    }
    const r = this.result;
    for (const value of [event.remark, event.message, event.reason, event.summary]) {
      if (typeof value !== "string") continue;
      const timeout = /screenshot.{0,80}?timeout\s+(\d{1,8})\s*ms/i.exec(value);
      if (timeout) r.screenshotTimeoutMs = Number(timeout[1]);
    }
    if (event.type === "stream_start") {
      if (r.providerVersion || event.v !== 1 || event.surface !== "run") this.invalid = true;
      r.providerVersion =
        typeof event.cli_version === "string" &&
        /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(event.cli_version)
          ? event.cli_version
          : null;
    } else if (event.type === "warning") r.warnings++;
    else if (event.type === "error") {
      this.errored = true;
      this.auth ||= /authenticat|unauthorized|not logged in|sign.in required/i.test(
        String(event.message),
      );
    } else if (
      !event.type &&
      Number.isInteger(event.step) &&
      ["done", "failed"].includes(event.status)
    ) {
      r.progress++;
      if (event.status === "failed") this.failedSteps++;
      this.onProgress(r.progress);
    } else if (event.type === "run_end") {
      this.ended = true;
      this.providerStatus = event.status;
      r.reason = knownReasons.has(event.reason_code) ? event.reason_code : "provider_completion";
      r.resultCode = /^\d{3}$/.test(String(event.result_code)) ? Number(event.result_code) : null;
      if (event.result_code != null && r.resultCode === null) this.invalid = true;
      if (event.reason_code != null && !knownReasons.has(event.reason_code) && r.resultCode === 100)
        this.invalid = true;
      r.credits = number(event.credits_consumed ?? event.credits);
      r.creditsReported = r.credits !== null;
      r.durationSeconds = number(event.duration);
      r.confirmedVerdict = event.verdict?.confirmed === true;
      if (this.assertion.field === "citation_state") {
        const value = citationCandidateSchema.safeParse({
          source_title: event.final_state?.source_title,
          source_path: event.final_state?.source_path,
          source_excerpt: event.final_state?.source_excerpt,
        });
        if (value.success) this.citationCandidate = value.data;
      }
      let title = event.final_state?.[this.assertion.field];
      if (
        this.assertion.field === "verification_state" &&
        !["available", "missing"].includes(title)
      )
        title = undefined;
      r.observed =
        typeof title === "string"
          ? title === this.assertion.expected
            ? "matches"
            : "differs"
          : "unknown";
    }
  }
  finish(
    exitCode: number | null,
    evidence: { present: boolean; failedStepScreenshot: boolean },
    stopped?: "cancelled" | "timed_out" | "output_limit",
  ): ExecutionResult {
    if (stopped !== "output_limit") this.line(this.pending + this.decoder.end());
    this.pending = "";
    const r = this.result;
    r.exitCode = exitCode;
    const code = r.resultCode;
    if (stopped) {
      r.status = stopped === "output_limit" ? "provider_error" : stopped;
      r.reason = stopped;
    } else if (code === 510 || r.reason === "infra_error.screenshot_failed") {
      r.status = "provider_error";
      r.reason = "infra_error.screenshot_failed";
    } else if (code === 550 || this.auth) {
      r.status = "provider_error";
      r.reason = "authentication_failed";
    } else if (code === 560) {
      r.status = "budget_exceeded";
      r.reason = "provider_credits_exhausted";
    } else if (code === 530) {
      r.status = "timed_out";
    } else if (code === 200) {
      r.status = "cancelled";
    } else if (
      exitCode === 2 ||
      exitCode === null ||
      this.errored ||
      (code !== null && code >= 400 && code < 600)
    ) {
      r.status = "provider_error";
      if (!this.ended)
        r.reason = this.errored ? "provider_reported_error" : "provider_process_ended";
    } else if (exitCode === 3) {
      r.reason = "timeout_or_cancellation";
    } else if (!this.ended || !r.providerVersion || this.invalid || r.malformed || r.warnings) {
      r.status = "inconclusive";
    } else if (
      exitCode === 0 &&
      this.providerStatus === "passed" &&
      (code === 100 || code === null) &&
      ["provider_completion", "success.complete"].includes(r.reason) &&
      r.progress > 0 &&
      !this.failedSteps &&
      evidence.present &&
      r.observed === "matches"
    ) {
      r.status = "verified";
    } else if (
      exitCode === 1 &&
      this.providerStatus === "failed" &&
      [710, 720, 740].includes(code ?? 0) &&
      (code !== 740 || r.confirmedVerdict) &&
      this.failedSteps &&
      evidence.failedStepScreenshot &&
      r.observed === "differs"
    ) {
      r.status = "issue_detected";
    }
    if (r.status === "verified" || r.status === "issue_detected") {
      r.confidence = "supported";
      r.nextAction = "review_evidence";
    } else if (r.status === "inconclusive") r.nextAction = "review_observation";
    return { ...r };
  }
}

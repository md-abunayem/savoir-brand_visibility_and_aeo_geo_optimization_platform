// All provider events and packs here are simulated. These tests never launch Kane or spend credits.
import { describe, it, expect, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import type { S3Client } from "@aws-sdk/client-s3";
import { KaneStream } from "../src/services/verification/stream.js";
import { fixtureTarget, objective, requestSchema } from "../src/services/verification/contract.js";
import { KaneProvider } from "../src/services/verification/kane.js";
import { fixtureEnabled, verificationConfig } from "../src/services/verification/config.js";
import {
  inspectPack,
  digest,
  verificationEvidenceStore,
} from "../src/services/verification/evidence.js";
import { runProcess } from "../src/services/verification/process.js";
import { startFixture } from "../src/services/verification/fixture.js";

const start = { type: "stream_start", surface: "run", v: 1, cli_version: "0.10.9" };
const step = { step: 1, status: "done", remark: "untrusted output" };
const end = {
  type: "run_end",
  status: "passed",
  reason_code: "success.complete",
  result_code: "100",
  duration: 4,
  credits_consumed: 1.25,
  final_state: { page_title: objective.expected, secret: "private" },
  test_url: "private",
};
const evidence = { present: true, failedStepScreenshot: true };
const parse = (events: unknown[], exit: number | null = 0, pack = evidence) => {
  const stream = new KaneStream();
  const bytes = Buffer.from(
    events.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n"),
  );
  for (let i = 0; i < bytes.length; i += 7) stream.push(bytes.subarray(i, i + 7));
  return stream.finish(exit, pack);
};
describe("simulated one-shot contract", () => {
  it("parses fragmented records, progress, unknown fields and redacts provider content", () => {
    const r = parse([start, step, { type: "future" }, end]);
    expect(r).toMatchObject({
      status: "verified",
      credits: 1.25,
      observed: "matches",
      durationSeconds: 4,
      progress: 1,
    });
    expect(JSON.stringify(r)).not.toContain("private");
  });
  it("requires corroborating evidence for an assertion failure", () => {
    const events = [
      start,
      { ...step, status: "failed" },
      {
        ...end,
        status: "failed",
        result_code: 710,
        reason_code: "assertion_error.final_verification",
        final_state: { page_title: "different" },
      },
    ];
    expect(parse(events, 1).status).toBe("issue_detected");
    expect(parse(events, 1, { present: true, failedStepScreenshot: false }).status).toBe(
      "inconclusive",
    );
  });
  it("keeps screenshot infrastructure failure independent from site state", () => {
    expect(
      parse(
        [
          start,
          step,
          {
            ...end,
            status: "failed",
            reason_code: "infra_error.screenshot_failed",
            reason: "TimeoutError: screenshot: Timeout 60000ms exceeded.",
            result_code: 510,
          },
        ],
        1,
      ),
    ).toMatchObject({
      status: "provider_error",
      reason: "infra_error.screenshot_failed",
      screenshotTimeoutMs: 60000,
      creditsReported: true,
      credits: 1.25,
    });
  });
  it("handles absent completion, malformed lines, warnings, duplicate completion and conflicting exits", () => {
    for (const events of [
      [start, step],
      [start, "bad", end],
      [start, { type: "warning" }, end],
      [start, end, end],
    ])
      expect(parse(events).status).toBe("inconclusive");
    expect(parse([start, step, end], 1).status).toBe("inconclusive");
    expect(
      parse([start, step, end], 0, { present: false, failedStepScreenshot: false }).status,
    ).toBe("inconclusive");
    expect(parse([start]).credits).toBeNull();
  });
  it("classifies refusals and provider limits", () => {
    expect(parse([{ type: "error", message: "Authentication failed" }], 2).reason).toBe(
      "authentication_failed",
    );
    expect(parse([start, { ...end, result_code: 560 }], 2).status).toBe("budget_exceeded");
    expect(parse([start, { ...end, result_code: 530 }], 3).status).toBe("timed_out");
    expect(parse([start], null).status).toBe("provider_error");
  });
});
describe("fixture isolation", () => {
  it("blocks all caller URLs, arbitrary objectives and implicit spend", () => {
    const req = {
      target: fixtureTarget,
      idempotencyKey: randomUUID(),
      approveProviderCredits: true,
    };
    for (const target of [
      "http://127.0.0.1:3000",
      "http://169.254.169.254",
      "https://example.org/redirect",
      "http://[::1]",
      "file:///tmp/example",
    ])
      expect(requestSchema.safeParse({ ...req, target }).success).toBe(false);
    expect(requestSchema.safeParse({ ...req, objective: "extra" }).success).toBe(false);
    expect(requestSchema.safeParse({ ...req, approveProviderCredits: false }).success).toBe(false);
  });
  it("serves the controlled page and rejects redirects and writes", async () => {
    const fixture = await startFixture();
    try {
      const page = await fetch(fixture.url);
      expect(await page.text()).toContain(objective.expected);
      expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
      const redirect = await fetch(fixture.url + "?next=https://example.org", {
        redirect: "manual",
      });
      expect(redirect.status).toBe(404);
      expect(redirect.headers.get("Location")).toBeNull();
      expect((await fetch(fixture.url, { method: "POST" })).status).toBe(404);
    } finally {
      await fixture.close();
    }
  });
  it("defaults off and refuses production and missing executables", async () => {
    expect((await new KaneProvider(verificationConfig({})).readiness()).reason).toBe("disabled");
    const settings = { VERIFICATION_ENABLED: "true", VERIFICATION_DEV_FIXTURE: "true" };
    expect(fixtureEnabled(verificationConfig({ ...settings, NODE_ENV: "production" }))).toBe(false);
    expect((await new KaneProvider(verificationConfig(settings)).readiness()).reason).toBe(
      "missing_or_unsupported_executable",
    );
  });
});
describe("bounded subprocess", () => {
  const options = () => ({
    cwd: tmpdir(),
    env: {},
    timeoutMs: 5000,
    signal: new AbortController().signal,
    onStdout: vi.fn(),
  });
  it("separates stderr and stdout", async () => {
    const o = options();
    expect(
      await runProcess(
        process.execPath,
        ["-e", "process.stdout.write('record');process.stderr.write('authentication failed')"],
        o,
      ),
    ).toMatchObject({ code: 0, authFailure: true });
    expect(o.onStdout.mock.calls.flat().join("")).toBe("record");
  });
  it("terminates on timeout or cancellation", async () => {
    expect(
      (
        await runProcess(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
          ...options(),
          timeoutMs: 100,
        })
      ).stopped,
    ).toBe("timed_out");
    expect(
      (
        await runProcess(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
          ...options(),
          signal: AbortSignal.timeout(100),
        })
      ).stopped,
    ).toBe("cancelled");
  });
});
describe("private evidence", () => {
  const file = (s: string) => strToU8(s);
  const pack = Buffer.from(
    zipSync({
      "run.yaml": file("simulated: true"),
      "tests/a/result.yaml": file("status: failed"),
      "tests/a/steps/1-a/screenshot.png": Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
        "base64",
      ),
      "tests/a/steps/1-a/failure.yaml": file("private failure"),
      "tests/a/logs/0-network.har": file("private network value"),
    }),
  );
  it("verifies CRC and stores only redacted metadata by default", async () => {
    const manifest = await inspectPack(pack);
    expect(manifest).toMatchObject({
      packHash: digest(pack),
      failedStepScreenshot: true,
      networkLogs: 1,
    });
    const send = vi.fn().mockResolvedValue({});
    const ids = [randomUUID(), randomUUID(), randomUUID()] as const;
    const store = verificationEvidenceStore({ send } as unknown as S3Client, "private");
    const hash = await store.put(...ids, manifest, pack);
    const body = send.mock.calls[0][0].input.Body;
    expect(send).toHaveBeenCalledTimes(1);
    expect(body).not.toContain("private");
    expect(digest(body)).toBe(hash);
    send.mockResolvedValue({
      ContentLength: 10,
      Body: { transformToString: async () => "tampered" },
    });
    await expect(store.get(...ids, hash)).rejects.toThrow("evidence_integrity");
  });
  it("rejects unsafe names, corrupt archives and oversized entries", async () => {
    await expect(inspectPack(Buffer.from(zipSync({ "../outside": file("x") })))).rejects.toThrow();
    await expect(inspectPack(pack.subarray(0, 20))).rejects.toThrow();
    await expect(
      inspectPack(Buffer.from(zipSync({ big: new Uint8Array(9 * 1024 * 1024) }))),
    ).rejects.toThrow();
  });
});

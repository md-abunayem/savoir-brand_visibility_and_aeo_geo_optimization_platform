import { describe, expect, it, vi } from "vitest";
import {
  checkDataForSeoCredential,
  createDataForSeoProvider,
} from "../src/services/monitoring/dataforseo.adapter.js";
import { createCredentialPreflight } from "../src/services/monitoring/credential-preflight.js";
import { createMultiEngineProvider } from "../src/services/monitoring/multi-engine.provider.js";
import type { MonitoringRequest } from "../src/services/monitoring/types.js";

const credentials = { login: "api-fixture", password: "secret-fixture" };
const input: MonitoringRequest = {
  engine: "google_ai_mode",
  model: "google-ai-mode-surface",
  promptId: "prompt",
  promptVersion: 1,
  prompt: "Compare C++ and C# at 50% scale",
  persona: "",
  geo: "GB",
  language: "en",
  sample: 1,
  simulationMethod: "prompt_context",
  collectionMethod: "licensed_serp",
  policyVersion: "test",
};
const task = (extra = {}) => ({
  status_code: 20000,
  cost: 0.004,
  tasks: [
    {
      status_code: 20000,
      cost: 0.004,
      result: [
        {
          type: "ai_mode",
          datetime: "2026-11-22 00:00:00 +00:00",
          items: [
            {
              type: "ai_overview",
              markdown: "A factual AI answer",
              references: [
                { url: "https://example.com/source", title: "Source" },
                { url: "javascript:alert(1)" },
              ],
              items: [
                {
                  type: "ai_overview_element",
                  text: "Nested text",
                  references: [
                    { url: "https://example.com/source" },
                    { url: "https://another.example/", source: "Another" },
                  ],
                },
              ],
            },
          ],
        },
      ],
      ...extra,
    },
  ],
});
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("DataForSEO Google AI Mode", () => {
  it("explains account verification errors returned with HTTP 403", async () => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        reply({ status_code: 40104, status_message: "Please verify your account" }, 403),
      );
    await expect(
      createDataForSeoProvider(credentials, transport).execute(input),
    ).rejects.toMatchObject({
      code: "DATAFORSEO_ACCOUNT_UNVERIFIED",
      retryable: false,
      category: "PERMISSION_DENIED",
      message: expect.stringContaining("Verify your DataForSEO account"),
    });
  });
  it("uses Basic authentication and the AI Mode endpoint, preserving the search prompt", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(reply(task()));
    const provider = createDataForSeoProvider(credentials, transport);
    const result = await provider.execute(input);
    const [url, options] = transport.mock.calls[0]!;
    expect(url).toBe("https://api.dataforseo.com/v3/serp/google/ai_mode/live/advanced");
    expect(options?.headers).toMatchObject({
      Authorization: `Basic ${Buffer.from("api-fixture:secret-fixture").toString("base64")}`,
    });
    expect(options?.redirect).toBe("error");
    expect(JSON.parse(String(options?.body))).toEqual([
      {
        keyword: "Compare C%2B%2B and C# at 50%25 scale",
        location_name: "United Kingdom",
        language_code: "en",
        device: "desktop",
        os: "windows",
      },
    ]);
    expect(result).toMatchObject({
      status: "succeeded",
      text: "A factual AI answer",
      modelVersion: null,
      grounded: true,
      estimatedCostUsd: 0.004,
    });
    expect(result.citations.map((c) => c.url)).toEqual([
      "https://example.com/source",
      "https://another.example/",
    ]);
    expect(result.usage.totalTokens).toBeNull();
  });

  it("authenticates using the free metadata endpoint and single-flights preflight checks", async () => {
    const transport = vi.fn<typeof fetch>().mockImplementation(async () => reply(task()));
    const preflight = createCredentialPreflight({ dataforseo: credentials }, transport);
    expect(await preflight("google_ai_mode")).toMatchObject({ ok: true, verified: true });
    expect(await preflight("google_ai_mode")).toMatchObject({ ok: true });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]![0]).toBe("https://api.dataforseo.com/v3/appendix/user_data");
    expect(transport.mock.calls[0]![1]?.body).toBeUndefined();
  });

  it.each([
    [40100, "PROVIDER_HTTP_401"],
    [40200, "PROVIDER_HTTP_402"],
    [40202, "PROVIDER_RATE_LIMITED"],
    [40207, "PROVIDER_HTTP_403"],
    [40501, "PROVIDER_HTTP_400"],
  ])("handles HTTP 200 task error %s without manufacturing an answer", async (status, code) => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(reply(task({ status_code: status, result: null })));
    await expect(
      createDataForSeoProvider(credentials, transport).execute(input),
    ).rejects.toMatchObject({ code });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("never substitutes organic search results for an AI Mode answer", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(
      reply(
        task({
          result: [{ type: "ai_mode", items: [{ type: "organic", text: "Regular search" }] }],
        }),
      ),
    );
    await expect(
      createDataForSeoProvider(credentials, transport).execute(input),
    ).rejects.toMatchObject({ code: "PROVIDER_EMPTY_ANSWER", retryable: false });
  });

  it("keeps uncertain transport errors from automatically retrying paid requests", async () => {
    const transport = vi.fn<typeof fetch>().mockRejectedValue(new Error("network"));
    await expect(
      createDataForSeoProvider(credentials, transport).execute(input),
    ).rejects.toMatchObject({
      code: "PROVIDER_NETWORK_UNCERTAIN",
      uncertain: true,
      retryable: false,
    });
  });

  it("enables only the dedicated AI Mode engine and never sends credentials to another host", async () => {
    const transport = vi.fn<typeof fetch>();
    const provider = createDataForSeoProvider(credentials, transport);
    const multi = createMultiEngineProvider({ google_ai_mode: provider });
    expect(multi.isEngineConfigured("google_ai_mode")).toBe(true);
    expect(multi.isEngineConfigured("google_ai_overviews")).toBe(false);
    await expect(
      provider.execute({ ...input, engine: "google_ai_overviews" }),
    ).rejects.toMatchObject({ code: "ENGINE_NOT_CONFIGURED" });
    expect(() =>
      createDataForSeoProvider({ ...credentials, baseUrl: "https://evil.example/v3" }, transport),
    ).toThrow("Invalid DataForSEO base URL");
    expect(transport).not.toHaveBeenCalled();
  });

  it("does not expose a vendor account body or error message during credential verification", async () => {
    const checked = await checkDataForSeoCredential(credentials, async () =>
      reply({ status_code: 40100, status_message: "secret-fixture" }),
    );
    expect(checked).toMatchObject({ ok: false, code: "PROVIDER_HTTP_401", verified: false });
    expect(JSON.stringify(checked)).not.toContain("secret-fixture");
  });
});

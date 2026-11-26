import { shadowFetch } from "../meter/observation.js";
import { z } from "zod";
import { MonitoringProviderError, type MonitoringProvider } from "./types.js";

export interface DataForSeoConfig {
  login: string;
  password: string;
  baseUrl?: string;
}

const envelope = z
  .object({
    status_code: z.number(),
    cost: z.number().nonnegative().optional(),
    tasks: z
      .array(
        z
          .object({
            status_code: z.number(),
            cost: z.number().nonnegative().optional(),
            result: z.array(z.record(z.string(), z.unknown())).nullable().optional(),
          })
          .passthrough(),
      )
      .nullable()
      .optional(),
  })
  .passthrough();

function connection(config: DataForSeoConfig) {
  if (!config.login || !config.password) throw new Error("DataForSEO login and password required");
  const url = new URL(config.baseUrl ?? "https://api.dataforseo.com/v3");
  // Basic credentials must never be forwarded to an alternate host or redirect.
  if (
    url.origin !== "https://api.dataforseo.com" ||
    url.pathname.replace(/\/+$/, "") !== "/v3" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid DataForSEO base URL");
  return {
    baseUrl: url.href.replace(/\/+$/, ""),
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.login}:${config.password}`, "utf8").toString("base64")}`,
      "Content-Type": "application/json",
    },
  };
}

function taskError(code: number): MonitoringProviderError {
  if (code === 40100) return new MonitoringProviderError("PROVIDER_HTTP_401", false);
  if (code === 40104) return new MonitoringProviderError("DATAFORSEO_ACCOUNT_UNVERIFIED", false);
  if ([40201, 40207].includes(code)) return new MonitoringProviderError("PROVIDER_HTTP_403", false);
  if ([40200, 40203, 40210].includes(code))
    return new MonitoringProviderError("PROVIDER_HTTP_402", false);
  if ([40202, 40205, 40206, 40209].includes(code))
    return new MonitoringProviderError("PROVIDER_RATE_LIMITED", true, 60);
  if (code >= 40500 && code < 40600) return new MonitoringProviderError("PROVIDER_HTTP_400", false);
  // Do not automatically repeat billable search requests on vendor/parse failures.
  return new MonitoringProviderError("DATAFORSEO_TASK_FAILED", false);
}

async function readResponse(response: Response) {
  const httpError = () =>
    new MonitoringProviderError(
      response.status === 429 ? "PROVIDER_RATE_LIMITED" : `PROVIDER_HTTP_${response.status}`,
      response.status === 429,
      response.status === 429 ? 60 : 0,
      response.status >= 500,
      response.status,
    );
  let raw: unknown;
  try {
    const body = await response.text();
    if (body.length > 2_000_000) throw new Error("oversize");
    raw = JSON.parse(body);
  } catch {
    if (!response.ok) throw httpError();
    throw new MonitoringProviderError("PROVIDER_MALFORMED", false, 0, true);
  }
  const parsed = envelope.safeParse(raw);
  if (parsed.success && parsed.data.status_code !== 20000) throw taskError(parsed.data.status_code);
  if (!response.ok) throw httpError();
  if (!parsed.success) throw new MonitoringProviderError("PROVIDER_MALFORMED", false, 0, true);
  if (parsed.data.status_code !== 20000) throw taskError(parsed.data.status_code);
  const task = parsed.data.tasks?.[0];
  if (!task) throw new MonitoringProviderError("PROVIDER_MALFORMED", false, 0, true);
  if (task.status_code !== 20000) throw taskError(task.status_code);
  return { raw, data: parsed.data, task };
}

/** Free account metadata check; never invokes a search or returns account details. */
export async function checkDataForSeoCredential(
  config: DataForSeoConfig,
  transport: typeof fetch = fetch,
) {
  const { baseUrl, headers } = connection(config);
  try {
    const response = await transport(`${baseUrl}/appendix/user_data`, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    await readResponse(response);
    return { ok: true, code: null, transient: false, verified: true };
  } catch (error) {
    const code =
      error instanceof MonitoringProviderError ? error.code : "PROVIDER_PREFLIGHT_UNAVAILABLE";
    return {
      ok: false,
      code,
      transient: ![
        "PROVIDER_HTTP_401",
        "PROVIDER_HTTP_403",
        "PROVIDER_HTTP_402",
        "PROVIDER_HTTP_400",
        "DATAFORSEO_ACCOUNT_UNVERIFIED",
      ].includes(code),
      verified: false,
    };
  }
}

type Item = Record<string, unknown>;
const objects = (value: unknown): Item[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is Item =>
          entry !== null && typeof entry === "object" && !Array.isArray(entry),
      )
    : [];
function answerText(item: Item): string {
  if (typeof item.markdown === "string" && item.markdown.trim()) return item.markdown.trim();
  if (typeof item.text === "string" && item.text.trim()) return item.text.trim();
  return objects(item.items).map(answerText).filter(Boolean).join("\n\n");
}

export function createDataForSeoProvider(
  config: DataForSeoConfig,
  transport: typeof fetch = fetch,
): MonitoringProvider {
  const { baseUrl, headers } = connection(config);
  return {
    async execute(request) {
      if (request.engine !== "google_ai_mode")
        throw new MonitoringProviderError("ENGINE_NOT_CONFIGURED", false);
      if (
        !request.prompt.trim() ||
        request.prompt.length > 700 ||
        !/^[A-Za-z]{2}$/.test(request.geo)
      )
        throw new MonitoringProviderError("PROVIDER_HTTP_400", false);
      const region = request.geo.toUpperCase();
      const location = new Intl.DisplayNames(["en"], { type: "region" }).of(region);
      if (!location || location === region)
        throw new MonitoringProviderError("PROVIDER_HTTP_400", false);
      const start = Date.now();
      let response: Response;
      try {
        response = await shadowFetch(
          "dataforseo.live",
          request.model,
          transport,
        )(`${baseUrl}/serp/google/ai_mode/live/advanced`, {
          method: "POST",
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(60000),
          body: JSON.stringify([
            {
              keyword: request.prompt.replace(/%/g, "%25").replace(/\+/g, "%2B"),
              location_name: location,
              language_code: request.language.toLowerCase(),
              device: "desktop",
              os: "windows",
            },
          ]),
        });
      } catch {
        throw new MonitoringProviderError("PROVIDER_NETWORK_UNCERTAIN", false, 0, true);
      }
      const { raw, data, task } = await readResponse(response);
      const result = task.result?.[0];
      if (!result || result.type !== "ai_mode")
        throw new MonitoringProviderError("PROVIDER_MALFORMED", false, 0, true);
      const answers = objects(result.items).filter((item) => item.type === "ai_overview");
      const text = answers.map(answerText).filter(Boolean).join("\n\n");
      if (!text) throw new MonitoringProviderError("PROVIDER_EMPTY_ANSWER", false);
      const sources = new Map<string, string>();
      function collect(item: Item) {
        for (const source of [...objects(item.references), ...objects(item.links)]) {
          if (typeof source.url !== "string") continue;
          try {
            const url = new URL(source.url);
            if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
              continue;
            const title =
              typeof source.title === "string"
                ? source.title
                : typeof source.source === "string"
                  ? source.source
                  : "";
            sources.set(url.href, title);
          } catch {
            /* Ignore invalid source URLs. */
          }
        }
        objects(item.items).forEach(collect);
      }
      answers.forEach(collect);
      const citations = [...sources].map(([url, title]) => ({ url, title }));
      return {
        status: "succeeded",
        text,
        modelVersion: null,
        latencyMs: Date.now() - start,
        usage: { inputTokens: null, outputTokens: null, totalTokens: null },
        citations,
        searchQueries: [request.prompt],
        searchEntryPoint: {
          provider: "dataforseo",
          surface: "google_ai_mode",
          collectedAt: result.datetime ?? null,
        },
        grounded: citations.length > 0,
        raw,
        estimatedCostUsd: task.cost ?? data.cost ?? null,
        refusalReason: null,
      };
    },
  };
}

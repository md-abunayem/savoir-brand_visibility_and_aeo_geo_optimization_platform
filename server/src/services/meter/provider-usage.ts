import { createHash } from "node:crypto";

export const endpoints = [
  "openai.responses",
  "gemini.generate",
  "gemini.embed",
  "openrouter.chat",
  "serper.overview",
  "dataforseo.live",
  "firecrawl.scrape",
] as const;
export type Endpoint = (typeof endpoints)[number];
export const units = [
  "input_uncached",
  "input_cached",
  "output_billed",
  "web_calls",
  "grounding_billed_queries",
  "native_search",
  "serper_credits",
  "live_tasks",
  "crawl_credits",
  "embedding_tokens",
  "other_units",
] as const;
type Count = number | null;
export type Receipt = {
  returnedModel: string | null;
  referenceHash: string | null;
  reportedUsd: string | null;
  units: Partial<Record<(typeof units)[number], Count>>;
  detail: Record<string, Count>;
};
const object = (x: unknown): Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const list = (x: unknown) => (Array.isArray(x) ? x.map(object) : []);
const count = (x: unknown): Count =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? x : null;
export const safeModel = (x: unknown) =>
  typeof x === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,149}$/.test(x) ? x : null;
const subtract = (all: Count, part: Count) =>
  all !== null && part !== null && part <= all ? all - part : null;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const usd = (v: unknown) =>
  typeof v === "number" || typeof v === "string"
    ? /^(0|[1-9]\d{0,11})(\.\d{1,12})?$/.test(String(v))
      ? String(v)
      : null
    : null;

/** Only disjoint quantities in units can be valued. Diagnostic counts never add to COGS. */
export function normalizeUsage(
  endpoint: Endpoint,
  raw: unknown,
  requestId: string | null,
  toolsEnabled: boolean,
): Receipt {
  const body = object(raw),
    usage = object(body.usage),
    meta = object(body.usageMetadata);
  const r: Receipt = {
    returnedModel: null,
    referenceHash: null,
    reportedUsd: null,
    units: {},
    detail: {},
  };
  let ref = body.id ?? body.responseId ?? requestId;
  if (endpoint === "openai.responses" || endpoint === "openrouter.chat") {
    const openai = endpoint === "openai.responses";
    r.returnedModel = safeModel(body.model);
    const input = count(openai ? usage.input_tokens : usage.prompt_tokens);
    const cached = count(
      object(openai ? usage.input_tokens_details : usage.prompt_tokens_details).cached_tokens,
    );
    const output = count(openai ? usage.output_tokens : usage.completion_tokens);
    r.detail = {
      input,
      output,
      reasoning: count(
        object(openai ? usage.output_tokens_details : usage.completion_tokens_details)
          .reasoning_tokens,
      ),
      total: count(usage.total_tokens),
    };
    r.units = {
      input_uncached: subtract(input, cached),
      input_cached: cached !== null && input !== null && cached > input ? null : cached,
      output_billed: output,
    };
    if (
      (r.detail.total !== null &&
        input !== null &&
        output !== null &&
        r.detail.total !== input + output) ||
      (r.detail.reasoning !== null && output !== null && r.detail.reasoning > output)
    )
      r.units.other_units = null;
    if (openai) {
      const items = list(body.output),
        calls = items.filter((i) => i.type === "web_search_call");
      r.units.web_calls = Array.isArray(body.output) ? calls.length : null;
      for (const action of ["search", "open_page", "find_in_page"])
        r.detail[action] = Array.isArray(body.output)
          ? calls.filter((c) => object(c.action).type === action).length
          : null;
    } else {
      r.units.native_search = count(object(usage.server_tool_use).web_search_requests);
      r.reportedUsd = usd(usage.cost);
    }
  } else if (endpoint === "gemini.generate") {
    r.returnedModel = safeModel(body.modelVersion);
    const input = count(meta.promptTokenCount),
      cached = count(meta.cachedContentTokenCount);
    const candidate = count(meta.candidatesTokenCount),
      thinking = count(meta.thoughtsTokenCount),
      total = count(meta.totalTokenCount),
      toolInput = count(meta.toolUsePromptTokenCount);
    const candidates = list(body.candidates);
    const queries = candidates.map((c) => object(c.groundingMetadata).webSearchQueries);
    const queryCount =
      queries.length && queries.every(Array.isArray)
        ? queries.reduce<number>((n, v) => n + (v as unknown[]).length, 0)
        : null;
    // When thinking is absent, an exact total equal to prompt + candidates confirms zero residual.
    const billed =
      candidate === null
        ? null
        : thinking !== null
          ? candidate + thinking
          : input !== null && total === input + candidate
            ? candidate
            : null;
    r.detail = { input, candidate, thinking, total, toolInput, groundingQueries: queryCount };
    r.units = {
      input_uncached: subtract(input, cached),
      input_cached: cached !== null && input !== null && cached > input ? null : cached,
      output_billed: billed,
      grounding_billed_queries: !toolsEnabled || queryCount === 0 ? 0 : null,
    };
    if (
      toolInput ||
      (total !== null && input !== null && billed !== null && total !== input + billed)
    )
      r.units.other_units = null;
  } else if (endpoint === "gemini.embed") {
    r.returnedModel = safeModel(body.modelVersion);
    const embeddings = list(body.embeddings);
    const tokens = embeddings.map((e) => count(object(e.statistics).tokenCount));
    r.units.embedding_tokens =
      count(meta.promptTokenCount) ??
      (tokens.length && tokens.every((x): x is number => x !== null)
        ? tokens.reduce((a, b) => a + b, 0)
        : null);
  } else if (endpoint === "serper.overview") {
    r.units.serper_credits = count(body.credits);
  } else if (endpoint === "firecrawl.scrape") {
    const metadata = object(object(body.data).metadata);
    r.units.crawl_credits = count(metadata.creditsUsed) ?? count(body.creditsUsed);
    ref = metadata.scrapeId ?? ref;
  } else {
    const tasks = list(body.tasks);
    r.detail.taskStatus = count(tasks[0]?.status_code);
    r.units.live_tasks = tasks.length === 1 && tasks[0].status_code === 20000 ? 1 : null;
    // The live adapter submits one task. Envelope and task costs can describe the same spend.
    r.reportedUsd = usd(body.cost) ?? (tasks.length === 1 ? usd(tasks[0].cost) : null);
    ref = tasks[0]?.id ?? ref;
  }
  r.referenceHash = typeof ref === "string" && ref.length > 0 ? hash(ref) : null;
  return r;
}

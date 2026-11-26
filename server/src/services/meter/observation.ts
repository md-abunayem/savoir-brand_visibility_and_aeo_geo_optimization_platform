import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { normalizeUsage, safeModel, type Endpoint } from "./provider-usage.js";
import { requestTrace } from "../../observability/trace.js";

type Origin = {
  tenantId: string | null;
  purpose: string;
  rootId?: string;
  parentId?: string;
  attemptId?: string;
};
type PendingReceipt = {
  outcome: string;
  status?: number;
  evidence: ReturnType<typeof normalizeUsage>;
};
export function shadowOperationId(...parts: string[]) {
  const h = createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    "8" + h.slice(13, 16),
    "a" + h.slice(17, 20),
    h.slice(20, 32),
  ].join("-");
}
type Attempt = {
  id: string;
  root: string;
  parent: string;
  tenant: string | null;
  purpose: string;
  endpoint: Endpoint;
  requested: string | null;
  account: string | null;
  transport: string;
  started: string;
  pending?: PendingReceipt;
};
type Scope = {
  pool: Pool;
  root: string;
  parent: string;
  origin: Origin;
  attempts: Attempt[];
  completed: boolean;
};
const scopes = new AsyncLocalStorage<Scope>();
const settings = new WeakMap<Pool, { account: string | null; transport: string }>();
const platform = "00000000-0000-0000-0000-000000000000";
export function configureShadow(
  pool: Pool,
  account: string | undefined,
  transport: "node" | "cloudflare",
) {
  settings.set(pool, { account: account ?? null, transport });
}
export function withShadow<T>(pool: Pool, origin: Origin, fn: () => Promise<T>): Promise<T> {
  const previous = scopes.getStore();
  const root =
    origin.rootId ?? (previous?.origin.tenantId === origin.tenantId ? previous.root : randomUUID());
  return scopes.run(
    {
      pool,
      root,
      parent:
        origin.parentId ??
        (previous?.root === root ? shadowOperationId(root, previous.parent, origin.purpose) : root),
      origin,
      attempts: [],
      completed: false,
    },
    async () => {
      try {
        const result = await fn();
        await shadowCompletion("operation_completed");
        return result;
      } catch (error) {
        await shadowCompletion("operation_failed");
        throw error;
      }
    },
  );
}
function warn(stage: string) {
  const logger = requestTrace()?.logger;
  if (logger) logger.warn({ stage }, "Shadow observation incomplete");
  else console.warn("Shadow observation incomplete", stage);
}
async function persist(
  s: Scope,
  a: Attempt,
  phase?: "receipt" | "completion",
  outcome?: string,
  status?: number,
  evidence: unknown = {},
) {
  // Own short transaction; never borrow a wallet, lease, or business transaction.
  try {
    const db = await s.pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('savoir.meter_scope',$1,true)", [a.tenant ?? platform]);
      await db.query(
        `INSERT INTO meter_provider_attempts(id,root_id,parent_id,tenant_id,purpose,endpoint,requested_model,account_scope,transport,started_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10::timestamptz,clock_timestamp())) ON CONFLICT DO NOTHING`,
        [
          a.id,
          a.root,
          a.parent,
          a.tenant,
          a.purpose,
          a.endpoint,
          a.requested,
          a.account,
          a.transport,
          phase ? a.started : null,
        ],
      );
      if (phase)
        await db.query(
          `INSERT INTO meter_provider_outbox(attempt_id,scope_id,phase,outcome,http_status,evidence)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
          [a.id, a.tenant ?? platform, phase, outcome, status ?? null, JSON.stringify(evidence)],
        );
      await db.query("COMMIT");
    } catch (err) {
      await db.query("ROLLBACK");
      throw err;
    } finally {
      db.release();
    }
    return true;
  } catch {
    warn(phase ?? "dispatch");
    return false;
  }
}
async function recordReceipt(s: Scope, a: Attempt, r: PendingReceipt) {
  if (await persist(s, a, "receipt", r.outcome, r.status, r.evidence)) delete a.pending;
  else a.pending = r;
}
export async function drainShadow(pool: Pool) {
  try {
    await pool.query("SELECT public.savoir_meter_project(100)");
  } catch {
    warn("projection");
  }
}
export async function shadowCompletion(
  outcome: string,
  evidence: { evidenceBytes?: number; evidenceHash?: string } = {},
) {
  const s = scopes.getStore();
  if (!s || s.completed) return;
  s.completed = true;
  for (const a of s.attempts) {
    if (a.pending) await recordReceipt(s, a, a.pending);
    await persist(s, a, "completion", outcome, undefined, evidence);
  }
  if (s.attempts.length) await drainShadow(s.pool);
}
const maxEvidenceBytes = 2_000_000;
async function financialFields(response: Response): Promise<unknown> {
  if (Number(response.headers.get("content-length")) > maxEvidenceBytes) return null;
  const reader = response.clone().body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0,
    body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxEvidenceBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    // Preserve wire decimal lexemes for reported monetary amounts without matching inside JSON strings.
    const exact = body.replace(
      /("(?:[^"\\]|\\.)*")(?:(\s*:\s*)(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?))?/gu,
      (token, key, sep, value) =>
        key === '"cost"' && value !== undefined ? key + sep + JSON.stringify(value) : token,
    );
    return JSON.parse(exact);
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
export function shadowFetch(
  endpoint: Endpoint,
  requested: string | null,
  transport: typeof fetch = fetch,
  toolsEnabled = true,
): typeof fetch {
  return async (input, init) => {
    const s = scopes.getStore();
    if (!s) return transport(input, init);
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
    );
    const official: Record<Endpoint, string> = {
      "openai.responses": "api.openai.com",
      "openrouter.chat": "openrouter.ai",
      "gemini.generate": "generativelanguage.googleapis.com",
      "gemini.embed": "generativelanguage.googleapis.com",
      "serper.overview": "google.serper.dev",
      "dataforseo.live": "api.dataforseo.com",
      "firecrawl.scrape": "api.firecrawl.dev",
    };
    const config = settings.get(s.pool);
    const a: Attempt = {
      id: s.origin.attemptId && s.attempts.length === 0 ? s.origin.attemptId : randomUUID(),
      root: s.root,
      parent: s.parent,
      tenant: s.origin.tenantId,
      purpose: s.origin.purpose,
      endpoint,
      requested: safeModel(requested),
      account: url.origin === "https://" + official[endpoint] ? (config?.account ?? null) : null,
      transport: config?.transport ?? "node",
      started: new Date().toISOString(),
    };
    s.attempts.push(a);
    await persist(s, a);
    let response: Response;
    try {
      response = await transport(input, init);
    } catch (error) {
      await recordReceipt(s, a, {
        outcome: "network_uncertain",
        evidence: normalizeUsage(endpoint, null, null, toolsEnabled),
      });
      throw error;
    }
    try {
      const raw = await financialFields(response);
      const receipt = normalizeUsage(
        endpoint,
        raw,
        response.headers.get("x-request-id") ?? response.headers.get("x-goog-request-id"),
        toolsEnabled,
      );
      await recordReceipt(s, a, {
        outcome: !response.ok ? "http_failure" : raw === null ? "unreadable" : "response",
        status: response.status,
        evidence: receipt,
      });
    } catch {
      warn("extract");
    }
    return response;
  };
}

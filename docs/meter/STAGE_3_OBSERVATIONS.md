# Stage 3 · Shadow provider observations

Finance operators can open **Platform Admin → Meter → Plans → Observed costs and invoice reconciliation** to inspect a provider transmission, its outcome, its downstream business result, and its valuation. A returned expense can survive a rejected answer, a failed S3 write, or a failed monitoring settlement. Customer prices, reservations and Stripe fulfillment continue through their existing authorities.

## Evidence and identity

| Provider path | Evidence retained |
| --- | --- |
| OpenAI Responses | Returned model, input split between cached and uncached tokens, inclusive output, reasoning detail, web search call count and action counts |
| OpenRouter Chat | Returned model, token partitions and native search count when returned, reported cost when present |
| Gemini generation, Studio, classifier and review | Returned model version, prompt/cache partition, candidate and thinking counts, grounding-query count. Account-level billable grounding can remain unknown. |
| Gemini embeddings | Returned token count or per-embedding statistics when supplied. The active memory route requests `text-embedding-004` and 768 dimensions. |
| Serper AI Overviews | Returned credits for the licensed retrieval request. A surface name identifies the requested collection surface. |
| DataForSEO AI Mode | The existing Live Advanced adapter submits one task. The envelope and task can report the same expense. The envelope amount takes precedence. Standard and credential preflight produce no Live observation. |
| Firecrawl | Returned scrape credits and hashed scrape identifier when supplied. Direct HTML fallback incurs no Firecrawl attempt. |

A queue message carries the monitoring run ID and engine. Both workers use the same PostgreSQL claim to recover tenant and lease. The run is the root, and the lease identifies the first actual transmission. Another physical fetch gets another attempt ID. A duplicate delivery without a claim produces no observation. Grader and technical audit operations use their persisted report or audit IDs. Tenantless public operations carry an explicit platform scope. The private S3 monitoring object includes the run, parent, attempt and tenant alongside the existing evidence. SQL retains a hash of the vendor identifier, minimized counters and outcomes. Prompts, returned answer text, search queries and credentials are excluded from the new finance records.

Each dispatch and each receipt uses a short transaction independent of business settlement. The receipt itself is the immutable outbox entry. The projector locks pending receipts and inserts one valuation per attempt. Operation completion retries a failed receipt write once with the same minimized evidence. A subsequent monitoring tick can process outstanding committed receipts. Reads and cache hits have no provider dispatch path. A process loss during a database outage can still leave an unconfirmed dispatch, or an unobserved call when dispatch persistence also failed. A response exceeding the 2 MB inspection limit retains an unknown-usage receipt. Billing reconciliation is needed in both cases.

## Valuation and reconciliation

Register an account alias through the optional `METER_ACCOUNT_SCOPE` setting consistently on HTTP servers and workers. Use a nonsecret identifier for the appropriate group of provider accounts. Enter a dated, documented tariff under the provider endpoint, account alias, and returned model (empty for retrieval). A known subtotal sums only evidenced disjoint quantities with a matching unit price. The projector selects the most recent effective start among qualifying versions registered by dispatch time. Missing evidence leaves the total null. The v4 candidate assumptions stay in the draft simulator.

Invoice imports accept up to 250 redacted lines per transaction. Finance can preview, then append. Vendor, account, bill reference and line reference identify a line. Replays are idempotent, and conflicting values reject the batch. Matched invoice lines are compared with the original observed valuation only when their currency agrees. Provider, payment and storage allocations have separate totals by currency and tenant. An unmatched account charge can be recorded before an allocation is available. Enter separate source-backed adjustment lines for corrections. Retain original documents in Finance's private evidence store and use opaque references here.

The new tables force RLS. The runtime can append scoped observations and request projection. The operator API requires an authenticated operator with `finance_approver`, uses no-store responses, and checks CSRF on writes. The reverse migration requires an empty evidence store and the matching migration head. Once evidence exists, use a forward correction so the audit trail survives.

## Changed paths

All paths below are relative to the repository root.

| Area | Paths |
| --- | --- |
| Storage | `server/drizzle/0058_meter_observations.sql`, `server/drizzle/rollback/0058_meter_observations.sql`, `server/drizzle/meta/_journal.json`, `server/src/db/schema.ts` |
| Meter services | `server/src/services/meter/observation.ts`, `provider-usage.ts`, `shadow-admin.ts` in the same directory |
| Monitoring | `server/src/services/monitoring/` — `openai.adapter.ts`, `openrouter.adapter.ts`, `gemini.adapter.ts`, `serp.adapter.ts`, `dataforseo.adapter.ts`, `types.ts`, `monitoring.service.ts`, `processor.ts` |
| Product services | Under `server/src/services/` — `answer/answer-pipeline.service.ts`, `content/content-studio.service.ts`, `content/fact-checker.service.ts`, `grader/grader.service.ts`, `intelligence/qa-classifier.service.ts`, `intelligence/qa.service.ts`, `memory/memory.service.ts`, `onboarding.service.ts`, `publishing/approval.service.ts`, `technical/firecrawl-crawler.ts`, `technical/technical-audit.service.ts` |
| Runtime | `server/src/application.ts`, `server/src/config/env.ts`, `server/src/workers/monitoring.worker.ts`, `server/src/workers/technical-audit.worker.ts`, `server/cloudflare/runtime.ts` |
| Admin | `server/src/routes/operator.routes.ts`, `server/src/services/admin/operator.service.ts`, `server/src/config/operator-openapi.ts`, `client/components/meter-observations.tsx`, `client/components/meter-plans.tsx` |
| Customer provenance labels | `client/components/project-portal.tsx`, `client/components/workspace.tsx` |
| Tests | `server/tests/meter-observations.test.ts`, `server/tests/integration/meter-observations.test.ts`, `server/tests/integration/meter-catalog.test.ts`, `server/tests/integration/monitoring.test.ts`, `server/tests/operator-http.test.ts`, `server/tests/dataforseo.test.ts`, `client/tests/browser/meter-plans.spec.ts` |

## Local verification

- The full server unit run passed 504 tests across 72 files. All eight operator HTTP tests passed after adding the Finance access regression. The DataForSEO and Serper adapter tests passed with retrieval model provenance set to null.
- Five PostgreSQL observation tests cover schema rejection after provider success, S3 and settlement failures, duplicate queue delivery, transient receipt-write recovery, concurrent projection, partial costs, wire decimal precision, immutable records, RLS and replay-safe invoice import. Existing catalog, simulator, answer pipeline, billing fulfillment, multi-engine and monitoring regression suites were exercised against disposable local PostgreSQL. One development-provisioning subprocess initially failed to read the Windows sandbox user profile. Its isolated rerun passed.
- Both local Playwright tests passed using fixture responses. They cover Finance import preview, invalidation of a preview after editing the input, and the existing draft editor. The local dev server emitted a Wrangler diagnostic about its per-user log and registry directory permissions. The browser completed both workflows.
- A local Node/workerd comparison ran the same observation code around a mocked OpenAI response. Each runtime made one transport call, returned the original response, and produced identical financial evidence.
- Server, Cloudflare and client TypeScript checks passed. Provider responses, S3 writes and queue deliveries in the failure tests were simulated. No paid provider requests, production migrations, backfills or deployments were executed.

## Evidence and capacity still required

- Finance needs provider account-specific tariffs and invoice lines, actual payment fees, storage invoices, and a documented allocation basis. Pack commitments, discounts, shared grounding allowances, missing cache or tool counters and mixed-currency differences can prevent a complete total.
- The default monitoring scheduler allows 100 calls per engine per day with a ten-second spacing setting. Validate shared account quotas, competing workloads, retry volume, Firecrawl pack consumption and peak worker concurrency against production evidence. No production load or capacity measurement was performed.
- Size the PostgreSQL connection pool, projection throughput, queue backlog and S3 evidence retention against measured attempt volume. Current Node and Cloudflare pool settings differ. Local parity checks exercise shared application code and mocked transports.
- Model access, current availability of the configured embedding endpoint, any vector reindexing work, and a future GPT-4o replacement require separate verification. Stage 3 captures the model actually returned by each operation.

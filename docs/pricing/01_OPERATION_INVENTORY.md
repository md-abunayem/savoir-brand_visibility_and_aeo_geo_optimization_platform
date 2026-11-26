# Implemented operation inventory

Date: 2026-11-21. This is a static implementation inventory, not a production activity measurement. **All proposed charge policies below are recommendations.** Operation IDs identify economic boundaries; endpoint IDs in the appendix identify technical entry points. One feature execution may use several entry points. Never charge both a feature and its included child.

## Trace and accounting conventions

Browser actions use `client/lib/api.ts` and feature components in `client/components/`; API mounts live in `server/src/app.ts`, dependency/model wiring in `server/src/application.ts`. Frontend requests use `cache:no-store`; this does not disable backend dashboard caching. API route authorization/rate-limit/CSRF/tenant queries and error responses contribute shared infrastructure usage to every applicable operation. No per-route production query count, CPU measurement, token distribution or invoice was available.

Profiles below supply each operation's provider/call/token/search/crawl/storage/retry/frequency/measurement and billing properties. The endpoint register expands exact method/path/handler references; methods without dedicated charge units inherit their profile's included/free policy. `N` means the actual validated batch/page/sample count, not an assumed constant. `A` is actual provider attempts, not dispatch attempts. Measurements refer to available fields, not observed values.

## Product operation profiles

| ID / feature / visible action | Trigger and exact implementation files | Dependencies, calls and behavior | Accounting, gaps and proposed billing boundary |
| --- | --- | --- | --- |
| OP01 Project creation/initialization and launch | onboarding `/activate`, project-management `/projects` and `/:id/launch`; `server/src/services/onboarding.service.ts`, `project-management.service.ts`, `project.service.ts` | SQL creates project/entities/prompts/schedules/credits; activation may wake monitoring dispatch. Explicit launch creates immediate OP04 runs or schedules by selected engine and saved country/language tuple; optional crawl triggers OP03 with idempotency key. No LLM for local seed catalog or cost estimate | Bundle setup; charge child accepted samples/pages under declared allowances, no extra setup debit. Capture activation/launch ID and resulting run/schedule/audit IDs. Initial allocation is entitlement, not USD expense or revenue |
| OP02 Domain analysis | onboarding `/analyze-domain`; `server/src/services/onboarding.service.ts` | One Firecrawl /v1/scrape if configured, direct homepage fetch fallback, HTML parsing/category inference. Persist/cache onboarding analysis state; local competitor/seed templates are not paid AI research | Bundle/cap onboarding; attribute scrape to setup only. Missing actual credits, response bytes, provider request ID and fallback cost |
| OP03 Technical AEO audit / crawl / score | technical `POST /audits`, schedule; `server/src/services/technical/technical-audit.service.ts`, `firecrawl-crawler.ts`, `aeo-rule-engine.ts`; `server/src/workers/technical-audit.worker.ts`, `server/src/jobs/technical-audit-queue.ts` | Queue or inline async path. Site-wide robots/llms/sitemap fetches, breadth-first page scan, <=500 requested pages; Firecrawl-first when key configured, direct fallback. Rule scoring, duplicate-final-URL exclusions; SQL header/page/issue writes. No model inference | Bill one audit with explicit page allowance OR pages, not audit plus same pages twice. Attempted/fetched/scored/excluded/failure/duration/provenance fields exist. No crawl ledger caller found; provider credits/redirect bytes/resources missing. Queue 3 attempts does not prove 3 paid crawls; service status gates matter |
| OP04 Visibility monitoring / multi-engine samples | monitoring run/schedule routes; `server/src/services/monitoring/monitoring.service.ts`, `processor.ts`, `multi-engine.provider.ts`, adapters; `server/src/jobs/monitoring-dispatch.ts`, `server/src/workers/monitoring.worker.ts`, `server/cloudflare/jobs.ts` | Durable SQL reservation → request queue → preflight → immutable model request → S3 evidence → settlement → OP05. One provider call/sample/attempt; engines OpenAI, Gemini, OpenRouter, Google AI Overviews via Serper. Total fan-out explicit prompt×target×sample×configured context tuples. No automatic cross-model fallback | Natural billable unit = completed sample under declared refusal policy. Existing 1 run=1 monitoring credit; succeeded/refused commit, failed/uncertain release. Input/output/total, estimatedCost, latency, raw evidence, modelVersion exist; full tools/cache/reasoning/failed-attempt spend missing. Retries <=4 durable run attempts; unknown network outcomes uncertain |
| OP05 Answer Intelligence / entity, mention, claim and citation extraction | monitoring completion/answer worker; `server/src/services/answer/answer-pipeline.service.ts`, `entity-extractor.ts`, `citation-extractor.ts`, `claims-extractor.ts`, `answer.service.ts`; `server/src/workers/answer.worker.ts` | Deterministic parsing and SQL, advisory lock/already-parsed guard; worker concurrency 5. Search-free, no embeddings/model tokens. Citation URLs are parsed evidence, not new web retrieval calls | Included in OP04. Extraction replay is not a new paid sample. Meter CPU/rows and parser version; do not invent `ai.tokens` for local matching |
| OP06 Visibility analytics/history/overview | visibility routes; `server/src/services/analytics/visibility.service.ts`, `statistics.ts`, `project-analytics-snapshots.ts`, `server/src/services/project-insights.ts` | SQL over stored samples, aggregate/statistical calculations and snapshot reads/rebuilds. Cache/refresh where wired. No new paid generation from dashboard read | Bundle reads; track query/row/CPU/cache usage. Snapshot refresh is shared analysis of existing samples, no extra customer sample |
| OP07 Citation Intelligence | citation routes; `server/src/services/analytics/citation.service.ts` | SQL aggregates, source/domain classification, monitored citation CRUD, comparisons over stored answers; no search API invocation | Bundle with monitoring; count stored citations/queries only internally. Do not charge a citation URL as a search action |
| OP08 Competitor Intelligence | competitor CRUD/leaderboard/head-to-head/gaps/discover/candidates; `server/src/services/analytics/competitor.service.ts`, `competitor-metrics.service.ts` | Stored mentions/cited domains, deterministic candidate inference, SQL per prompt/competitor loops. Discovery does not call social research credentials. Additional tracked competitors increase analytics CPU/query fan-out, not automatically model-call count | Bundle analytics; independent page comparison is OP10. Missing query cost/resource attribution; candidate count is not paid provider requests |
| OP09 Content inventory / gaps / clustering / briefs | content sync/gaps/briefs; `server/src/services/content/content.service.ts`, `content-clustering.ts`, `content-scorer.ts`, `content-brief-generator.ts` | Reuse technical crawl pages, parse content, local scoring/keyword grouping, deterministic brief generation and export. No LLM embeddings or paid inference. CPU scales with pages/prompts and grouping comparisons | Bundle in content allowance. Crawl import must not re-charge original OP03 pages. Record crawl source ID, row counts and brief/export IDs |
| OP10 Owned/competitor page comparison | content comparison route → `comparePageAgainstCompetitor`; `server/src/services/content/content.service.ts`, `server/src/services/publishing/public-http.ts` | Two parallel direct public HTTPS page fetches; local score/compare, no Firecrawl or model invocation. Retries not explicit at feature level; repeat clicks can refetch | Bundle/cap comparisons or define one comparison unit; do not count as monitoring. Missing bytes/duration/cache identity |
| OP11 Content Studio generation | studio `POST /generate`; `server/src/services/publishing/approval.service.ts`, `server/src/services/content/content-studio.service.ts` | Approved memory semantic query = 1 OP14 embedding; local SQL rules retrieval; 1 Gemini JSON generation (temperature .2, 16,000 output cap, 60s), then OP12 fact checker. Returns six-channel document incl. LinkedIn caption; no generated image/video. Context <=100,000 bytes; response <=200,000 bytes, neither proves token usage | Bill once per accepted generation including initial embedding/review. SDK usage/model IDs not persisted; schema failure can follow paid completion. Generation includes review; do not sell each channel as an extra model request |
| OP12 Independent fact checking / review | studio `/drafts/:id/review`, and OP11 child; `server/src/services/content/fact-checker.service.ts`, `server/src/services/publishing/approval.service.ts` | Local checks and current approved facts/rules; model review Gemini JSON, temperature 0, maxOutputTokens 16,000, 60s. No live web fact retrieval; inspect deterministic short-circuit outcomes separately. Approve uses stored validation and SQL, not a new review | Included initial review; subsequent explicit review can be separate limited unit. Record whether model invoked and actual usage even if revision conflict prevents save |
| OP13 Question/query ingestion and classification | QA `POST /ingest`; `server/src/services/intelligence/qa.service.ts`, `qa-classifier.service.ts` | Normalize/deduplicate JSON/CSV and classify remaining questions. At most 100 questions per classifier invocation; chunks <=25 → ceil(N/25) Gemini calls, output cap 4,096, temperature 0, 30s. GSC question detection alone is local | Bill accepted classified questions or batch, not both. Earlier batches may incur spend before later failure rolls back import. Missing usage/dedup-hit/failure cost records |
| OP14 Brand/product memory embeddings | `server/src/services/memory/memory.service.ts` saveBrandMemory/saveProductMemory/searchRelevantFacts; OP11 and internal callers | 1 text-embedding-004 request/save or semantic query; approved-facts/rules reads use SQL without embedding. 768-d vectors stored in PostgreSQL; cosine similarity returns <=20. Service capability exists; no direct memory HTTP route found | Internal child of generation/setup or future explicit save. Do not claim a public memory CRUD endpoint. Missing tokens/request IDs/costs; no embed-result cache proven |
| OP15 AXO readiness / FAQ/schema/robots/llms drafts | AXO routes; `server/src/services/axo/axo.service.ts`, `draft-generator.ts`, `robots-policy-builder.ts`, `llms-validator.ts`, `readiness.ts`, `website-fetch.ts` | Direct website fetches for live checks plus local parsing/template generation/validation and DB; no provider model tokens. Readiness versus regeneration versus live verify are distinct execution modes | Bundle; attribute network to live check only. No LLM charge for schema JSON or draft template |
| OP16 Action Center | action routes; `server/src/services/action-center/action-center.service.ts`, `action-harvester.ts`, `fix-generator.ts`, `action-verifier.ts` | Local findings harvest/prioritization/templates from stored analyses; live verification fetches robots/llms/page by action type; DB workflow/status history | Bundle generated fixes with initiating audit; explicit live reverify can have usage limit. No model inference from fix-generator naming |
| OP17 Grader scan / initial public website scoring | grader scan/retry/poll/claim routes; `server/src/services/grader/grader.service.ts` | Abuse/Turnstile/SQL daily guard, homepage/robots/llms HTTP checks, 14 local prompt templates, OpenAI/Gemini configured engines, one sample per engine/prompt, deterministic scoring/report. Up to 28 model calls before synthetic guard stops further calls; seven-day report reuse | Promotional/free with platform budget; paid upgrade only proposed. Own parent operation, not OP04 credit sample. $0.045 base and $0.01 fallback are synthetic, not usage measurements; US/en hardcoded despite report country. Cache read has no fresh model cost |
| OP18 Reporting/export | reporting generate/download/history/schedules; `server/src/services/reporting/report-generator.service.ts`, `executive-dashboard.service.ts` | Existing analytics → printable HTML/JSON and DB report record; one email outbox item/recipient when requested. `pdf` format label exists but no server PDF renderer in this service. Brief exports local HTML/JSON/etc. No AI report synthesis | Bundle or one report unit, no charge per nested dashboard query. Report schedule CRUD implemented; no report due-dispatch caller found in Node workers or Cloudflare job switch; do not assume weekly paid execution |
| OP19 Alerts and notifications | reporting alerts evaluation/preferences; `server/src/services/reporting/alert-engine.service.ts`, `server/src/services/monitoring/notifications.ts`, `server/src/services/email/outbox.service.ts`, `brevo.adapter.ts` | SQL threshold evaluation, outbox/crypto + Brevo delivery. Count actual send attempts separately from notification record. Monitoring tick drains notices; other autonomous alert scheduling not established | Bundle transactional alerts; allocate platform versus tenant email. Missing recipient/provider-delivery reconciliation and email marginal tariff |
| OP20 Google Search Console / GA4 sync | integrations connection/sync routes; `server/src/services/integrations/integrations.service.ts`, `google-sync.ts`, `gsc-analyzer.ts`, `traffic-analytics.service.ts` | Optional token refresh; GSC pages of 25,000 rows, guard at 100,000; GA4 pages of 10,000 with 100,000-row limit; refresh+single replay on 401. SQL row batches and local attribution/question detection. Test/local synthetic fixtures are not production traffic | Bundle sync with freshness/rate limits; no per-row LLM fee. Missing API quota consumed, bytes/DB cost. No autonomous sync scheduler proven |
| OP21 API credentials/public API/webhooks | integration key/webhook routes, public routes; `server/src/services/integrations/api-key.service.ts`, `integrations.service.ts`, `webhook-delivery.ts` | Key CRUD/hash/auth, SQL audit, HTTPS webhook tests/delivery with pinned destination. Public API reads actions/traffic. Does not automatically run model/crawl | Bundle/rate-limit; platform security overhead and webhook transport are not customer AI usage |
| OP22 Preflight / status / canary | monitoring engine status/canary routes; `server/src/services/monitoring/credential-preflight.ts`, `gemini-auth.ts`, `multi-engine.provider.ts` | Metadata GETs OpenAI model, Gemini models, OpenRouter key/models; success cache 5min + shorter failure cache/coalescing. Canary real generation on same adapter with output cap 64; can incur search. Serper status not proof of account quota | Metadata bundled/internal; canary operational cost attributed separately, never silently debit monitoring sample. Capture provider purpose=canary and tools even when no useful answer |
| OP23 Billing / prepaid credits / admin adjustment | billing/operator routes; `server/src/services/billing/billing.service.ts`, `stripe.adapter.ts`, `billing-event.ts`, `credit-ledger.service.ts`, `server/src/services/admin/operator.service.ts` | Stripe checkout/portal, signature validation, SQL fulfillment, balances/history/operator adjustments. Checkout does not itself grant credits. Unique webhook/object/invoice fulfillment controls | Financial flow, not consumption meter. Keep existing balances/ledger authoritative until explicit migration. Currency, fees, refunds and credit entitlement distinct |
| OP24 Auth / registration / reset / OAuth / security | auth routes/controllers; `server/src/services/auth.service.ts`, `registration.service.ts`, `password-reset.service.ts`, `oauth.service.ts`, `password-safety.service.ts`, `rate-limit.service.ts` | Password hashing/session/CSRF SQL, Redis or Durable Object state; PwnedPasswords HTTP, OAuth token+userinfo, verification/reset emails. No AI/crawl | Free/bundled platform overhead. Missing CPU, delivery and abuse cost; failed auth still consumes resources |
| OP25 Publishing connections / schedule / delivery | studio publishing routes; `server/src/services/publishing/approval.service.ts`, `publishing.processor.ts`, `buffer.service.ts`, `wordpress.service.ts`, `server/src/jobs/publishing-dispatch.ts`, `server/src/workers/publishing.worker.ts` | Connection checks/channel discovery; reviewed revision → one delivery/target, provider post/status/media requests. Publishing processor re-verifies facts before send; include OP12 when invoked. Safe reconciliation of ambiguous mutation rather than blindly duplicate publish | Separate delivery unit or bundled allowance; initial content generation not recharged. External post IDs/delivery attempts exist; model review and Buffer/CMS fees missing from cost ledger |
| OP26 Publishing media/evidence storage | studio media prepare/complete; `server/src/services/publishing/media.service.ts`, monitoring `evidence.ts`, `infrastructure.service.ts` | Presigned upload, HEAD/validation/copy/public objects and bytes served; no image/video generation. Monitoring immutable conditional PUT/SHA256, <=5MiB/evidence object; evidence GET on access | Included child, optional retained-GB allowance. Presigning is not upload bytes. Track operation class, version/key, bytes/days, egress and owner |
| OP27 Social analytics/performance memory | performance-memory ingest/poll/read; `server/src/services/publishing/social-analytics.service.ts`, `buffer.service.ts` | Buffer analytics request for explicit poll, SQL upserts/percentile/cluster pattern inference. Client ingest and historical/top-performer reads local. Winning patterns reused in OP11 input | Bundle analytics; no assumed LLM to infer hook style/pattern. Missing Buffer usage/resource attribution; no autonomous polling scheduler found |
| OP28 Dashboard loading/refresh/navigation | project/visibility/citation/competitor/reporting reads; `server/src/services/dashboard-cache.ts`, `project-insights.ts`, analytics/reporting services | Stored result reads and aggregates; backend cache identity user/tenant/project/dimensions/revision. 15s fresh, 60s stale window, 10s lock, 2s wait/coalescing; optional deployment wiring. Refresh can rerun SQL, not paid AI | Bundled/free; no new monitoring credits on dashboard cache miss. Count frontend requests plus API requests in infrastructure; avoid attributing refresh as fresh observation |
| OP29 Platform scheduler/queues/recovery/health | `server/src/workers/`, `server/src/jobs/`, `server/cloudflare/worker.ts`, `jobs.ts`, `runtime.ts`, `state.ts`, `server/src/observability/` | Cron/ticks scan due schedules/outboxes, claims, leases, quota pause, pending parse recovery, queue retries, heartbeat and readiness probes. Readiness can query DB, state, S3 HEAD; live health is lighter | Internal overhead; no customer unit for ticks/heartbeats/transport redelivery. Resource spend remains nonzero without customer activity |
| OP30 Website/operator content and configuration | `server/src/app.ts` `/v1/website-content`; `server/src/routes/operator.routes.ts`, `server/src/services/admin/operator.service.ts` | Public published content SQL limit 100, Cache-Control 60s; operator content CRUD, audit/history/config/tenant administration. No new AI just to edit or list website content | Marketing/platform overhead, no tenant consumption unless explicitly attributable. No paid website-content audit engine inferred from migration filename |

## Existing accounting, not a replacement design

Refinement note (2026-11-21): [10 A02](10_METER_ARCHITECTURE_INPUTS.md#a02-current-authorities-and-reconciliation-findings) identifies the authoritative balance/function for each category and the current refund/fulfillment gaps. Preserve the inventory below as current source behavior, not an approved future charging policy. The embedding dependency's official shutdown and model deadlines are now verified in [02](02_PROVIDER_PRICING.md#lifecycle-and-tariff-revalidation); its API use in source does not prove a viable deployed call.

`server/drizzle/0007_hesitant_blur.sql` establishes monitoring nonnegative balances, batch fan-out reservation and completion. Later migrations including `0025_live_monitoring_pipeline.sql`, `0034_stop_quota_retries.sql`, `0036_monitoring_request_queue.sql`, `0037_monitoring_failure_recovery.sql` refine durable execution. Latest settlement releases reservation on terminal failure/uncertainty and consumes it on success/refusal; retry requeue retains reservation. Lease fencing avoids duplicate completion. Monitoring events carry credit commitments/releases; they are not identical to `credit_ledger_entries`.

`server/src/services/billing/credit-ledger.service.ts` exposes separate monitoring/crawl deduction and grants, but search found no runtime caller of `deductMonitoringRun` or `deductCrawlPage` outside their declarations. Do not wire direct monitoring deduction on top of SQL settlement. Technical audit execution records pages without calling crawl deduction. Establish one canonical reconciliation between SQL balances, events and ledger before Meter.

`server/drizzle/0039_billing_webhook_fulfillment.sql` handles signed normalized events atomically and idempotently: subscription checkout links subscription; `invoice.paid` grants recurring allocations including first invoice; validated top-up fulfillment grants monitoring credits. Entitlement grants are additive; do not assume monthly balance reset/expiry or rollover behavior beyond the code. Default overview subscription creation is not evidence of a successful Stripe payment or balance allocation. Plan constants: Starter $99/2,000 monitoring/500 crawl/100 prompts; Growth $299/8,000/2,000/500; Enterprise $899/30,000/10,000/5,000. Top-up $50/1,000 monitoring credits. Stripe Price IDs can differ from display prices; audit merchant configuration separately.

## Schedule and runtime distinctions

Monitoring product frequency is stored schedule configuration and minimum interval, not the worker tick frequency. Node monitoring dispatch tick every 5s; email scan every 5s; technical due scan every 60s; worker heartbeat every 10s. Cloudflare cron every minute sends control jobs; queue messages then do due-work checks. Technical scheduled trigger uses full-site/500 pages in Cloudflare. Technical schedule frequency derives from persisted daily/weekly/monthly controls. Publishing uses per-target due times. Report weekly/monthly schedule records alone do not prove a background consumer.

`server/cloudflare/jobs.ts` performs synchronous answer recovery through monitoring processor; Node additionally has an answer worker and analytics snapshot callback. Do not run both alternative infrastructure stacks in a cost sum or assume their callbacks are identical. Execution enable flags gate providers/workers; compiled source is not deployment evidence.

More precisely, the Node answer worker is an exported **factory** with concurrency 5; no startup caller of `createAnswerWorker` was found. Current monitoring awaits answer parsing directly. Do not budget an independently deployed parser process simply from that file. The Node monitoring worker wires analytics snapshot callbacks that are not equivalently wired in the inspected Cloudflare processor construction.

Project launch is a composite customer action: `project-management.service.ts` loops engines × saved market tuples, requests runs or schedules, enforces <=500 prompt×engine×market×sample combinations per launch, and optionally triggers a single-page/key-pages audit. Idempotent `project_launch_requests` preserve IDs; partial audit initiation error can coexist with created monitoring work. Launch expense is the sum of its actual OP03/04 child executions plus exclusive orchestration. Do not impose an additional duplicate sample/page fee on the launch parent. Onboarding cost estimate reports dailyRuns/monthlyCredits against a Starter constant; it is not USD or a universal deployed-plan estimate.

Grader execution is not a durable monitoring queue job: `grader.service.ts` awaits the pipeline in local-test mode, otherwise starts it with `void this.executeGraderPipeline(...).catch(...)` in the API process. Worker lifecycle interruption can leave partial paid work without a finalized cost/report; inspect/reconcile before any replay. Site-wide audit collection performs robots and llms GETs plus sitemap HEAD only when no sitemap declaration exists; it does not necessarily fetch every declared sitemap. Page discovery itself follows links.

## Measurement and charging rules applying to every profile

No feature has a measured complete low/typical/high cost distribution in this audit. Formula mapping is in [unit analysis](03_UNIT_COST_ANALYSIS.md): local profiles use `I`, network profiles use `H+I`, AI profiles use `sum(A-request costs)+I`. Cache-hit/miss and retries depend on actual path, not feature naming. Frequency is on demand unless the runtime table establishes a scheduler. Standard required additions are operation/parent/attempt ID, tenant/project, observed quantities, resource spans, provider IDs, result disposition and completeness status. Customer-visible accepted work should be debited at the parent boundary; provider attempts and infrastructure remain internal even on user-visible failures.

Current content optimization is deterministic scoring/recommendations or a new Studio generation, not a separate OpenAI rewrite engine. Prompt generation/clustering/FAQ/schema generation are local where described. Future Meter, agency/free plans, OpenAI analysis routing, paid PDF rendering and social research APIs are proposals or unproven paths, not implemented spend.

## Endpoint coverage register
Static enumeration of every `router.get/post/put/patch/delete` declaration in `server/src/routes/`, plus app-level routes. IDs are documentation identities. Every row inherits its operation profile above, including cost dimensions, missing instrumentation and charge policy. Path parameters and conditionally enabled handlers are source contracts, not proven deployed availability. Source line points to the route declaration; handler column preserves calls in its body (including validation/helper calls where relevant).
| Endpoint ID | Method and mounted path | Profile | Source | Handler references |
| --- | --- | --- | --- | --- |
| EP001 | `POST /v1/tenants/:tenantId/projects/:projectId/actions/harvest` | OP16 | `server/src/routes/action-center.routes.ts:68` | `service.harvestActions` |
| EP002 | `GET /v1/tenants/:tenantId/projects/:projectId/actions/export/csv` | OP16 | `server/src/routes/action-center.routes.ts:88` | `service.exportCsv` |
| EP003 | `PATCH /v1/tenants/:tenantId/projects/:projectId/actions/bulk` | OP16 | `server/src/routes/action-center.routes.ts:106` | `service.bulkUpdateActions` |
| EP004 | `GET /v1/tenants/:tenantId/projects/:projectId/actions` | OP16 | `server/src/routes/action-center.routes.ts:121` | `service.listActions` |
| EP005 | `POST /v1/tenants/:tenantId/projects/:projectId/actions` | OP16 | `server/src/routes/action-center.routes.ts:146` | `service.createAction` |
| EP006 | `GET /v1/tenants/:tenantId/projects/:projectId/actions/:actionId` | OP16 | `server/src/routes/action-center.routes.ts:161` | `service.getAction` |
| EP007 | `PATCH /v1/tenants/:tenantId/projects/:projectId/actions/:actionId` | OP16 | `server/src/routes/action-center.routes.ts:176` | `service.updateAction` |
| EP008 | `POST /v1/tenants/:tenantId/projects/:projectId/actions/:actionId/verify` | OP16 | `server/src/routes/action-center.routes.ts:192` | `service.verifyAction` |
| EP009 | `GET /v1/tenants/:tenantId/projects/:projectId/actions/:actionId/comments` | OP16 | `server/src/routes/action-center.routes.ts:207` | `service.listComments` |
| EP010 | `POST /v1/tenants/:tenantId/projects/:projectId/actions/:actionId/comments` | OP16 | `server/src/routes/action-center.routes.ts:222` | `service.addComment` |
| EP011 | `GET /v1/tenants/:tenantId/projects/:projectId/answers` | OP05 | `server/src/routes/answer.routes.ts:63` | `service.listAnswers` |
| EP012 | `GET /v1/tenants/:tenantId/projects/:projectId/answers/compare` | OP05 | `server/src/routes/answer.routes.ts:85` | `service.compareAnswers` |
| EP013 | `GET /v1/tenants/:tenantId/projects/:projectId/answers/data-sufficiency` | OP05 | `server/src/routes/answer.routes.ts:98` | `service.getDataSufficiency` |
| EP014 | `GET /v1/tenants/:tenantId/projects/:projectId/answers/:id` | OP05 | `server/src/routes/answer.routes.ts:112` | `service.getAnswerById` |
| EP015 | `POST /v1/tenants/:tenantId/projects/:projectId/answers/:id/flag` | OP05 | `server/src/routes/answer.routes.ts:125` | `service.flagAnswer` |
| EP016 | `PATCH /v1/tenants/:tenantId/projects/:projectId/answers/:id/mentions/:mentionId` | OP05 | `server/src/routes/answer.routes.ts:140` | `service.reviewMention` |
| EP017 | `GET /v1/auth/csrf` | OP24 | `server/src/routes/auth.routes.ts:36` | Controller/helper delegation; see route body |
| EP018 | `POST /v1/auth/register` | OP24 | `server/src/routes/auth.routes.ts:41` | Controller/helper delegation; see route body |
| EP019 | `POST /v1/auth/verify-email` | OP24 | `server/src/routes/auth.routes.ts:42` | Controller/helper delegation; see route body |
| EP020 | `POST /v1/auth/resend-verification` | OP24 | `server/src/routes/auth.routes.ts:43` | Controller/helper delegation; see route body |
| EP021 | `POST /v1/auth/forgot-password` | OP24 | `server/src/routes/auth.routes.ts:51` | Controller/helper delegation; see route body |
| EP022 | `POST /v1/auth/reset-password` | OP24 | `server/src/routes/auth.routes.ts:52` | Controller/helper delegation; see route body |
| EP023 | `GET /v1/auth/google/url` | OP24 | `server/src/routes/auth.routes.ts:55` | Controller/helper delegation; see route body |
| EP024 | `POST /v1/auth/google/callback` | OP24 | `server/src/routes/auth.routes.ts:56` | Controller/helper delegation; see route body |
| EP025 | `GET /v1/auth/google/callback` | OP24 | `server/src/routes/auth.routes.ts:57` | Controller/helper delegation; see route body |
| EP026 | `POST /v1/auth/login` | OP24 | `server/src/routes/auth.routes.ts:59` | Controller/helper delegation; see route body |
| EP027 | `POST /v1/auth/refresh` | OP24 | `server/src/routes/auth.routes.ts:60` | Controller/helper delegation; see route body |
| EP028 | `POST /v1/auth/logout` | OP24 | `server/src/routes/auth.routes.ts:61` | Controller/helper delegation; see route body |
| EP029 | `GET /v1/auth/me` | OP24 | `server/src/routes/auth.routes.ts:62` | Controller/helper delegation; see route body |
| EP030 | `GET /v1/tenants/:tenantId/projects/:projectId/axo/policy` | OP15 | `server/src/routes/axo.routes.ts:61` | `service.getPolicy` |
| EP031 | `POST /v1/tenants/:tenantId/projects/:projectId/axo/policy` | OP15 | `server/src/routes/axo.routes.ts:73` | `service.savePolicy` |
| EP032 | `POST /v1/tenants/:tenantId/projects/:projectId/axo/llms/validate` | OP15 | `server/src/routes/axo.routes.ts:86` | `service.validateLiveLlms` |
| EP033 | `POST /v1/tenants/:tenantId/projects/:projectId/axo/robots/generate` | OP15 | `server/src/routes/axo.routes.ts:99` | `service.generateRobotsPolicy` |
| EP034 | `POST /v1/tenants/:tenantId/projects/:projectId/axo/scan` | OP15 | `server/src/routes/axo.routes.ts:111` | `service.scanReadiness` |
| EP035 | `GET /v1/tenants/:tenantId/projects/:projectId/axo/robots/live` | OP15 | `server/src/routes/axo.routes.ts:122` | `service.fetchLiveRobots` |
| EP036 | `POST /v1/tenants/:tenantId/projects/:projectId/axo/drafts/generate` | OP15 | `server/src/routes/axo.routes.ts:134` | `service.generateDrafts` |
| EP037 | `POST /v1/billing/webhook` | OP23 | `server/src/routes/billing.routes.ts:28` | Controller/helper delegation; see route body |
| EP038 | `GET /v1/billing/tenants/:tenantId/overview` | OP23 | `server/src/routes/billing.routes.ts:81` | `billing.getBillingOverview` |
| EP039 | `POST /v1/billing/tenants/:tenantId/checkout` | OP23 | `server/src/routes/billing.routes.ts:93` | `billing.createCheckoutSession` |
| EP040 | `POST /v1/billing/tenants/:tenantId/portal` | OP23 | `server/src/routes/billing.routes.ts:114` | `billing.createPortalSession` |
| EP041 | `GET /v1/billing/tenants/:tenantId/ledger` | OP23 | `server/src/routes/billing.routes.ts:128` | `ledger.getLedgerHistory` |
| EP042 | `GET /v1/tenants/:tenantId/projects/:projectId/citations` | OP07 | `server/src/routes/citation.routes.ts:64` | `service.exportCsv`, `service.getCitationOverview` |
| EP043 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/domains` | OP07 | `server/src/routes/citation.routes.ts:92` | `service.exportCsv`, `service.listDomainCitations` |
| EP044 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/pages` | OP07 | `server/src/routes/citation.routes.ts:120` | `service.exportCsv`, `service.listPageCitations` |
| EP045 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/gaps` | OP07 | `server/src/routes/citation.routes.ts:148` | `service.exportCsv`, `service.getCitationGaps` |
| EP046 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/broken` | OP07 | `server/src/routes/citation.routes.ts:176` | `service.listBrokenCitations` |
| EP047 | `POST /v1/tenants/:tenantId/projects/:projectId/citations/broken/detect` | OP07 | `server/src/routes/citation.routes.ts:188` | `service.detectBrokenBrandCitations` |
| EP048 | `PATCH /v1/tenants/:tenantId/projects/:projectId/citations/broken/:id` | OP07 | `server/src/routes/citation.routes.ts:199` | `service.updateBrokenCitationStatus` |
| EP049 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/sources` | OP07 | `server/src/routes/citation.routes.ts:214` | `service.listSourceDomains` |
| EP050 | `POST /v1/tenants/:tenantId/projects/:projectId/citations/sources` | OP07 | `server/src/routes/citation.routes.ts:225` | `service.upsertSourceDomain` |
| EP051 | `DELETE /v1/tenants/:tenantId/projects/:projectId/citations/sources/:id` | OP07 | `server/src/routes/citation.routes.ts:238` | `service.deleteSourceDomain` |
| EP052 | `GET /v1/tenants/:tenantId/projects/:projectId/citations/export` | OP07 | `server/src/routes/citation.routes.ts:251` | `service.exportCsv` |
| EP053 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors` | OP08 | `server/src/routes/competitor.routes.ts:64` | `service.listCompetitors` |
| EP054 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/topics` | OP08 | `server/src/routes/competitor.routes.ts:77` | `service.listTopics` |
| EP055 | `POST /v1/tenants/:tenantId/projects/:projectId/competitors` | OP08 | `server/src/routes/competitor.routes.ts:86` | `service.createCompetitor` |
| EP056 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/leaderboard` | OP08 | `server/src/routes/competitor.routes.ts:100` | `service.getLeaderboard` |
| EP057 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/gaps` | OP08 | `server/src/routes/competitor.routes.ts:114` | `service.getCompetitiveGaps` |
| EP058 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/candidates` | OP08 | `server/src/routes/competitor.routes.ts:128` | `service.listCandidates` |
| EP059 | `POST /v1/tenants/:tenantId/projects/:projectId/competitors/candidates/discover` | OP08 | `server/src/routes/competitor.routes.ts:142` | `service.runCompetitorAutoDiscovery` |
| EP060 | `POST /v1/tenants/:tenantId/projects/:projectId/competitors/candidates/:id/accept` | OP08 | `server/src/routes/competitor.routes.ts:162` | `service.acceptCandidate` |
| EP061 | `POST /v1/tenants/:tenantId/projects/:projectId/competitors/candidates/:id/reject` | OP08 | `server/src/routes/competitor.routes.ts:174` | `service.rejectCandidate` |
| EP062 | `POST /v1/tenants/:tenantId/projects/:projectId/competitors/candidates/:id/snooze` | OP08 | `server/src/routes/competitor.routes.ts:186` | `service.snoozeCandidate` |
| EP063 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/export` | OP08 | `server/src/routes/competitor.routes.ts:199` | `service.exportCsv` |
| EP064 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/:competitorId` | OP08 | `server/src/routes/competitor.routes.ts:221` | `service.getCompetitor` |
| EP065 | `PATCH /v1/tenants/:tenantId/projects/:projectId/competitors/:competitorId` | OP08 | `server/src/routes/competitor.routes.ts:233` | `service.updateCompetitor` |
| EP066 | `DELETE /v1/tenants/:tenantId/projects/:projectId/competitors/:competitorId` | OP08 | `server/src/routes/competitor.routes.ts:247` | `service.deleteCompetitor` |
| EP067 | `GET /v1/tenants/:tenantId/projects/:projectId/competitors/:competitorId/head-to-head` | OP08 | `server/src/routes/competitor.routes.ts:259` | `service.getHeadToHead` |
| EP068 | `GET /v1/tenants/:tenantId/projects/:projectId/content/inventory` | OP09/10 | `server/src/routes/content.routes.ts:64` | `service.getContentInventory` |
| EP069 | `POST /v1/tenants/:tenantId/projects/:projectId/content/inventory/sync` | OP09/10 | `server/src/routes/content.routes.ts:77` | `service.syncInventoryFromCrawl` |
| EP070 | `GET /v1/tenants/:tenantId/projects/:projectId/content/gaps` | OP09/10 | `server/src/routes/content.routes.ts:91` | `service.getContentGaps` |
| EP071 | `POST /v1/tenants/:tenantId/projects/:projectId/content/gaps/identify` | OP09/10 | `server/src/routes/content.routes.ts:104` | `service.identifyContentGaps` |
| EP072 | `POST /v1/tenants/:tenantId/projects/:projectId/content/compare` | OP09/10 | `server/src/routes/content.routes.ts:116` | `service.comparePageAgainstCompetitor` |
| EP073 | `POST /v1/tenants/:tenantId/projects/:projectId/content/briefs` | OP09/10 | `server/src/routes/content.routes.ts:134` | `service.createBrief` |
| EP074 | `GET /v1/tenants/:tenantId/projects/:projectId/content/briefs` | OP09/10 | `server/src/routes/content.routes.ts:147` | `service.listBriefs` |
| EP075 | `GET /v1/tenants/:tenantId/projects/:projectId/content/briefs/:briefId` | OP09/10 | `server/src/routes/content.routes.ts:159` | `service.getBrief` |
| EP076 | `PATCH /v1/tenants/:tenantId/projects/:projectId/content/briefs/:briefId` | OP09/10 | `server/src/routes/content.routes.ts:172` | `service.updateBrief` |
| EP077 | `GET /v1/tenants/:tenantId/projects/:projectId/content/briefs/:briefId/export` | OP09/10 | `server/src/routes/content.routes.ts:186` | `service.exportBrief` |
| EP078 | `POST /v1/grader/submit` | OP17 | `server/src/routes/grader.routes.ts:18` | `service.submitGrader` |
| EP079 | `GET /v1/grader/reports/:shareToken` | OP17 | `server/src/routes/grader.routes.ts:51` | `service.getReportByShareToken` |
| EP080 | `POST /v1/grader/reports/:shareToken/email` | OP17 | `server/src/routes/grader.routes.ts:61` | `service.saveEmailCapture` |
| EP081 | `POST /v1/grader/reports/:shareToken/convert` | OP17 | `server/src/routes/grader.routes.ts:76` | `service.convertToProject` |
| EP082 | `GET /v1/grader/reports/:shareToken/pdf` | OP17 | `server/src/routes/grader.routes.ts:98` | `service.getPdfData` |
| EP083 | `GET /v1/health/live` | OP29 | `server/src/routes/health.routes.ts:8` | Controller/helper delegation; see route body |
| EP084 | `GET /v1/health/ready` | OP29 | `server/src/routes/health.routes.ts:9` | Controller/helper delegation; see route body |
| EP085 | `GET /v1/tenants/:tenantId/projects/:projectId/integrations/connections` | OP20/21 | `server/src/routes/integrations.routes.ts:71` | `service.listConnections` |
| EP086 | `POST /v1/tenants/:tenantId/projects/:projectId/integrations/connections` | OP20/21 | `server/src/routes/integrations.routes.ts:85` | `service.connectProvider` |
| EP087 | `DELETE /v1/tenants/:tenantId/projects/:projectId/integrations/connections/:connectionId` | OP20/21 | `server/src/routes/integrations.routes.ts:100` | `service.disconnectProvider` |
| EP088 | `POST /v1/tenants/:tenantId/projects/:projectId/integrations/connections/:connectionId/sync` | OP20/21 | `server/src/routes/integrations.routes.ts:121` | `service.listConnections`, `service.syncGsc`, `service.syncGa4` |
| EP089 | `GET /v1/tenants/:tenantId/projects/:projectId/integrations/keys` | OP20/21 | `server/src/routes/integrations.routes.ts:150` | `service.listApiKeys` |
| EP090 | `POST /v1/tenants/:tenantId/projects/:projectId/integrations/keys` | OP20/21 | `server/src/routes/integrations.routes.ts:162` | `service.createApiKey` |
| EP091 | `DELETE /v1/tenants/:tenantId/projects/:projectId/integrations/keys/:keyId` | OP20/21 | `server/src/routes/integrations.routes.ts:185` | `service.revokeApiKey` |
| EP092 | `GET /v1/tenants/:tenantId/projects/:projectId/integrations/webhooks` | OP20/21 | `server/src/routes/integrations.routes.ts:198` | `service.listWebhooks` |
| EP093 | `POST /v1/tenants/:tenantId/projects/:projectId/integrations/webhooks` | OP20/21 | `server/src/routes/integrations.routes.ts:212` | `service.createWebhook` |
| EP094 | `DELETE /v1/tenants/:tenantId/projects/:projectId/integrations/webhooks/:webhookId` | OP20/21 | `server/src/routes/integrations.routes.ts:233` | `service.deleteWebhook` |
| EP095 | `POST /v1/tenants/:tenantId/projects/:projectId/integrations/webhooks/:webhookId/test` | OP20/21 | `server/src/routes/integrations.routes.ts:248` | `service.testDispatchWebhook` |
| EP096 | `GET /v1/tenants/:tenantId/projects/:projectId/integrations/traffic/overview` | OP20/21 | `server/src/routes/integrations.routes.ts:263` | Controller/helper delegation; see route body |
| EP097 | `GET /v1/tenants/:tenantId/projects/:projectId/integrations/traffic/gsc` | OP20/21 | `server/src/routes/integrations.routes.ts:278` | Controller/helper delegation; see route body |
| EP098 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/engines` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:46` | `service.engines` |
| EP099 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:59` | `service.list` |
| EP100 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/summary` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:71` | `service.promptSummary` |
| EP101 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/suggestions` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:83` | `service.promptSuggestions` |
| EP102 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/import` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:95` | `service.importPrompts` |
| EP103 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/bulk` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:114` | `service.bulkPrompts` |
| EP104 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/:id/versions` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:126` | `service.promptVersions` |
| EP105 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/:id/answers` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:142` | `service.promptAnswers` |
| EP106 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:158` | `service.createPrompt` |
| EP107 | `PATCH /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/:id` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:177` | `service.updatePrompt` |
| EP108 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/prompts/:id/schedules/status` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:194` | `service.promptScheduleStatus` |
| EP109 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/runs/stop-quota-retries` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:211` | `service.stopQuotaRetries` |
| EP110 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/schedules` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:223` | `service.createSchedule` |
| EP111 | `PATCH /v1/tenants/:tenantId/projects/:projectId/monitoring/schedules/:id` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:242` | `service.scheduleStatus` |
| EP112 | `DELETE /v1/tenants/:tenantId/projects/:projectId/monitoring/schedules/:id` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:259` | `service.scheduleStatus` |
| EP113 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/schedules/status` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:276` | `service.allScheduleStatus` |
| EP114 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/runs` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:292` | `service.run` |
| EP115 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/runs/:id` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:311` | `service.detail` |
| EP116 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/runs/:id/evidence` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:327` | `service.evidence` |
| EP117 | `GET /v1/tenants/:tenantId/projects/:projectId/monitoring/health` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:343` | `service.health` |
| EP118 | `POST /v1/tenants/:tenantId/projects/:projectId/monitoring/canary` | OP04/22/28 | `server/src/routes/monitoring.routes.ts:355` | `service.canary` |
| EP119 | `GET /v1/onboarding/draft` | OP01/02 | `server/src/routes/onboarding.routes.ts:24` | Controller/helper delegation; see route body |
| EP120 | `PUT /v1/onboarding/draft` | OP01/02 | `server/src/routes/onboarding.routes.ts:25` | Controller/helper delegation; see route body |
| EP121 | `DELETE /v1/onboarding/draft` | OP01/02 | `server/src/routes/onboarding.routes.ts:26` | Controller/helper delegation; see route body |
| EP122 | `POST /v1/onboarding/analyze-domain` | OP01/02 | `server/src/routes/onboarding.routes.ts:28` | Controller/helper delegation; see route body |
| EP123 | `POST /v1/onboarding/generate-seeds` | OP01/02 | `server/src/routes/onboarding.routes.ts:29` | Controller/helper delegation; see route body |
| EP124 | `POST /v1/onboarding/estimate-costs` | OP01/02 | `server/src/routes/onboarding.routes.ts:30` | Controller/helper delegation; see route body |
| EP125 | `POST /v1/onboarding/activate` | OP01/02 | `server/src/routes/onboarding.routes.ts:31` | Controller/helper delegation; see route body |
| EP126 | `GET /v1/operator/workers` | OP23/30 | `server/src/routes/operator.routes.ts:56` | Controller/helper delegation; see route body |
| EP127 | `GET /v1/operator/marketing-project` | OP23/30 | `server/src/routes/operator.routes.ts:64` | Controller/helper delegation; see route body |
| EP128 | `GET /v1/operator/website-content` | OP23/30 | `server/src/routes/operator.routes.ts:74` | Controller/helper delegation; see route body |
| EP129 | `POST /v1/operator/website-content` | OP23/30 | `server/src/routes/operator.routes.ts:80` | Controller/helper delegation; see route body |
| EP130 | `PUT /v1/operator/website-content/:id` | OP23/30 | `server/src/routes/operator.routes.ts:90` | Controller/helper delegation; see route body |
| EP131 | `DELETE /v1/operator/website-content/:id` | OP23/30 | `server/src/routes/operator.routes.ts:102` | Controller/helper delegation; see route body |
| EP132 | `GET /v1/operator/tenants` | OP23/30 | `server/src/routes/operator.routes.ts:114` | Controller/helper delegation; see route body |
| EP133 | `GET /v1/operator/tenants/:tenantId` | OP23/30 | `server/src/routes/operator.routes.ts:124` | Controller/helper delegation; see route body |
| EP134 | `POST /v1/operator/tenants/:tenantId/status` | OP23/30 | `server/src/routes/operator.routes.ts:134` | Controller/helper delegation; see route body |
| EP135 | `POST /v1/operator/tenants/:tenantId/credits` | OP23/30 | `server/src/routes/operator.routes.ts:155` | Controller/helper delegation; see route body |
| EP136 | `GET /v1/operator/queues` | OP23/30 | `server/src/routes/operator.routes.ts:177` | Controller/helper delegation; see route body |
| EP137 | `GET /v1/operator/audit-logs` | OP23/30 | `server/src/routes/operator.routes.ts:186` | Controller/helper delegation; see route body |
| EP138 | `GET /v1/project-management/summaries` | OP01/22 | `server/src/routes/project-management.routes.ts:31` | `service.summaries` |
| EP139 | `GET /v1/project-management/connections` | OP01/22 | `server/src/routes/project-management.routes.ts:43` | `service.connections` |
| EP140 | `POST /v1/project-management` | OP01/22 | `server/src/routes/project-management.routes.ts:46` | `service.create` |
| EP141 | `GET /v1/project-management/:id/setup-progress` | OP01/22 | `server/src/routes/project-management.routes.ts:60` | `service.detail` |
| EP142 | `GET /v1/project-management/:id` | OP01/22 | `server/src/routes/project-management.routes.ts:75` | `service.detail` |
| EP143 | `PATCH /v1/project-management/:id` | OP01/22 | `server/src/routes/project-management.routes.ts:87` | `service.update` |
| EP144 | `PATCH /v1/project-management/:id/status` | OP01/22 | `server/src/routes/project-management.routes.ts:99` | `service.status` |
| EP145 | `POST /v1/project-management/:id/launch` | OP01/22 | `server/src/routes/project-management.routes.ts:111` | `service.launch` |
| EP146 | `GET /v1/projects` | OP28 | `server/src/routes/project.routes.ts:15` | `service.list` |
| EP147 | `GET /v1/public/projects/:projectId/traffic` | OP21 | `server/src/routes/public-api.routes.ts:22` | `traffic.getOverview` |
| EP148 | `GET /v1/public/projects/:projectId/actions` | OP21 | `server/src/routes/public-api.routes.ts:39` | `actions.listActions` |
| EP149 | `POST /v1/projects/:projectId/qa/ingest` | OP13 | `server/src/routes/qa.routes.ts:40` | `service.ingest` |
| EP150 | `GET /v1/projects/:projectId/qa/opportunities` | OP13 | `server/src/routes/qa.routes.ts:51` | `service.opportunities` |
| EP151 | `GET /v1/tenants/:tenantId/projects/:projectId/reporting/dashboard` | OP18/19/28 | `server/src/routes/reporting.routes.ts:73` | Controller/helper delegation; see route body |
| EP152 | `GET /v1/tenants/:tenantId/projects/:projectId/reporting/schedules` | OP18/19/28 | `server/src/routes/reporting.routes.ts:88` | Controller/helper delegation; see route body |
| EP153 | `POST /v1/tenants/:tenantId/projects/:projectId/reporting/schedules` | OP18/19/28 | `server/src/routes/reporting.routes.ts:102` | Controller/helper delegation; see route body |
| EP154 | `DELETE /v1/tenants/:tenantId/projects/:projectId/reporting/schedules/:scheduleId` | OP18/19/28 | `server/src/routes/reporting.routes.ts:117` | Controller/helper delegation; see route body |
| EP155 | `GET /v1/tenants/:tenantId/projects/:projectId/reporting/reports` | OP18/19/28 | `server/src/routes/reporting.routes.ts:132` | Controller/helper delegation; see route body |
| EP156 | `POST /v1/tenants/:tenantId/projects/:projectId/reporting/reports/generate` | OP18/19/28 | `server/src/routes/reporting.routes.ts:146` | Controller/helper delegation; see route body |
| EP157 | `GET /v1/tenants/:tenantId/projects/:projectId/reporting/alerts/rules` | OP18/19/28 | `server/src/routes/reporting.routes.ts:161` | Controller/helper delegation; see route body |
| EP158 | `POST /v1/tenants/:tenantId/projects/:projectId/reporting/alerts/rules` | OP18/19/28 | `server/src/routes/reporting.routes.ts:175` | Controller/helper delegation; see route body |
| EP159 | `DELETE /v1/tenants/:tenantId/projects/:projectId/reporting/alerts/rules/:ruleId` | OP18/19/28 | `server/src/routes/reporting.routes.ts:190` | Controller/helper delegation; see route body |
| EP160 | `GET /v1/tenants/:tenantId/projects/:projectId/reporting/alerts/incidents` | OP18/19/28 | `server/src/routes/reporting.routes.ts:203` | Controller/helper delegation; see route body |
| EP161 | `PATCH /v1/tenants/:tenantId/projects/:projectId/reporting/alerts/incidents/:incidentId` | OP18/19/28 | `server/src/routes/reporting.routes.ts:218` | Controller/helper delegation; see route body |
| EP162 | `POST /v1/projects/:projectId/performance-memory/ingest` | OP27 | `server/src/routes/social-analytics.routes.ts:51` | `service.ingest` |
| EP163 | `POST /v1/projects/:projectId/performance-memory/sync-buffer/:deliveryId` | OP27 | `server/src/routes/social-analytics.routes.ts:62` | `service.pollBufferAnalytics` |
| EP164 | `GET /v1/projects/:projectId/performance-memory/top` | OP27 | `server/src/routes/social-analytics.routes.ts:78` | `service.getTopPerformingAssets` |
| EP165 | `GET /v1/projects/:projectId/performance-memory/patterns` | OP27 | `server/src/routes/social-analytics.routes.ts:96` | `service.getWinningPatternsForCluster` |
| EP166 | `GET /v1/projects/:projectId/performance-memory/summary` | OP27 | `server/src/routes/social-analytics.routes.ts:112` | `service.getClusterSummary` |
| EP167 | `GET /v1/projects/:projectId/studio` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:45` | `service.list` |
| EP168 | `POST /v1/projects/:projectId/studio/generate` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:57` | `service.generate` |
| EP169 | `POST /v1/projects/:projectId/studio/drafts` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:72` | `service.create` |
| EP170 | `PUT /v1/projects/:projectId/studio/drafts/:id` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:87` | `service.edit` |
| EP171 | `POST /v1/projects/:projectId/studio/drafts/:id/review` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:107` | `service[review/approve]` |
| EP172 | `POST /v1/projects/:projectId/studio/drafts/:id/approve` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:107` | `service[review/approve]` |
| EP173 | `POST /v1/projects/:projectId/studio/drafts/:id/schedule` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:125` | `service.schedule` |
| EP174 | `POST /v1/projects/:projectId/studio/connections/:provider` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:142` | `service.connect` |
| EP175 | `POST /v1/projects/:projectId/studio/media` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:155` | `service.prepareMedia` |
| EP176 | `POST /v1/projects/:projectId/studio/media/:id/complete` | OP11/12/25/26 | `server/src/routes/studio.routes.ts:169` | `service.completeMedia` |
| EP177 | `POST /v1/tenants/:tenantId/projects/:projectId/technical/audits` | OP03 | `server/src/routes/technical.routes.ts:64` | `service.forOwner` |
| EP178 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/latest` | OP03 | `server/src/routes/technical.routes.ts:80` | `service.forOwner` |
| EP179 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits` | OP03 | `server/src/routes/technical.routes.ts:101` | `service.forOwner` |
| EP180 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/schedule` | OP03 | `server/src/routes/technical.routes.ts:116` | `service.forOwner` |
| EP181 | `PUT /v1/tenants/:tenantId/projects/:projectId/technical/audits/schedule` | OP03 | `server/src/routes/technical.routes.ts:128` | `service.forOwner` |
| EP182 | `DELETE /v1/tenants/:tenantId/projects/:projectId/technical/audits/schedule` | OP03 | `server/src/routes/technical.routes.ts:141` | `service.forOwner` |
| EP183 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/:auditId` | OP03 | `server/src/routes/technical.routes.ts:152` | `service.forOwner` |
| EP184 | `PATCH /v1/tenants/:tenantId/projects/:projectId/technical/audits/:auditId/issues/:issueId` | OP03 | `server/src/routes/technical.routes.ts:167` | `service.forOwner` |
| EP185 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/:auditId/pages` | OP03 | `server/src/routes/technical.routes.ts:187` | `service.forOwner` |
| EP186 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/:auditId/issues` | OP03 | `server/src/routes/technical.routes.ts:204` | `service.forOwner` |
| EP187 | `GET /v1/tenants/:tenantId/projects/:projectId/technical/audits/:auditId/export` | OP03 | `server/src/routes/technical.routes.ts:221` | `service.forOwner` |
| EP188 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility` | OP06/28 | `server/src/routes/visibility.routes.ts:110` | `service.exportCsv`, `service.getVisibilityOverview` |
| EP189 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility/trend` | OP06/28 | `server/src/routes/visibility.routes.ts:143` | `service.getTrend` |
| EP190 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility/anomalies` | OP06/28 | `server/src/routes/visibility.routes.ts:163` | `service.getAnomalies` |
| EP191 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility/export` | OP06/28 | `server/src/routes/visibility.routes.ts:177` | `service.exportCsv` |
| EP192 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility/saved-views` | OP06/28 | `server/src/routes/visibility.routes.ts:193` | `service.listSavedViews` |
| EP193 | `POST /v1/tenants/:tenantId/projects/:projectId/visibility/saved-views` | OP06/28 | `server/src/routes/visibility.routes.ts:204` | `service.createSavedView` |
| EP194 | `DELETE /v1/tenants/:tenantId/projects/:projectId/visibility/saved-views/:viewId` | OP06/28 | `server/src/routes/visibility.routes.ts:217` | `service.deleteSavedView` |
| EP195 | `GET /v1/tenants/:tenantId/projects/:projectId/visibility/goals` | OP06/28 | `server/src/routes/visibility.routes.ts:230` | `service.listMetricGoals` |
| EP196 | `POST /v1/tenants/:tenantId/projects/:projectId/visibility/goals` | OP06/28 | `server/src/routes/visibility.routes.ts:241` | `service.createMetricGoal` |
| EP197 | `DELETE /v1/tenants/:tenantId/projects/:projectId/visibility/goals/:goalId` | OP06/28 | `server/src/routes/visibility.routes.ts:254` | `service.deleteMetricGoal` |
| EP198 | `GET /v1/website-content` | OP30 | `server/src/app.ts:166` | Direct app handler |
| EP199 | `GET /v1/openapi.json` | OP29 | `server/src/app.ts:276` | Direct app handler |

**Register total: 199 concrete method/path entries**, including the expanded Studio review/approve loop. Auth lifecycle flags and application wiring can disable entries at runtime.

## Frontend feature entry points

The browser transport is `client/lib/api.ts`. These feature source files show user actions and endpoint references; route/provider profiles remain authoritative for financial semantics.

| Client source | API/feature references (source scan) |
| --- | --- |
| `client/components/action-center.tsx` | technical, content, actions |
| `client/components/agent-experience.tsx` | monitoring, visibility, citations, axo, content, answers, actions |
| `client/components/answer-explorer.tsx` | monitoring, citations, content, answers, actions |
| `client/components/billing-dashboard.tsx` | monitoring, technical, content, reporting, billing, actions |
| `client/components/citation-intelligence.tsx` | citations, competitors |
| `client/components/competitor-intelligence.tsx` | onboarding, visibility, citations, competitors, content, reporting, auth, answers, actions |
| `client/components/content-intelligence.tsx` | monitoring, technical, content, studio, answers, actions |
| `client/components/google-button.tsx` | auth |
| `client/components/grader-email-modal.tsx` | visibility, auth |
| `client/components/monitoring-controls.tsx` | monitoring, actions |
| `client/components/operator-dashboard.tsx` | monitoring, onboarding, content, reporting, billing, operator, auth, actions |
| `client/components/operator-operations.tsx` | monitoring, technical, reporting, operator |
| `client/components/organization-detail.tsx` | monitoring, operator, actions |
| `client/components/overview-dashboard.tsx` | monitoring, visibility, citations, competitors, answers, actions |
| `client/components/owner-admin.tsx` | content, operator, auth, actions |
| `client/components/password-reset-form.tsx` | auth |
| `client/components/project-portal.tsx` | monitoring, onboarding, project-management, visibility, citations, competitors, technical, billing, auth, answers |
| `client/components/prompt-library.tsx` | monitoring, visibility, answers, actions |
| `client/components/reporting-dashboard.tsx` | monitoring, visibility, citations, content, reporting, auth |
| `client/components/signup-form.tsx` | onboarding, visibility, auth |
| `client/components/technical-audit.tsx` | citations, technical, actions |
| `client/components/traffic-analytics.tsx` | monitoring, competitors, technical, content, auth, integrations, actions |
| `client/components/visibility-dashboard.tsx` | monitoring, visibility, citations, competitors, answers |
| `client/components/website-content-admin.tsx` | content, operator, integrations, actions |
| `client/components/website-updates.tsx` | content, auth |
| `client/components/workspace.tsx` | monitoring, onboarding, project-management, visibility, citations, competitors, technical, axo, content, reporting, billing, operator, auth, answers, actions |

## Service and worker source coverage

The following files were included in the static source/call-site scan. This index captures implemented helpers beyond public endpoints; it is not a claim every helper is customer billable. Function declarations are source evidence of capabilities, while profiles above describe their economic role.

| Source | Declared async methods/functions |
| --- | --- |
| `server/src/services/action-center/action-center.service.ts` | harvestActions, listActions, getAction, createAction, updateAction, bulkUpdateActions, verifyAction, addComment, listComments, exportCsv |
| `server/src/services/action-center/action-harvester.ts` | harvest |
| `server/src/services/action-center/action-verifier.ts` | verifyAction |
| `server/src/services/action-center/fix-generator.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/admin/operator.service.ts` | listWebsiteContent, saveWebsiteContent, deleteWebsiteContent, searchTenants, getTenantDetail, updateTenantStatus, adjustCredits, getQueueHealth, getAuditLogs |
| `server/src/services/admin/worker-health.service.ts` | list |
| `server/src/services/analytics/citation.service.ts` | assertProjectAccess, getCitationOverview, listDomainCitations, listPageCitations, getCitationGaps, detectBrokenBrandCitations, listBrokenCitations, updateBrokenCitationStatus, listSourceDomains, upsertSourceDomain, deleteSourceDomain, exportCsv |
| `server/src/services/analytics/competitor-metrics.service.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/analytics/competitor.service.ts` | mapCompetitors, assertProjectAccess, listTrackedCompetitors, listTopics, listCompetitors, getCompetitor, createCompetitor, updateCompetitor, deleteCompetitor, getLeaderboard, getHeadToHead, getCompetitiveGaps, runCompetitorAutoDiscovery, listCandidates, acceptCandidate, rejectCandidate, snoozeCandidate, exportCsv, calculateHeadToHeadView, computeHeadToHeadSummary |
| `server/src/services/analytics/project-analytics-snapshots.ts` | read, source, publish |
| `server/src/services/analytics/statistics.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/analytics/visibility.service.ts` | assertProjectAccess, fetchRunsForWindow, getVisibilityOverview, calculateVisibilityOverview, getTrend, calculateTrend, publishDashboardSnapshots, getAnomalies, exportCsv, listSavedViews, createSavedView, deleteSavedView, listMetricGoals, createMetricGoal, deleteMetricGoal, aggregateDailyFacts |
| `server/src/services/answer/answer-pipeline.service.ts` | processAnswerForRun, processScopedAnswer |
| `server/src/services/answer/answer.service.ts` | assertProjectAccess, listAnswers, getAnswerById, getAnswerDetailsByIds, compareAnswers, flagAnswer, reviewMention, getDataSufficiency |
| `server/src/services/answer/citation-extractor.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/answer/claims-extractor.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/answer/entity-extractor.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/auth.service.ts` | createAuthService, issue, login, refresh, logout, authenticate |
| `server/src/services/axo/axo.service.ts` | getPolicy, savePolicy, validateLiveLlms, scanReadiness, fetchLiveRobots, generateRobotsPolicy, generateDrafts, getProject |
| `server/src/services/axo/draft-generator.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/axo/llms-validator.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/axo/readiness.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/axo/robots-policy-builder.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/axo/website-fetch.ts` | fetchWebsite, readTextFile |
| `server/src/services/billing/billing-event.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/billing/billing.service.ts` | authorizeOwner, forOwner, getBillingOverview, createCheckoutSession, createPortalSession, handleWebhook |
| `server/src/services/billing/credit-ledger.service.ts` | getBalances, deductMonitoringRun, deductCrawlPage, grantCredits, getLedgerHistory |
| `server/src/services/billing/stripe.adapter.ts` | createCheckoutSession, createPortalSession |
| `server/src/services/content/content-brief-generator.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/content/content-clustering.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/content/content-scorer.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/content/content-studio.schema.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/content/content-studio.service.ts` | generate |
| `server/src/services/content/content-studio.types.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/content/content.service.ts` | getContentInventory, syncInventoryFromCrawl, getContentGaps, identifyContentGaps, comparePageAgainstCompetitor, createBrief, listBriefs, getBrief, updateBrief, exportBrief, getProject |
| `server/src/services/content/fact-checker.service.ts` | check |
| `server/src/services/dashboard-cache.ts` | getOrLoad, invalidateProject, write |
| `server/src/services/domain-security.service.ts` | validateDomainSecurity |
| `server/src/services/email/brevo.adapter.ts` | send |
| `server/src/services/email/crypto.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/email/outbox.service.ts` | enqueue, processNext |
| `server/src/services/grader/grader.service.ts` | validateAbuseAndLimits, checkCache, submitGrader, executeGraderPipeline, runLightTechnicalCheck, queryEnginesAndCollectAnswers, getReportByShareToken, getReportById, saveEmailCapture, convertToProject, getPdfData, updateProgress |
| `server/src/services/infrastructure.service.ts` | readiness, close |
| `server/src/services/integrations/ai-referrer-classifier.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/integrations/api-key.service.ts` | authorize |
| `server/src/services/integrations/google-sync.ts` | sync |
| `server/src/services/integrations/gsc-analyzer.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/integrations/integrations.service.ts` | listConnections, connectProvider, disconnectProvider, syncGsc, syncGa4, createApiKey, listApiKeys, revokeApiKey, createWebhook, listWebhooks, deleteWebhook, testDispatchWebhook |
| `server/src/services/integrations/token-crypto.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/integrations/traffic-analytics.service.ts` | getOverview, getGscData |
| `server/src/services/integrations/webhook-delivery.ts` | deliverWebhook |
| `server/src/services/intelligence/qa-classifier.service.ts` | classify |
| `server/src/services/intelligence/qa.service.ts` | context, ingest, opportunities |
| `server/src/services/memory/memory.service.ts` | embed, saveBrandMemory, saveProductMemory, save, requireProject, getApprovedBrandRules, getApprovedProductFacts, searchRelevantFacts |
| `server/src/services/monitoring/credential-preflight.ts` | inspect |
| `server/src/services/monitoring/evidence.ts` | put, get |
| `server/src/services/monitoring/gemini-auth.ts` | checkGeminiCredential |
| `server/src/services/monitoring/gemini.adapter.ts` | execute |
| `server/src/services/monitoring/monitoring.service.ts` | wakeQueue, scoped, command, engines, createPrompt, importPrompts, run, createSchedule, canary, list, promptSummary, promptSuggestions, promptVersions, promptAnswers, detail, evidence, health |
| `server/src/services/monitoring/multi-engine.provider.ts` | execute, canaryTest |
| `server/src/services/monitoring/notifications.ts` | drain |
| `server/src/services/monitoring/openai.adapter.ts` | execute |
| `server/src/services/monitoring/openrouter.adapter.ts` | checkOpenRouterCredential, execute |
| `server/src/services/monitoring/processor.ts` | processNext, tick |
| `server/src/services/monitoring/provider-errors.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/monitoring/serp.adapter.ts` | execute |
| `server/src/services/monitoring/types.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/oauth.service.ts` | issueTokens, generateGoogleAuthUrl, handleGoogleCallback |
| `server/src/services/onboarding.service.ts` | getDraft, saveDraft, deleteDraft, analyzeDomain, generateSeeds, activate |
| `server/src/services/password-reset.service.ts` | createPasswordResetService, transaction, request, reset |
| `server/src/services/password-safety.service.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/project-insights.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/project-management.service.ts` | context, command, summaries, create, detail, update, status, launch |
| `server/src/services/project.service.ts` | list |
| `server/src/services/publishing/approval.service.ts` | context, draft, list, create, generate, edit, review, verify, approve, schedule, connect, prepareMedia, completeMedia |
| `server/src/services/publishing/buffer.service.ts` | query, channels, createPost, outcome, analytics |
| `server/src/services/publishing/media.service.ts` | prepare, complete |
| `server/src/services/publishing/public-http.ts` | publicHttpsRequest |
| `server/src/services/publishing/publishing.processor.ts` | process |
| `server/src/services/publishing/publishing.validation.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/publishing/social-analytics.service.ts` | getProjectTenant, ingest, recalculateClusterTopPerformers, pollBufferAnalytics, getTopPerformingAssets, getWinningPatternsForCluster, getClusterSummary |
| `server/src/services/publishing/wordpress.service.ts` | request, verify, publish |
| `server/src/services/rate-limit.service.ts` | consume |
| `server/src/services/registration.service.ts` | createRegistrationService, transaction, issue, register, resend, verify |
| `server/src/services/reporting/alert-engine.service.ts` | listRules, createRule, deleteRule, listIncidents, updateIncident, triggerIncident |
| `server/src/services/reporting/executive-dashboard.service.ts` | getDashboard |
| `server/src/services/reporting/report-generator.service.ts` | listSchedules, createSchedule, deleteSchedule, listReports, generateReport |
| `server/src/services/technical/aeo-rule-engine.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/services/technical/firecrawl-crawler.ts` | enforcePoliteness, fetchPublicUrl, crawlPage, scrapeViaFirecrawl, fetchSiteWideFiles, crawlDomain, crawlDomainWithStats |
| `server/src/services/technical/technical-audit.service.ts` | authorize, query, triggerAudit, markAuditFailed, runAuditSafely, runQueuedAudit, executeAudit, getLatestAudit, recoverStaleAudits, getAuditById, assertAuditExists, listAudits, getSchedule, saveSchedule, deleteSchedule, updateIssueStatus, getAuditPages, getAuditIssues, exportAuditCsv |
| `server/src/workers/answer.worker.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/workers/email.worker.ts` | main |
| `server/src/workers/foundation.worker.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/workers/heartbeat.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/workers/index.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/workers/monitoring.worker.ts` | main |
| `server/src/workers/publishing.worker.ts` | main |
| `server/src/workers/technical-audit.worker.ts` | main |
| `server/src/jobs/cloudflare-queue.ts` | getJob, add |
| `server/src/jobs/connection.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/jobs/job-queue.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/jobs/monitoring-dispatch.ts` | dispatchMonitoringRequests, applyPreflight, executeMonitoringRequest |
| `server/src/jobs/monitoring-queue.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/jobs/publishing-dispatch.ts` | dispatchPublishing |
| `server/src/jobs/publishing-queue.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/jobs/queues.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/src/jobs/technical-audit-queue.ts` | Types, synchronous helpers or factory-returned methods; see source |
| `server/cloudflare/jobs.ts` | processJob |
| `server/cloudflare/runtime.ts` | readiness, close |
| `server/cloudflare/state.ts` | consume, setValue, takeValue, alarm |
| `server/cloudflare/worker.ts` | fetch, scheduled, queue |

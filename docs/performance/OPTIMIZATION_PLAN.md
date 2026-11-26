# Performance optimization plan

Last updated: 2026-11-16

## Scope and guardrails

Proceed one explicitly requested phase at a time. Preserve features, score definitions, authentication, tenant and project isolation, historical data, public API compatibility, and freshness. Avoid destructive migrations, automatic deployment, secret exposure, unjustified dependencies, and unnecessary cloud costs. Keep changes small and reversible, and assess Node.js and Cloudflare runtimes separately.

## Initial architecture inventory

- `server/package.json` specifies Node.js 22, TypeScript, Express 5, PostgreSQL via pg and Drizzle, ioredis, BullMQ, Pino, Zod, Google GenAI, AWS S3 SDK, Vitest, and Supertest. These dependencies alone do not establish production configuration.
- `client/package.json` specifies Next.js 16, React 19, TypeScript, Tailwind CSS 4, Vitest, and Playwright. The client uses the App Router and rewrites `/v1` requests to the configured API origin.
- The Node API entry point constructs infrastructure, queues, and application services. Dedicated worker entry points exist for monitoring, publishing, email, technical audits/scheduling, and foundation jobs. Actual deployment topology remains to be verified.
- The executive dashboard service is wired through tenant-scoped queries. Dashboard route, queries, caching, and frontend request paths need focused inspection before changes.
- Server and client each have separate Cloudflare configuration and build scripts. The server configuration declares Cloudflare queues and a Durable Object; the client uses OpenNext. Configuration does not establish what is deployed or in use.

## Original performance and bottlenecks

No latency, throughput, browser timing, database, queue, or resource measurements have been collected. Baseline performance and bottlenecks are unknown; targets are not verified.

## Targets

- Cached dashboard API p95 at most 300 ms.
- Critical interactive API p95 at most 1,000 ms.
- Initial useful dashboard content at most 1,000 ms where achievable.
- Heavy crawling and AI processing should not block dashboard navigation.

## Modified components and benchmark results

The initial inventory made no application changes. Later phase-specific changes and their validation/measurement limitations are recorded below. No production performance benchmarks are available.

## Risks and measurement considerations

Use representative data volumes, tenant-scoped authenticated requests, documented cache state and freshness, concurrency, warm-up, sample size, environment, and percentile methodology. Avoid generating paid external requests or altering production data during benchmarks. Preserve existing authorization and cache isolation, and evaluate worker contention and Cloudflare behavior independently.

## Remaining tasks

1. Establish reproducible baselines for relevant endpoints and browser flows in an approved representative environment.
2. Measure the remaining source-level candidates before selecting additional changes.
3. Record measured results, limitations, risks, and follow-up work here after each requested phase.

## Audit update — 2026-11-15

Completed static architecture and flow audit: see `ARCHITECTURE.md`, `BASELINE_REPORT.md`, and `BOTTLENECKS.md`. Local API and client default ports were unavailable; no production latency, database plans, queue timing, browser metrics, cache hit rate, or before/after optimization measurements were collected. Identified structural candidates include per-competitor sequential queries, repeated tenant transactions and visibility work, sequential project detail reads, and Cloudflare request initialization. Priority is provisional until measured. No application behavior changed. Next phase requires the user's explicit selection; establish a representative baseline before optimizing.

## Safe observability implementation — 2026-11-15

Added Pino-based, trace-correlated instrumentation without changing API response bodies, database behavior, queue payloads, score logic, or deployment configuration.

- Express logs a generated request/correlation ID, method, leaf route template (never the concrete URL), status, monotonic request duration, request-context setup time, actual response-body bytes, JSON serialization duration, and scoped stage totals. An incoming `X-Request-Id` is not trusted; the existing generated-ID behavior is preserved.
- `createDatabase` wraps the pg pool before Drizzle is constructed. Promise and callback pg queries, pool-client queries, and explicit `pool.connect()` acquisition are timed. Per-request/job summaries include query counts, summed query time, failures, slow queries (>=1,000 ms), explicit acquisition counts/time, and repeated normalized-SQL fingerprints (hashes only, surfaced as N+1 candidates at five repeats). Pool-level query duration includes pool wait; summed durations can overlap and are not request wall time.
- Application ioredis commands used by rate limiting/OAuth are timed and aggregated by the `application` role; errors/timeouts and operations >=250 ms are warned. Ready, reconnecting and close events are logged. No dashboard Redis cache exists. The existing PostgreSQL grader-report cache records actual hit/miss counts separately; it is not mislabeled as Redis caching.
- External-call timings cover the monitoring provider interface (Gemini, OpenRouter, OpenAI, SERP), direct Google GenAI content/classification/embedding paths, Firecrawl and site fetches, Google OAuth, Stripe, Brevo, Cloudflare Turnstile, and AWS S3. Logs contain fixed provider/operation names, durations and failure booleans, not request payloads, URLs, credentials or provider error bodies.
- Active BullMQ workers log hashed job references, queue wait and processing durations, failed/completed events, Redis readiness/close events, and waiting/active/completed/failed snapshots every 30 seconds. Snapshots are not collected per HTTP request; retained completed/failed counts depend on queue retention. Enqueue logs connect request IDs to the hashed job reference. Worker execution gets its own trace ID. Cloudflare Queue jobs also get job traces, but Cloudflare does not expose equivalent queue-depth metrics through this handler.
- Wired API service method proxies aggregate count/duration without recording arguments or results. AsyncLocalStorage correlates request/job, service, pg, application Redis, external calls, enqueue and serialization stages. Operation totals can overlap when work is concurrent. Metrics are structured logs, not percentile histograms.

### Measured instrumentation overhead

Local synthetic Node v22.14.0/Express 5 loopback comparison: 80 warm-up requests, then 1,000 requests per mode interleaved, with identical JSON route and a Pino in-memory sink. Baseline p50/p95/mean were 2.719/9.257/3.888 ms; with request instrumentation they were 3.151/9.697/4.455 ms. Observed deltas were +0.432/+0.440/+0.567 ms. This isolates request middleware/logging and a tiny JSON response; it does **not** measure production traffic, database/Redis/provider instrumentation, real log I/O, queue costs, or a full authenticated route. It is not a production overhead estimate.

No representative authenticated API, database, Redis, provider, worker, or browser workload was available. Production p50/p95/p99 and real per-stage durations therefore remain unmeasured; the instrumentation emits per-request/job values for collection. The integration suite was not run: its fixture creates and drops temporary databases/roles, and no isolated test database was verified. No performance optimizations were implemented.

## Database phase assessment — 2026-11-15

Inspected `db/schema.ts`, existing migrations and indexes, `db/index.ts`, `db/tenant.ts`, `db/tenant-query.ts`, Cloudflare runtime, project-management and competitor paths, technical/reporting and monitoring query patterns, and existing database integration fixtures. Competitor listing has query-in-loop structure and project detail runs ten data queries sequentially, but no representative timings, plans or workload distribution are available. Technical pages use offset pagination and `SELECT *`; report schedules and historical reports also use `SELECT *`. These are candidates, not measured bottlenecks; preserving returned fields and historical data requires further analysis.

Local TCP ports 5432 and 6379 responded, but both configured database URLs point to non-local hosts. The integration fixture creates and drops a temporary database and role and requires a local/CI `DATABASE_URL`; it was not run against the configured remote database. No credentials or hostnames were recorded. No production or remote query was executed. No safe representative database was identified, so no EXPLAIN, SQL/API benchmarks, connection-region test or index evaluation was possible. No query changes, indexes, migrations, pooling changes or database writes were made. In particular the Cloudflare request-scoped pool issue remains unresolved: changing its lifecycle without Workers request-I/O validation and measured connection data risks correctness. Revisit with an isolated representative test database and a safe local/CI connection; compare plans, timings and isolation before and after changes. Existing indexes include project/date answer indexes, answer-id mention/citation indexes, and project/date technical audit indexes; their effectiveness is unknown without plans.

## Database query projection update — 2026-11-15

`server/src/services/technical/technical-audit.service.ts` now selects only fields returned by page/issue read APIs, omitting unreturned project/audit/tenant keys and `technical_audit_pages.dom_diff_metrics`. Page, issue and status-update paths use a tenant/project/audit-scoped `SELECT 1` existence check instead of hydrating and mapping the full audit JSON record. The API response, filters, ordering, pagination and authorization remain unchanged; each path retains its previous SQL statement count. The focused `server/tests/technical-audit-query.test.ts` validates projections and scope.

This is a low-risk source-level reduction, not a measured latency improvement. No representative database was available, so no EXPLAIN plan, query duration, database load, transferred bytes, API p50/p95 or before/after benchmark could be collected. No index or migration was added without query-plan evidence. Remaining high-priority candidates from the audit are competitor aggregation loops, repeated visibility aggregation, project-detail query sequencing, and per-query tenant setup; their actual latency contribution is unknown. Pool configuration remains Node `max: 10` with 10-second connection timeout and 5-second query/statement timeouts; the Cloudflare path creates a separate max-3 pool per request and closes it after the response. Neither lifecycle was changed without runtime and connection measurements.

## Critical API phase assessment — 2026-11-15

Reviewed overview (`client/components/overview-dashboard.tsx`, visibility routes/service), project detail (`project-management.service.ts`), reporting dashboard/history (`reporting.routes.ts`, `report-generator.service.ts`), and technical latest/history (`technical-audit.service.ts`). The normal overview and executive-dashboard paths use stored database observations, not live AI/provider calls. Visibility overview and trend independently fetch related window data; executive dashboard starts eight database queries in parallel. The report history response includes `summaryKpis` and `contentPayload` as part of its existing public record; stripping them would change the response contract even if a current UI does not display them. Technical latest runs stale-audit recovery before the read, so removing it changes behavior.

At this assessment stage, no measured endpoint baseline, representative authenticated dataset, query plans, or before/after payload measurements were available. The compatible summary projections and project filter added in the subsequent implementation are documented under “Critical API read-path changes” in `BASELINE_REPORT.md`; their runtime latency and payload effects remain unmeasured. Report generation itself still uses an existing fire-and-forget email-outbox enqueue (`report-generator.service.ts`); it is not introduced here and its reliability needs separate review, not a claim that dashboard reads require external providers. No determination of required asynchronous work is possible without measurement. Next: use an isolated representative environment to capture p50/p95/p99, response bytes, tenant-scoped query counts and external calls.

## Critical API read-path updates

The overview opts into summary views for visibility, trend, and actions while detailed/default views remain unchanged. The action summary selects only display fields and `jsonb_array_length(evidence)`, and skips the count and aggregate-stat queries: source code and a focused test confirm one SQL statement for this summary path versus three for the existing full list path. The workspace credits read now scopes project aggregation to its selected owned project; calls without a project filter preserve the all-project summary response. No score, cache, queue, authorization, or tenant-isolation changes were made.

Server and client typechecks, server build/lint, client lint/unit tests, and focused server tests passed. The full server suite had one bcrypt timeout while other checks ran; it passed when rerun alone. The browser flow and production client build could not be validated against the current local Next.js process; the integration test was not run without an isolated database. API latency percentiles, payload bytes, and real query timings remain unmeasured.

## Dashboard caching assessment — 2026-11-15

Node uses an application ioredis connection with a 3 s command timeout and separate BullMQ connections based on the same `REDIS_URL`; application usage includes rate limiting and OAuth state. Local configured Redis responded to PING. Its reported maxmemory is 0 and eviction policy is `noeviction`; these observations do not describe any deployed Redis and no configuration was changed. Cloudflare uses Durable Object state and Cloudflare queues rather than a general Redis client; the deployed runtime and actual Redis configuration remain unverified.

The visibility route authenticates and rate-limits but its project/tenant authorization is executed inside the service and tenant-scoped database operations. A cache hit must repeat current membership and project authorization before returning data. Existing rate-limit errors return 429 if Redis is unavailable, so adding only a database cache fallback would not provide dashboard availability during a shared Redis outage. Visibility uses rolling time windows, project/domain, prompts, runs, answers, mentions, citations and competitors; accurate keys and invalidation require both input and data-version handling. Monitoring completion and answer extraction are distinct steps; audit completion, configuration changes and other writes also affect views. The current baseline has no representative endpoint timings or freshness policy, and production deployment is unverified.

No dashboard caching or background refresh was implemented. Local PING and Redis config are connectivity/configuration observations, not cache latency or hit-rate benchmarks. Cache-hit p95, miss p95, query reduction, eviction/memory capacity and invalidation correctness are unmeasured. A safe implementation needs an isolated representative dataset and actual runtime/topology verification, an explicit acceptable freshness window, authorization on every hit, durable/race-safe change tracking across all relevant writers, safe failure behavior for the existing fail-closed rate limiter, and protection of BullMQ memory. Cloudflare needs a distinct compatible cache strategy or an explicitly unsupported fallback. Avoid claiming stale-while-revalidate without durable refresh scheduling and accurate freshness labels.

## Dashboard cache implementation — 2026-11-16

Added an ioredis-backed cache-aside path only for the authenticated selected-project `/v1/project-management/summaries?projectId=...` dashboard read. The existing all-project summaries and other routes are unchanged. Cache misses compute only the existing persisted summary; they do not invoke crawls, providers, or AI. Each request still calls `savoir_owned_projects` before the cache lookup, so current verified owner membership is checked on hits. Cache identities include user, tenant, project, runtime engine configuration and a metric-version marker; the complete identity is SHA-256 hashed before use as a Redis key.

Entries are fresh for 15 seconds and available for stale-while-revalidate for at most 60 additional seconds. Stale results are identified with `X-Dashboard-Data-Freshness: stale` (CORS-exposed); non-stale/miss responses use `current`. Refreshes use per-process coalescing plus an expiring Redis `SET NX PX` lock and token-checked Lua release. The cache uses a revision key per tenant/project, incremented after project/status/prompt/competitor changes, connection-test result updates, monitoring run completion/answer processing, and technical-audit starts, completion/failure, or stale-audit recovery. The summary cache is user-keyed, and the ownership check precedes all cache access.

Redis failures fall back to the persisted loader and are logged without cache values, keys, or error payloads. Cache commands have a 1-second command timeout. Node caching is disabled unless `DASHBOARD_CACHE_REDIS_URL` points to a separate Redis endpoint; an endpoint matching `REDIS_URL` is rejected to avoid disposable cache keys sharing BullMQ's eviction/memory domain. Configure a dedicated cache Redis with `noeviction`; cache write failures then degrade to database reads rather than evicting queue state. `server/.env.example` documents the optional setting. Cloudflare intentionally remains uncached: it uses Durable Objects/Cloudflare Queues rather than a general Redis client. No deployment configuration or queue Redis settings were changed.

Focused unit tests cover fresh hits, tenant separation, revision invalidation, TTL expiry, cross-instance miss coordination, stale-while-revalidate, and Redis failure fallback. No dedicated cache endpoint or representative authenticated API/database workload was available/configured in this environment, so cache hit rate, Redis p95, miss/hit p95, query reduction, Postgres load, cache memory, and the <=300 ms target remain unmeasured. The deployed Redis topology, maxmemory policy, and Cloudflare cache behavior remain unverified. Cache activation requires a provisioned separate endpoint and operational confirmation of its `noeviction` policy and capacity. The fallback coalesces same-key loads per API process; during a cache outage, cross-process miss coordination is unavailable and bounded only by existing PostgreSQL pool/rate limits.

## Detailed performance audit — 2026-11-15

Completed source-level architecture discovery and traces for the ten requested user flows. Route dependencies and runtime boundaries are documented in `ARCHITECTURE.md`; benchmark limitations and the local HTTP probes are in `BASELINE_REPORT.md`; ten ranked source-evidence candidates and safe next measurements are in `BOTTLENECKS.md`. No application code was changed; the only runtime probes were non-mutating local HTTP GETs. No database, queue or cache mutation, deployment or provider call was made.

The API and dashboard did not return HTTP responses in the 2-second local probes. No representative authenticated p50/p95/p99, database plans/timings, provider timings, payload bytes, browser useful-content timing, cache hit/miss, or queue duration is available. The bottleneck ordering is therefore provisional, based on source evidence and likely user-path exposure; actual latency contribution and production frequency are unknown. Next action is to establish an approved representative environment and collect route-specific baselines before selecting an optimization phase.

## Versioned analytics snapshots — 2026-11-16

Added `project_analytics_snapshots` for the default seven-day visibility overview and trend returned to the dashboard. The source calculations remain in `VisibilityService`; completed snapshots contain the exact existing response values, including score, confidence, engine/prompt breakdowns, competitor comparisons, and rolling trend points. Snapshot identity includes tenant, project, summary type, date-window query hash, and `visibility-v1` metric version. Reads use a snapshot only while its source revision still matches current project, prompt, competitor, run, and answer data. Database triggers increment the per-project revision for those source changes. Explicit date ranges and non-default filters retain the existing raw-data calculation path.

The monitoring worker checks for a fully terminal and answer-parsed batch before publishing. Both default snapshots are calculated and written in one tenant-scoped transaction; failed calculation leaves prior complete rows intact. Publication checks the current source revision and refuses to publish a result if the source changed during calculation or to replace a newer snapshot with an older one. The trigger temporarily uses the tenant owner for revision-table RLS, then restores the caller's prior transaction-local identity. The worker invalidates the existing project summary cache after publishing. Historical answers, evidence, technical audit records, competitor gaps, and daily `metric_facts` are not deleted or rewritten. Technical audit scores already persist with `scoring_version`; formulas and evaluation semantics are unchanged.

Existing projects are not bulk-backfilled, and a dashboard cache miss does not publish a snapshot. Until the next completed monitoring batch publishes the default window, the existing raw-data calculation path remains active. A changed date-window hash also requires a worker publication for that window; no scheduled snapshot refresh was added.

Migration `server/drizzle/0051_project_analytics_snapshots.sql` creates revision and snapshot tables, indexes, RLS policies/grants, source-change triggers, and the worker batch-readiness function. It is not applied automatically and was not run against production. If rollback is needed and no deployment depends on the snapshots, first drop the six `project_analytics_revision_*` triggers, then drop `savoir_bump_project_analytics_revision()` and `savoir_analytics_snapshot_context(uuid)`, then drop `project_analytics_snapshots` and `project_analytics_revisions`; this removes only derived revision/snapshot state, not source evidence. Review ownership, grants, trigger behavior, and RLS against the target database before applying.

Focused unit tests cover source/query/tenant identity, compare-and-set publication ordering, and database failure propagation. No representative database or authenticated workload was available, so snapshot retrieval latency, original calculation duration, query counts, dashboard percentiles, and historical consistency under real concurrent writes remain unmeasured. No speedup is claimed. Cloudflare behavior is unchanged; this publisher runs in the Node monitoring worker.

## BullMQ operation isolation — 2026-11-16

The Node API now only persists and enqueues technical audits; the existing `technical-audit:start` worker process consumes `technical-audit-crawls` at concurrency 1 and continues to run the schedule dispatcher. Jobs use `technical-audit-<auditId>` as a deterministic BullMQ ID, while the existing tenant-scoped `technical_audits` status remains the durable user-facing state. The API response contract remains 202 for queued audits. Audit-result completion/failure invalidates the isolated dashboard cache from the worker process. Monitoring analysis was already submitted through its PostgreSQL outbox and consumed by the existing monitoring worker; it was not changed.

README run instructions now require the technical-audit worker alongside the API locally and in production. Repository CI contains no production process configuration or runtime telemetry, so a deployed worker's liveness cannot be confirmed here. Content Studio GenAI generation, Customer Q&A classification, onboarding website metadata lookup, and report HTML generation remain synchronous; changing those response contracts requires durable per-operation state and caller updates, and this phase did not change them.

The existing BullMQ instrumentation logs enqueue duration, queue wait, processing duration, worker completion/failure, and 30-second queue-count snapshots. No representative API/worker/Redis/PostgreSQL environment was available, so job submission p50/p95, queue wait, processing time, time-to-results, worker failure rate, and before/after API event-loop/resource usage are not measured. No latency improvement is claimed.

Known recovery limitation: a crash between inserting a pending audit row and adding its BullMQ job can leave an orphan pending row. Also, a job redelivered after the audit row has already moved to `running` is a no-op because the service only claims `pending`; existing 30-minute stale recovery marks the row failed on a later audit read rather than automatically resuming it. Crawl errors are persisted as failed audit status, but the service currently handles them without rethrowing, so BullMQ completion/failure counts are not authoritative for the audit outcome. Do not claim automatic restart recovery or use queue completion as the source of truth; durable dispatch reconciliation and retry/lease semantics remain follow-up work.

## External provider and network optimization — 2026-11-16

Updated the provider inventory and source-level flow map in `BASELINE_REPORT.md` and `ARCHITECTURE.md`; ranked unresolved network/AI concerns in `BOTTLENECKS.md`. Identified active calls to Google GenAI, monitoring Gemini/OpenAI/OpenRouter/Serper, Firecrawl and target websites, Google OAuth/Search Console/GA4, Turnstile, Pwned Passwords, Stripe, Brevo, Buffer, WordPress, S3-compatible storage, and outbound customer webhooks. Environment-only YouTube, Reddit, and TikTok credentials have no caller found in `server/src` and are not treated as active integrations.

`QaService.ingest` now classifies exact duplicate question text once within a single ingestion, then maps the classification to each pending source-specific record. Tenant scope, normalized same-source deduplication, separate source rows, score values and response shape are unchanged. `server/tests/qa-service.test.ts` asserts the exact classification-call reduction and preserved source/score data. No cross-request or cross-tenant cache was added.

No live provider, paid API, customer website, or remote database was contacted. Existing observability captures selected call durations/failures but not response bytes or durable aggregate provider percentiles/cost. Average/p95 latency, response sizes, provider request frequency, cost, failure rates, and before/after user-visible timing remain unmeasured. Source-derived request bounds and static controls are documented separately from metrics. No persistent crawl reuse, model/prompt/scoring changes, retry change, quota change, or concurrency increase was made because freshness and quota evidence are unavailable. Remaining high-priority work includes durable Grader job dispatch, asynchronous paginated Google sync with compatible status semantics, and explicit incremental-crawl freshness/evidence rules.

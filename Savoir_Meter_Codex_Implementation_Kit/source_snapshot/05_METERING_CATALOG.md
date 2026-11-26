# Preliminary metering catalog — proposed, not implemented

Date: 2026-11-21. Reuse existing queues, tenant access, monitoring run/request IDs, SQL credit reservations, ledger, webhook fulfillment and observability. This is an event contract proposal, not a new service deployment or a change to charging behavior.

Refinement: **all customer charge recommendations remain undecided commercial policy** until [11 Open decisions](11_OPEN_DECISIONS.md) is resolved. In particular, a known source behavior (one monitoring credit per success/refusal) differs from proposed weighted credits. Use [10 Architecture inputs](10_METER_ARCHITECTURE_INPUTS.md) for lifecycle, schemas, immutable correction/valuation rules, concurrency and API contracts. A metered event may be shadow-only and must never implicitly debit credits. Existing `credit_ledger_entries` is incomplete for monitoring consumption; its current absence of rows is not evidence of free usage.

## Separate the three ledgers

1. **Provider/resource usage** records every actual cost-bearing attempt, including failures and uncertain outcomes. It can contain unknown cost.
2. **Customer usage** records accepted product units under a versioned commercial policy. Internal parsing, tools, embeddings and retries generally roll into a parent feature.
3. **Credits/financial transactions** reserve, commit, release, allocate, top up or refund entitlements. Credits are not USD, tokens, revenue or invoice expense. Preserve the existing monitoring and crawl categories until an explicit migration is designed.

An invoice, a credit grant, a run completion and a provider response are four different events. Never count all four as consumption. A charge should reference the customer event and authoritative credit transaction, with uniqueness enforced independently of queue delivery.

## Common immutable event envelope

| Field | Requirement |
| --- | --- |
| `event_id`, `event_schema_version`, `meter_key` | Immutable unique ID and version; correction events reference originals rather than silently overwriting |
| `occurred_at`, `recorded_at`, `billing_period` | UTC timestamps; distinguish late arrivals/provider invoice period from ingestion time |
| `tenant_id`, `project_id`, `cost_center` | Trusted context from auth/DB run, never caller body. Nullable project only for legitimate tenant-level or platform events; public grader/canary can use platform center |
| `operation_id`, `parent_operation_id`, `attempt_id` | Root feature, dependency ancestry, unique outbound attempt. Queue job ID and lease alone are insufficient as permanent business identity |
| `source_record_id`, `idempotency_key` | Durable business record + relevant revision/action/attempt; unique namespace per producer and event kind |
| `quantity`, `unit`, `dimensions` | Nonnegative observed integer units or fixed precision resource quantities; null unknown. Token partition/type is explicit. Units are not mixed |
| `status`, `purpose`, `billability`, `included_in` | Observed outcome; purpose monitoring/grader/studio/review/publishing/canary; policy decision separate from execution status |
| `provider_request_id`, `provider`, `endpoint`, `requested_model`, `returned_model` | Exact provenance. Carry request and response IDs even on failure when available |
| `prompt_version`, `policy_version`, `rate_version`, `tier`, `collection_method`, `geo`, `language`, `sample` | Snapshot execution and financial semantics; label simulated locale rather than consumer UI observation |
| `usage_evidence_ref`, `usage_hash`, `cost_status`, `cost_usd` | Evidence pointer/hash; cost status `unpriced`, `estimated_partial`, `estimated_complete`, `reconciled`, `uncertain`. Unknown cost null; preserve raw provider usage with access/retention controls |

Producer must persist event/transactional outbox with the source transition; delivery is at least once, consumer dedupe makes application effectively once. Do not claim exactly-once HTTP provider execution. If provider response arrives but persistence fails, mark expense uncertain and reconcile against provider billing. Retry parsing/storage recovery must not create a second model usage event for one provider request.

## Provider and resource meters

All rows represent **internal cost**, included sub-operations with no direct customer credit debit. Roll up by tenant/project/provider/model/tier/day/root, preserving attempt outcomes; do not discard failed expense. Distinct token kinds are summed separately before rates apply.

| Meter key / unit | Operations and trigger/source | Additional required metadata | Idempotency and aggregation |
| --- | --- | --- | --- |
| `ai.model.tokens` / tokens by kind | OP04/11/12/13/17/22; each completed/partial provider attempt, respective adapters/SDK callers | ordinary input, cached read/write TTL, output total, reasoning/thinking subset, tool-content inclusion basis, finish/refusal | `attemptId:tokenKind`; sum disjoint billed partitions; never add reasoning to already-inclusive output |
| `ai.embedding.tokens` / input tokens | OP14 memory save/search provider result | embedding model/dimensions/task type, text hash, token source | `attemptId:embeddingInput`; sum observed input; absent usage unknown |
| `ai.search.calls` / billable tool actions or queries | OpenAI web actions, Gemini search queries, OpenRouter native search from OP04/17/22 | tool name/version, provider billing basis, search/open/find type, query count vs response count, included/free allowance status | `attemptId:toolActionId`; count actual provider billable units, not citations; account-level allowance allocation only once |
| `search.serp.requests` / requests | OP04/22 Serper completed/failed outbound request | surface, gl/hl, response-has-overview, pack/rate version | `attemptId:serp`; sum actual requests with billing reconciliation |
| `crawler.provider.credits` / provider credits | OP02/03 Firecrawl response/invoice record | endpoint/options, requested/final URL hash, page count, addon credits, document/error outcome | provider request ID or attempt ID; sum credits, never assume customer pages equal billed credits |
| `http.fetches` / requests and bytes | OP02/03/10/15/16/17/20/21/24/25; actual direct HTTP | host class, redirect hop, direction, response bytes/status/duration; redact secrets/query content | `attemptId:hop`; sum requests/bytes separately; local HTTP transport is not `ai.search.calls` |
| `storage.operations` / requests by verb | OP26 evidence/media PUT/GET/HEAD/COPY/DELETE | bucket class/vendor/region/object version, byte count, retention owner | `attemptId:verb:objectVersion`; sum actual operations, presign separate CPU-only event |
| `storage.retained_bytes` / byte-days | OP26 inventory snapshots/deltas | object/version, measured residency interval, expiry/deletion | `objectVersion:intervalStart:intervalEnd`; integrate bytes×time, avoid snapshot overlap |
| `network.transfer.bytes` / bytes by direction | resource spans/usage exports | source/destination cloud-region, billable route and egress tariff class | resource export line or attempt/span/direction; allocate only billed direction |
| `infra.compute.cpu_ms` / CPU-ms | OP01–30 Worker/host instrumentation/provider usage exports | runtime, process/Worker, root/source span | invocation/span/export row; sum exclusive intervals, wall-clock waiting separate |
| `infra.database.work` / query-ms, rows, bytes | existing postgres traces, augmented attribution | query fingerprint, read/write rows, result bytes, DB branch | query span; sums per dimension, proxy allocations reconcile to CU invoice |
| `infra.queue.operations` / provider operations | queue write/read/delete/retry/DLQ telemetry | backend, queue, chunk size, message size, delivery count | provider message+operation sequence; no customer unit for redelivery |
| `infra.cache.operations` / commands/hits/misses | OP22/28 caches and Redis/DO instrumentation | cache namespace/identity version, fresh/stale/coalesced, storage size | command/span/event ID; resource sums distinct from cache hit-rate ratio |
| `infra.logs.bytes` / ingested bytes/events | logging exporter usage | sink, retention, tenant or platform class, sampling | export line/interval; allocate sampled data with disclosed weights |
| `email.delivery.attempts` / send attempts | OP19/24 Brevo outbox processor | outbox ID, provider ID, recipient hash, attempt/status/purpose | `outboxId:attempt`; distinguish accepted/sent/delivered and duplicates |
| `publishing.provider.requests` / API attempts | OP25/27 Buffer/WordPress | delivery ID, revision, target, remote ID, query/mutation/reconcile | outbound attempt ID; fee nullable for subscription-funded API |

## Customer product meters

Policy below is provisional. Root completion events are direct candidate usage, but subscription allowance may make incremental charge zero. Capture business result once; never sum attempted requests as accepted customer work.

| Meter key / unit | Source operation and trigger | Required metadata / tenant attribution | Idempotency / rollup / charging |
| --- | --- | --- | --- |
| `monitoring.samples` / settled sample | OP04 SQL terminal settlement | runId, immutable target/model/locale/sample, outcome, policy for refusal; tenant/project from run | `runId:terminalSettlement`; daily sums; links existing monitoring credit commit. Parser/evidence/retries included |
| `grader.scans` / completed fresh scan | OP17 report completion | reportId, cache source, fresh vs reused, requested/effective locale, platform acquisition center | reportId; fresh count separate cache-read count; free promotional allowance, no duplicate monitoring debit |
| `crawler.pages` / accepted unique customer page | OP03 completed/partial audit | auditId, requested/final canonical URL, fetched/scored/excluded/failed disposition, scoring version | `auditId:finalURLIdentity:policyVersion`; count only policy-eligible distinct pages; provider attempts separate. Crawl credit integration prerequisite |
| `content.generations` / accepted generated document | OP11 final document validated/persisted | generation/draft/revision, included embedding/fact-check IDs, channels, outcome | durable generation request ID; sum docs, no charge per six channels |
| `content.reviews` / explicit completed review | OP12 standalone review, excluding OP11 child | draft/revision/review request, freshness, model-called flag | review request ID; sum explicit reviews; initial generation review and required dispatch review included under chosen pricing policy |
| `questions.classified` / accepted unique question | OP13 successful ingestion transaction | ingestion ID, normalized question IDs, dedup/reject counts, batches | `ingestionId:questionId`; sum accepted unique questions, not batches plus questions |
| `content.comparisons` / completed page pair | OP10 comparison accepted | request ID, page-pair hashes, result version | comparison request ID; optional bundled allowance, no crawl/model double charge |
| `report.generations` / completed report | OP18 explicit generate | report ID, format actually produced, recipients, schedule ID if real | report ID; generation count, stored download/read excluded; bundled initially |
| `publishing.deliveries` / confirmed publication | OP25 confirmed target result | delivery ID/draft/revision/target/provider/remote ID | delivery ID confirmed-state transition; manual mobile reminder not published. Account connection, polling and required review included |
| `integrations.syncs` / completed sync | OP20 ingestion commit | sync ID/provider/property/date window/rows/freshness | sync ID; optional plan allowance, quota tokens not user-facing model usage |

Analytics/dashboard reads, prompt CRUD/suggestions/clustering, local FAQ/schema/fixes, approval clicks, health, authentication, preflight, queue ticks, notifications, recovery and website administration are free/bundled internal work under this proposal. Their resource costs remain measurable. Memory save/search has no verified public endpoint; retain provider embedding observations rather than invent a customer product.

## Credit transaction mapping and safeguards

Preserve current `monitoring_credits`, `crawl_credits`, `monitoring_events`, `credit_ledger_entries`, `tenant_subscriptions` and billing fulfillment records. Proposed normalized financial event kinds may mirror `credits.reserved`, `credits.committed`, `credits.released`, `plan_allocation`, `credit_topup`, `refund`, `operator_adjustment`; these describe existing economic actions, not additional billable meters. Use reservation ID/run/batch IDs for consumption, invoice/object ID for grants and explicit adjustment IDs for operator work. A positive allocation must not be counted as negative usage or provider-cost reversal.

Required invariants: one grant per validated financial object; one terminal credit outcome/run; retained reservation during retry; customer net debit agrees with existing authoritative balance; total provider expense includes refunded/uncertain customer operations; no cost reduction just because credits were released. Summed child cost must equal root rollup without another journal expense. Corrections are append-only and auditable; customer refunds follow policy and do not imply provider refunds.

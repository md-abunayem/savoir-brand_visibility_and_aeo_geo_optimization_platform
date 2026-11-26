# Proposed Meter architecture and implementation contracts

Date: **2026-11-21**. **DESIGN PROPOSAL ONLY.** No TypeScript, SQL, API, worker, balance, rate configuration or deployment has been changed. This is detailed input to a draft SRS, technical architecture and database/API design; it is not an approved commercial policy or a claim the described service exists. Decision IDs refer to [11](11_OPEN_DECISIONS.md); measurement gates to [09](09_DOCUMENTATION_VALIDATION.md).

## A01 Scope and architecture fit

Use existing TypeScript/Express services and validation, `pg`/Drizzle migrations, tenant helpers/RLS, monitoring PostgreSQL claims and leases, BullMQ for Node or existing Cloudflare Queues/Cron for Workers, S3-compatible private evidence, and existing observability. Add a cohesive Meter domain within this architecture, not another subscription vendor, duplicate wallet or second monitoring debit service. Proposed source modules may live under `server/src/services/meter/` and route validation under existing routes/validations conventions; these paths are future design locations, not existing source references.

Start with **shadow observation**, preserving all current behavior. Legacy monitoring SQL stays the single balance writer for monitoring settlement. New customer units outside legacy monitoring do not debit either category until policy approval. PostgreSQL is durable truth; Redis/DO caches and queues are delivery/coordination tools. Both supported runtimes use the same durable contracts and conformance tests; do not deploy both accidentally to execute identical jobs.

```mermaid
flowchart LR
    Feature[Existing feature and root operation] --> Capture[Attempt and resource capture]
    Capture --> PG[(PostgreSQL usage and outbox)]
    Capture --> Evidence[Private usage evidence]
    PG --> Queue[Existing runtime queue adapter]
    Queue --> Value[Versioned cost valuation]
    Value --> Reconcile[Provider invoice reconciliation]
    PG --> Rollup[Shadow customer usage rollup]
    Rollup --> Policy[Approved entitlement and charge policy]
    Policy --> Legacy[Single credit settlement transaction]
    Stripe[Existing signed Stripe ingress] --> Fulfill[Existing fulfillment capability]
    Fulfill --> Legacy
    Legacy --> Wallet[Customer wallet and statement]
    Reconcile --> Admin[Finance and operator dashboard]
```

Arrows show responsibility, not one transaction spanning every component. External HTTP is never enclosed in a long-lived wallet-row transaction. A model response, accepted customer result, credit commit and payment allocation can happen at different times and have separate identifiers.

## A02 Current authorities and reconciliation findings

| Domain | Current authority and source | Current inconsistency / implication |
| --- | --- | --- |
| Monitoring spendable/held/used | `monitoring_credits.available/reserved/used`; reservation `savoir_monitoring_enqueue`, current definition from `server/drizzle/0012_multi_engine_adapters.sql` with engine patch `0035_openrouter_engine.sql`; terminal settlement `savoir_monitoring_finish` in `0037_monitoring_failure_recovery.sql` | On reserve available decreases and reserved increases; retry retains hold; success/refusal decreases reserved and increases used; failed/uncertain returns available. `monitoring_runs` state/lease and `monitoring_events` explain transitions. General ledger has no corresponding consumption/reservation rows, so sum(ledger.amount) cannot reconstruct balance |
| Crawl spendable/used | Persisted `crawl_credits.available/used` from `0024_billing_and_admin.sql`; grants in `0039_billing_webhook_fulfillment.sql`, operator adjustment in `0053_operator_boundary.sql` | No `reserved` column and no discovered technical-audit debit caller. `getBalances` synthesizes available500 if row missing; that display value is not persisted entitlement. Helper `deductCrawlPage` initializes missing row500 and mutates balance if called, but is not the active audit settlement mechanism |
| Credits journal | `credit_ledger_entries`; Stripe grants and operator adjustments write it | Existing reference/category indexes are not comprehensive transaction idempotency constraints. Comments call history immutable but schema does not itself show an append-only trigger. Do not present it as a balanced accounting general ledger or proof of every consumption event |
| Subscriptions/allowances | `tenant_subscriptions` plus Stripe Price ID mapping in `server/src/services/billing/stripe.adapter.ts`, normalization in `billing-event.ts`, fulfillment SQL | `getBillingOverview` can initialize active Starter with no Stripe IDs and a30-day period; it does not grant credits. Display price, configured Price object, subscription state and executable entitlements differ. No proof all features consult plan/status/prompt caps |
| Recurring allocation | Signed webhook → `BillingService.handleWebhook` → `savoir_apply_billing_event`; `billing_webhook_events` dedupes event ID; `billing_credit_grants` dedupes `invoice:{id}`/category | Only paid invoices with reason subscription_create/subscription_cycle grant full credits. Grants add available; no reset/expiry. Proration/subscription_update invoice does not grant full allocation. Cancellation/payment failure updates status without automatic credit clawback |
| Top-ups | Same fulfillment SQL, checkout completed/async success with paid status, 1,000 monitoring credits | Grant receipt namespace checkout:{id}, monitoring only. Normalizer does not preserve amount_total/currency/payment_intent; SQL relies on trusted paid status and plan metadata, not explicit amount/currency validation. Future variable packs need validated merchant SKU/amount/currency and unique payment object |
| Operator adjustment | Separate operator login/capability: `savoir_operator_adjust_credits` in `0053_operator_boundary.sql`; `server/src/services/admin/operator.service.ts` | Audit+ledger+balance change atomically, signed integer amount with bounds; no request idempotency key. Retrying an accepted command can adjust twice. Crawl missing-row500 behavior differs from Stripe direct allocation initialization |
| Refunds | `refund` entry type and generic `grantCredits` helper; no discovered Stripe refunds API/refund-dispute normalizer | A service credit, operator adjustment, customer cash refund and provider invoice refund are distinct. No automatic refund authority/workflow is currently implemented; never infer one from the enum |

`CreditLedgerService.deductMonitoringRun`, `deductCrawlPage`, and generic `grantCredits` exist but no production call sites were found in the inspected source outside declarations. Direct writes also require privileges absent from ordinary runtime read policies (`0038_billing_runtime_access.sql`). Do not activate these helpers around SQL settlement or assume their business comments prove use. Monitoring initial allocation can originate in onboarding/setup functions; it is not necessarily recorded as a payment grant. Preserve source and cutoff provenance during reconciliation.

`savoir_apply_billing_event` serializes financial events and transactionally rejects invoices arriving before subscription linkage (P0001→HTTP409 retry), checks linked customer, timestamps status updates and dedupes financial object/category. Remaining design gaps: only first subscription item/invoice line selects plan; unmapped price falls back to stored allowances; no full invoice-line/currency/amount evidence; grants occur outside the conditional status update and need a deliberate late-paid-invoice/canceled-subscription rule; subscription ID has an index, not a demonstrated unique constraint. Resolve before expanding payment logic. These are source-derived risks, not claims of corrupted production balances.

## A03 Event and attempt lifecycle

**Operation:** accept authenticated/idempotent command → snapshot execution/charge policy and context → create root/children → reserve existing entitlement where applicable → perform attempts → record accepted/partial/rejected/failed/uncertain result → fenced settlement → notify/roll up. An accepted command is not an accepted billable result. Existing monitoring run IDs remain sample identities; create a separate stable root for launch/generation/import when needed.

**Attempt:** durable intent with attemptId before HTTP dispatch → mark dispatched/provider metadata → append response observation or failure/unknown observation → preserve usage/evidence even if parsing fails → append valuation and reconciliation observations. Queue redelivery must resume/reconcile the same attempt, not invent a new provider call. A real approved retry receives a new attemptId under the same operation, with immutable requested model and purpose.

Crash after intent but before/after socket write is a dispatch ambiguity. Do not infer no charge from a missing response or redeliver automatically. Store dispatch state, provider request IDs/idempotency support when available, and reconcile. Provider-specific retry classifications remain authoritative; a queue retry is not permission to retry a paid mutation. No exact-once guarantee for arbitrary external HTTP is possible from database transactions alone.

**Usage observations:** immutable versioned events, at-least-once transport, consumer deduplication. Enrichment/correction is a new event referencing the original; invalid unit/tenant/idempotency conflict quarantines rather than charges. **Cost valuations:** a calculation version references immutable usage and rate versions, with known subtotal and completeness. Repricing produces a superseding valuation; reports select one effective valuation/version per usage event rather than sum all valuations. Invoice adjustments are separate signed expense deltas with unique source lines, not negative token counts. Repricing provider expense never re-debits customer credits.

**Customer usage:** accepted root result → versioned acceptance decision → shadow customer unit → optionally approved charge instruction. One customer usage identity per root/unit/policy; children are included unless a documented separate customer action exists. The record must say `shadow`, `bundled`, `chargeable` or `nonbillable`, not derive chargeability from cost>0.

**Outbox:** persist source transition + corresponding event/outbox row in one PostgreSQL transaction wherever the existing transaction boundary allows. Claim outbox rows with lease/`FOR UPDATE SKIP LOCKED`; enqueue using deterministic job identity; retry delivery after commit; acknowledge after durable consumer result. Queue acceptance is not evidence of usage. On provider-response persistence outage, retain uncertainty and recover/reconcile; do not report complete capture when the record never committed. Remote-only evidence and DB commit cannot be atomic: content hashes, orphan detection and recovery are required.

## A04 Proposed schema reuse and additive changes

Names below are proposed; no DDL exists from this work. All tenant-owned records require composite tenant-aware relationships/RLS; platform cost records use a separate restricted scope rather than a fake shared customer tenant. Use UUIDs for internal identity, UTC timestamptz, decimal-string serialization, and JSONB only for extensible provider metadata, not financial uniqueness.

| Existing or proposed object | Required fields/keys and constraints | Reuse / migration notes |
| --- | --- | --- |
| Existing monitoring records/events/provider state | Keep runId/request fingerprint/item identity, attempt counter, lease fencing and engine counters | Extend finalization atomically to append usage/journal evidence in a later migration; never add independent post-completion direct debit |
| Existing `monitoring_credits`, `crawl_credits` | Continue authoritative available/reserved/used projection; add crawl `reserved` only when approved reservation policy needs it; nonnegative/overflow checks and CAS/versioning as required | Decide bigint/microcredit conversion after D01; do not change values or round legacy balances. SQL credit counts remain distinct from USD |
| Extend `credit_ledger_entries` | Add immutable command/source identity, root/reservation/policy refs, unit version and explicit available_delta/reserved_delta/used_delta, origin and cutoff; prospective unique `(tenant_id, source_namespace, source_id, transition_kind)` | Reuse journal, not a second financial ledger. Leave legacy rows marked legacy/unreconciled; uniqueness applies where source identity is known. Existing amount/balance_after preserved; see A05 for new semantics |
| Proposed `meter_operations` | id PK; tenant/project, parent/root, operation_key, request fingerprint, source record/revision, purpose, status, accepted_at, execution/charge-policy versions; unique tenant/operation_key/client-key | No provider content in dashboard row. Tenant+project ownership FK prevents cross-tenant project linking |
| Proposed `meter_attempts` | attemptId PK, tenant/root/operation, provider accountRef/endpoint, requested+returned model, attempt sequence, immutable dispatch policy/tier/limits, state/times, providerRequestId, failure category/evidence refs | Unique operation/dependency/attempt sequence; external retry is new record, redelivery same record. Append observations distinguish pending from unknown |
| Proposed `meter_usage_events` | eventId PK, producer/version/source key + payload hash, attempt/root/tenant/project, meter/unit/quantity, observedAt/recordedAt, evidence/hash, dimensions and correction link | Unique producer+tenant(or platform scope)+source identity+meter+partition. Same key/different hash=409/quarantine; no overwrite. Nonnegative measured quantities; unknown null with status |
| Proposed `meter_event_outbox` | id/sourceEventId/topic, due/lease/attempt/ack/error timestamps; unique sourceEventId/topic | One transport outbox for Meter events in existing PostgreSQL/queue stack; do not replace email outbox or assume queues are journal |
| Proposed `meter_provider_rates` | immutable rateVersion/line ID, provider account scope/model match/tier/tool/unit/currency, effective start/end, Decimal unit price, source and verification status | Reject overlapping applicable intervals or ambiguous matches. Separate price components by cache TTL/tool; unsupported returned model unpriced. Only approved rates are effective; never mutate historical line |
| Proposed `meter_charge_policies` and `meter_entitlement_versions` | policyVersion, plan/category/feature/model/context scope, approved effective interval, unit weights, acceptance semantics and allowance/access rules | Separate customer price from provider rate. D01–D18 determine values; draft rows cannot enable charging. Link existing subscription period/price object; don't create second subscription table |
| Proposed `meter_cost_valuations` | usage/attempt refs, version, rate line refs, nonnegative known component, nullable total, currency, completeness, rounding basis, supersedes | Decimal numeric e.g. NUMERIC(38,12) proposed subject to range proof; rounding precision decision explicit. Unknown parent total=null even with known subtotal. Keep original invoice currency and optional FX valuation separate |
| Proposed non-monitoring `credit_reservations` | id, tenant/category/root, policy/quote, held/committed/released units, state/expiry/recovery ownership; unique root/category/reservation version | Covers approved new non-monitoring debit paths only; monitoring continues existing run holds. No independent balance column. Commit+projection+journal transition same transaction. No generic USD wallet implied |
| Existing billing receipts/grants/subscriptions | Preserve eventId and reference/category uniqueness. Extend verified receipt evidence/state and payment/price/amount/currency refs if inbox needed | Do not pre-insert a receipt into current `billing_webhook_events` before existing apply function: it would return duplicate and skip grant. Future receipt state machine must distinguish received/pending/applied/ignored/failed and adapt apply atomically; legacy processed rows remain applied |
| Proposed `meter_provider_invoice_lines` / matches | account/provider/invoice/line version unique, period/currency/units/net amount, evidence hash, match refs/amount, unmatched reason and close state | Expense reconciliation, not customer invoices. Corrections retain original lines; multi-attempt/account-only matching permitted with disclosed allocation. Invoice evidence access platform Finance only |
| Proposed `meter_reconciliation_runs` / checkpoints | scope/period, opening balance/evidence, matched/unmatched/unknown amounts, allocation version, approved close/reopen audit | Opening snapshots reconcile legacy facts without inventing transaction history. Admin approvals audited using existing operator audit conventions |
| Optional `credit_lots` / allocation links | grant/source, category/unit, original/remaining/held, expiry/policy and spend order | **Deferred pending D06/D08/D19**. Cannot infer historical purchases/expiry from current totals; no lots created or expired by this design |

A proposed NUMERIC scale is not a commercial rounding decision: rate multiplication occurs at sufficient precision, then round at the approved aggregation/invoice boundary. Keep quantities integer when units are naturally tokens/requests. Customer credits may require integer micro-units if weights approved. Money and credits cannot share a column/unit enum without explicit dimension checks. Foreign keys and uniqueness must account for platform events separately rather than exploit nullable-tenant uniqueness behavior.

## A05 Ledger and reservation invariants

Current monitoring category remains integer run credits. For q approved units: reserve `(available -q, reserved +q, used 0)`; commit `(available 0, reserved -q, used +q)`; release `(available +q, reserved -q, used 0)`. Commit/release q cannot exceed held q; partial commit+release must equal original hold when terminal. Retries cannot reserve/debit the same unit twice. Credits may not go negative; enforce range and concurrency in the database.

For a **prospective extended journal**, `amount` represents signed change in total unspent entitlement (`available+reserved`): grants +q, commits -q, reservations/releases0. Explicit available/reserved/used deltas preserve each movement. `balance_after` remains the actual available snapshot at posting, which need not equal prior snapshot+amount for reservations/commits. Existing rows keep their original semantics and must not be reinterpreted as complete history. Future statement uses entry type/unit/three deltas and cutoff provenance. In shadow mode no new financial journal rows or projection writes are made.

Reconciliation after signed opening checkpoint: `available_now = opening_available + sum(available_delta)`; same for reserved/used. Historical monitoring transitions not in general ledger must be reconciled from run/events with provenance or flagged unknown; do not regenerate their consumption and debit it again. `used` currently reflects gross settled use; a later credit refund does not prove that usage never occurred. Whether a correction changes used or creates only available credit is D08 and must have explicit transaction semantics.

Cash expense/revenue, provider-cost observations and customer credits are different journals. A released reservation is not a provider refund; Stripe refund is not automatically a credit grant; changing an allowance field does not allocate credits. Exactly one grant per validated financial object/category survives duplicate event IDs and arrival order. Provider invoice amount is expensed once; matched computed valuations are comparison/allocation, not a second expense.

Serialize account/category balance operations through a defined lock order. Proposed order: source command/financial-object lock → tenant category rows sorted by category → reservations/source runs sorted by ID → journal/outbox. Existing monitoring functions currently lock run/provider/account in their established sequence; a later change must analyze and harmonize lock order before adding another lock across them. Do not assume a new universal order can wrap old functions safely. Use deadlock-retry of entire idempotent DB transaction, never automatic replay of provider HTTP.

## A06 TypeScript contract sketches

Proposed types only; choose runtime Zod schemas and use strings for decimal/bigint wire values. Schema validation also checks identifiers, nonnegative quantities, ISO timestamps, supported units, policy state, evidence integrity and maximum payload size.

```ts
type DecimalString = string; // canonical finite decimal; no float/scientific/NaN
type UUID = string;
type TenantScope =
  | { kind: "tenant"; tenantId: UUID; projectId: UUID | null }
  | { kind: "platform"; costCenter: "grader" | "canary" | "security" | "shared" };
type CostStatus = "unpriced" | "estimated_partial" | "estimated_complete"
  | "uncertain" | "reconciled";

interface CaptureUsageV1 {
  schemaVersion: 1;
  eventId: UUID;
  producer: string;
  sourceKey: string;
  payloadHash: string;
  scope: TenantScope; // derived by trusted service, never trusted from browser
  operationId: UUID;
  parentOperationId: UUID | null;
  attemptId: UUID | null; // resource observation may have no provider attempt
  meterKey: string;
  unit: string;
  quantity: DecimalString | null;
  quantityStatus: "observed" | "unknown";
  occurredAt: string;
  recordedAt: string;
  evidence: { key: string; sha256: string } | null;
  correctionOf: UUID | null;
  dimensions: Record<string, string | number | boolean | null>;
}

interface ProviderObservation {
  attemptId: UUID;
  provider: string;
  accountRef: string;
  providerRequestId: string | null;
  requestedModel: string;
  returnedModel: string | null;
  tier: string | null;
  outcome: "success" | "refused" | "failed" | "uncertain";
  rawUsageEvidenceRef: string | null;
  inputTotal: DecimalString | null;
  cachedRead: DecimalString | null;
  cacheWritesByTtl: Record<string, DecimalString | null>;
  outputBilledTotal: DecimalString | null;
  reasoningSubset: DecimalString | null; // never added twice
  toolUnits: Array<{ tool: string; unit: string; quantity: DecimalString | null }>;
  searchContentBasis: "included" | "additional" | "fixed_block" | "unknown";
}

interface CostView {
  valuationId: UUID;
  status: CostStatus;
  currency: string;
  knownComponent: DecimalString;
  total: DecimalString | null;
  rateVersions: UUID[];
  supersedes: UUID | null;
  unresolved: string[];
}

interface CreditCommand {
  commandId: UUID;
  tenantId: UUID; // authenticated context must agree
  rootOperationId: UUID;
  category: "monitoring" | "crawl";
  policyVersion: UUID;
  quoteId: UUID | null;
  units: string; // integer in approved category precision
  action: "reserve" | "commit" | "release";
  reservationId: UUID;
  expectedVersion: string;
}

interface CreditCommandResult {
  commandId: UUID;
  duplicate: boolean;
  journalEntryId: UUID;
  reservationState: string;
  available: string;
  reserved: string;
  used: string;
  version: string;
}
```

`captureUsage` must not call credit mutation implicitly. `valueUsage` accepts approved rate versions and returns null complete total for unresolved components. `acceptCustomerUsage` requires a versioned product result and parent/include decision. `settleCredits` is a narrow capability dispatched to the existing monitoring function or approved non-monitoring path. No generic browser-supplied `amount`, `rate`, `billable:true` or provider-usage ingestion endpoint can mint/debit value.

## A07 API input/output and error contracts

Existing `/v1/billing` webhook, overview, checkout, portal and ledger routes remain in place. Do not introduce a second checkout or grant endpoint. Exact existing suffixes remain those in `server/src/routes/billing.routes.ts`. Proposed Meter routes use the existing auth, CSRF, validation and ApiResponse/ApiError conventions; below are **new proposals**, not active endpoints.

| Proposed method/path | Contract and authorization | Idempotency / response semantics |
| --- | --- | --- |
| GET `/v1/billing/tenants/:tenantId/usage` | Owner-scoped cursor/period/project/meter/outcome filters; usage totals and provenance, no internal vendor secrets | 200 rows+nextCursor+asOf; no-store. Summaries distinguish accepted units, estimated spend and unknowns |
| GET `/v1/billing/tenants/:tenantId/wallet` | Authoritative category available/reserved/used, initialized/persisted flags, unit version and current policy | No side-effect allocation; missing persisted crawl row cannot silently return spendable500. Legacy overview unchanged until migration approved |
| GET `/v1/billing/tenants/:tenantId/operations/:id` | Root/children/attempt status, included units, settlement reference; tenant ownership checked | 404 outside scope; provider evidence/cost exposure restricted by D20 |
| POST `/v1/billing/tenants/:tenantId/quotes` | Feature/config/root fingerprint, approved policy; returns eligible credit reservation and partial/complete cost estimate, expiry and blockers | Optional Idempotency-Key; 201 quote, same key+same hash returns original; mismatch409. Quote doesn't reserve, grant or guarantee unbounded cost |
| PUT `/v1/billing/tenants/:tenantId/limits` | Only after D10; owner policy maximums, scope/period/currency/unit and expectedVersion | Required Idempotency-Key/If-Match;409 conflict or412 stale version; limits cannot exceed platform safety policy |
| GET `/v1/operator/meter/costs` | Operator permission for cross-tenant internal costs, completeness, allocation and purpose | Restricted paginated filters; platform versus tenant; no ordinary runtime cross-tenant capability |
| GET `/v1/operator/meter/reconciliation` | Finance permission; period/provider/account match/close state and unresolved rows | Amounts grouped by original currency; no invented FX total |
| POST `/v1/operator/meter/reconciliations` | Finance permission; initiate validated import/match job with evidence reference and unique provider/account/import hash | 202 job; idempotent import, reject same key/different data; no public invoice upload-to-charge shortcut |
| POST `/v1/operator/meter/rate-versions` | Authorized draft/publish workflow with source, effective interval and evidence | 201 immutable draft; explicit separate audited publish/approve action with expectedVersion; cannot alter an effective past row |
| POST `/v1/operator/meter/corrections` | Narrow Finance-approved source-linked credit or cost correction, reason/evidence, explicit currency/category | Idempotent command, audit+appropriate journal atomically; no destructive balance-set API. Credit corrections gated by D08/D24 |

Reservation/commit/release and provider observation capture are **internal service/function contracts**, not general customer HTTP endpoints. Public authenticated feature actions authorize actual usage; internal producer credentials/capabilities bind observed events to source records. Do not expose raw Stripe apply or arbitrary meter-ingest commands to customers.

Uniform errors:400 invalid fields/units;401 authentication;403 disallowed action;404 tenant-hidden resource;409 idempotency mismatch, reservation/entitlement conflict or unsupported transition;412 stale mutable version;402 insufficient approved credits (consistent with existing behavior);422 no enforceable estimate/unsupported model or policy;429 request throttling;503 unavailable dependencies. Return safe code/requestId and retryability; never leak credentials/raw provider payload. Distinguish uncertain provider execution from retriable unstarted work in response/status views. Async job202 doesn't imply paid completion.

## A08 Idempotency, failure recovery and payment boundaries

Idempotency keys namespace tenant+action+source/revision+policy; normalized fingerprint binds meaningful configuration. Same key/same fingerprint returns original result; different fingerprint409. Database uniqueness, not queue job ID, enforces this. Business attempts, outbox delivery attempts, credit transitions, payment objects and invoice lines each have their own key. Reopening/repricing does not silently change a previous accepted charge.

Lease renewal/fencing controls credit terminal transitions; stale workers may append late provider observations as evidence but cannot settle an already settled run. Match their expense to the original attempt. An expired reservation can only be released if execution is proven unstarted or reconciled under approved uncertainty policy; expiry must not cause double release alongside worker finalization. If paid cost cannot be bounded, strict-budget admission returns blocker rather than optimistic zero. Never hold database locks while awaiting providers or require Redis correctness to prevent financial duplication.

Keep existing Stripe signed raw-body verification and allowed return-origin checks. Stripe's HMAC check authenticates the event but does not itself validate Savoir SKU/amount/currency or whether a refund should reclaim credits. Future verified receipt import must preserve full normalized financial evidence and supported lifecycle events, detect unsupported events, and never acknowledge a required financial action as completed merely because normalization ignored it. Current unsupported refund/dispute events have `data:null`; record them as a readiness gap, not processed refund support.

No provider or customer payment API is called from this documentation. Proposed future Stripe calls require provider idempotency keys and reconciliation for timeout outcomes; credit grant occurs only from validated fulfillment, not Checkout creation. Invoice-before-link retry, duplicate event/different event-same-invoice, canceled subscription+late invoice, first-line price ambiguity and async paid status all require fixtures.

## A09 Entitlements and dashboards

Entitlement evaluation consumes existing subscription identity plus immutable approved allowance/access-policy version; separate status/grace policy from balance. Snapshot the policy into operations/quotes/reservations. Decide effective-on-request versus effective-on-execution in D09/D18; no hidden mid-flight weight switch. Current additive allocations remain until an approved migration. If a plan change removes capacity, preserve existing holds/history and surface conflict; do not confiscate credits by default.

Customer wallet dashboard extends `client/components/billing-dashboard.tsx`: persisted category balances/holds, usage period and included units, root-level statements, payment/top-up/portal status, pending/uncertain outcomes, policy version and optional limits. Display credits and money with units/currency, partial cost as partial, manual-action publication as unconfirmed. Transaction receipt is not final grant; missing row is initialization status. Keep internal provider tariffs/costs behind explicit policy, not automatically visible to customers.

Admin dashboard extends existing operator flow: provider/model/tenant/purpose cost and known/unknown amounts, invoice mismatches/age, held reservations/queue age, quota per engine, lifecycle deadlines, missing rates and paid failures. Show operational usage separate from customer revenue/credits. Rate publication, corrections, close/reopen and adjustments require role, reason, idempotency and audit evidence; D24 determines approval separation and thresholds. No irreversible action is triggered merely by viewing data.

## A10 Security and auditability

Reuse owner-context `withTenantClient` with transaction-local tenant/user settings and restricted roles; validate project belongs to that tenant. Enable/FORCE RLS and least-privilege policies on new tenant data; apply restricted security-definer functions only for narrowly validated writes with fixed search_path and grants. Preserve the separate operator connection/capability boundary from `0053_operator_boundary.sql`. Do not grant normal runtime blanket INSERT/UPDATE on credit tables to make a helper work.

Trusted producer derives tenant/project from source run or authenticated membership, validates root ancestry, and handles platform-only grader/canary cost centers separately. Browser-supplied usage/price/tenant metadata cannot authorize financial changes. Private evidence bucket/presigned scoped access, hashes, payload caps, minimal raw metadata retention and redaction; never write provider tokens/secrets into logs/events. Subscription/customer/financial object association checked before applying credits. Define append-only journal permissions/triggers in future DDL; existing comments are insufficient immutability guarantees.

Audit each command, policy/rate publication, correction, import, close/reopen, receipt transition and migration checkpoint with actor/role/reason/source hash/correlation/effective time. Export snapshots include valuation and policy versions, completeness, original currency and reconciliation state so totals can be reproduced after repricing. Access to invoice/raw usage evidence is separately permissioned from aggregate charts.

## A11 Migration and rollback contract

1. Read-only exports/snapshots of balances, held runs, subscriptions, receipts/grants and events under a consistent cutoff; no database access occurred in this task. Reconcile anomalies, ownership and virtual defaults before DDL approval.
2. Add observation tables/RLS/indexes and optional journal columns with nullable legacy fields; no balance conversion/backfill charge. Validate migrations in disposable local fixtures only in a future implementation task. Keep existing writers sole authority; avoid dual debit.
3. Enable capture/shadow rollups progressively with feature flag and durable outbox recovery. Compare Node/Cloudflare parity and source-event coverage; rate estimation may remain partial. Fix model lifecycle dependency only in a separately authorized production change with re-embedding budget.
4. Import only proven legacy evidence as noncharging historical observations and opening checkpoints. Mark unknown portions explicitly. Never run missing historical ledger consumption against current balances or auto-allocate default500 to fix a report.
5. After approved policy/cost/security gates, change one authoritative settlement transaction at a time to write extended journal and projection together. Per-tenant/category cutover epoch+policy prevents old/new consumers both applying a charge. Drain/fence in-flight old jobs and carry holds; reconcile before advancing cohorts.
6. Rollback disables new admission/charging producers, fences/drains workers and preserves observations/receipts/journal. Revert to legacy writer only when compatible units/state and holds are reconciled. Existing new debits/refunds require explicit compensating entries under approved policy; dropping tables or resetting balances is not rollback. If precision/category migration is incompatible, choose forward repair and stop new affected charges until reconciled.

Do not drop audit/history on rollback, replay acknowledged payments to regenerate grants, or restore a stale database snapshot over subsequently paid invoices. Observation-only rollout may pause delivery, but must expose delayed capture/unresolved cost. The original financial record remains available throughout staged migration.

## A12 Draft specification acceptance set

The draft SRS can specify these technical invariants now: no cross-tenant events, no negative/overflow balances, no duplicate financial object grant, no duplicate sample debit, explicit unknown cost, immutable versioned valuation, sum-of-exclusive-child root cost, one invoice expense, shared allowance applied once, no paid replay after ambiguity, source-linked corrections and safe cutover/rollback. Numerical pricing, expiry, refunds, SLA and quality thresholds remain D01–D24. [12 Roadmap](12_IMPLEMENTATION_ROADMAP.md) maps these contracts to gated implementation slices; nothing in this design enables charging today.

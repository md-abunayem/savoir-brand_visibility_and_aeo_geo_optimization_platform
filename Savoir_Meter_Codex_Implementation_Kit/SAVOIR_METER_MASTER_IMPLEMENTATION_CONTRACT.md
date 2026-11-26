# Savoir Meter — Implementation-ready product, finance and admin contract

**Version:** 1.0 | **Date:** 2026-11-23 | **Status:** CONTROLLED DRAFT — not a customer-price or legal approval.  
**Target:** existing Savoir TypeScript/Express, PostgreSQL/Drizzle, Node/BullMQ and/or Cloudflare runtime, Stripe, and AI monitoring platform.  
**Primary upstream evidence:** the v4 competitive pricing model (24 candidate rows), `10_METER_ARCHITECTURE_INPUTS.md`, `05_METERING_CATALOG.md`, `11_OPEN_DECISIONS.md`, `12_IMPLEMENTATION_ROADMAP.md`, and `13_R1_FINANCIAL_EVIDENCE_GAPS.md`.

> **Core instruction:** Implement catalog, server-side financial previews and observation **now**, but do not turn on new customer credit deductions, live Stripe prices or production migrations until the required approval gates are met. Keep currently running financial settlement authoritative. If source code differs from a document, report the discrepancy and stop risky changes.

## A. Source precedence and decisions

1. **Current source/SQL and deployed evidence** determine implemented behavior, not proposed Markdown.
2. **v4 PDF + CSV** determine candidate price points and quota seed inputs; import exactly 24 rows (13 brand, 11 agency). Treat base/stress costs as *illustrative examples*, not provider invoices or enduring cost truth.
3. **`10_METER_ARCHITECTURE_INPUTS.md`** determines the *proposed* data, lifecycle, API, idempotency and reconciliation design. Existing `monitoring_credits` / `savoir_monitoring_finish` remain the live credit authority until approved migration.
4. **`05_METERING_CATALOG.md`, `07_COST_RISKS_AND_GAPS.md`, `09_DOCUMENTATION_VALIDATION.md`, `13_R1_FINANCIAL_EVIDENCE_GAPS.md`** define measurement and safety gaps.
5. **`11_OPEN_DECISIONS.md` (D01–D24)** marks unsigned product, Finance and legal policies. This addendum supplies *implementation defaults for draft/shadow environments only*, not resolution of those decisions.
6. The U.S. formation **is planned, not completed**; Stripe merchant and tax status must not be inferred.

**Required authoring constraints:** use exact historical model IDs/rate effective dates; no guessed live API access; no unsupported consumer-surface equivalence claims; no invisible zero-cost fallbacks; no 'guaranteed profit' claims. Document every implemented vs proposed vs gated feature in the catalog.

## B. Seed the complete catalog without switching live subscriptions

- Create **24 candidate plan versions** from `V4_ALL_24_PRICING_CANDIDATES.csv`, with `segment=individual_brand|agency_company` and unique stable slug. Distinguish `$49 Brand` from `$49 Agency` by segment; do not key solely on price.
- Import *exact* `price`, `cycles`, `monitoring_credits`, `crawl_pages`, `studio_documents`, `grader_scans`, `explicit_reviews`, `brands`, `seats`, `allocated_infra` and original base/stress calculation assumptions and reference hashes.
- Free is an acquisition trial, **$5 Individual Brand is a one-time evaluation pass**, not a recurring monthly subscription. All remaining priced variants are candidate monthly plans. Additional `enterprise_custom` may be modeled as a quote-only family, not a 25th priced plan.
- Seed all with `status=draft`, `public_visibility=false`, `stripe_price_id=null`, `customer_charge_enabled=false`; preserve existing Starter/Growth/Enterprise Stripe mappings untouched.
- Public menu may later show *only* selected variants (proposed Brand Free/$9/$29/$49/$149, Agency $99/$299/$599, plus quote), but **all 24 must be available in admin** for comparison and promotion.
- Price/allowance changes create **new immutable plan versions**. Never silently reprice existing subscribers or modify historical statements. Historical versions remain queryable after archive.

### Candidate Individual Brand entries (source: v4 CSV)

| Tier / price | Billing intent | 4-engine cycles | Credits | Crawl pages | Studio docs | Grader / reviews | Brands / seats | Modeled provider+infra cost | Stripe est. | Base contribution / margin | Stress contribution / margin |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Free | Free acquisition | 2 | 72 | 10 | 0 | 0 / 0 | 1 / 1 | $0.45 | $0.00 | — / 0.0% | — / 0.0% |
| $5 | One-time pass | 8 | 288 | 10 | 0 | 0 / 0 | 1 / 1 | $0.76 | $0.48 | $3.76 / 75.1% | $3.34 / 66.8% |
| $9 | Monthly candidate | 26 | 936 | 25 | 0 | 0 / 0 | 1 / 1 | $1.70 | $0.62 | $6.68 / 74.2% | $5.65 / 62.7% |
| $19 | Monthly candidate | 72 | 2,592 | 60 | 1 | 0 / 0 | 1 / 1 | $4.12 | $0.98 | $13.89 / 73.1% | $11.25 / 59.2% |
| $29 | Monthly candidate | 125 | 4,500 | 100 | 2 | 0 / 1 | 1 / 1 | $6.55 | $1.34 | $21.10 / 72.8% | $16.70 / 57.6% |
| $39 | Monthly candidate | 175 | 6,300 | 200 | 3 | 0 / 2 | 1 / 1 | $9.33 | $1.70 | $27.97 / 71.7% | $21.63 / 55.5% |
| $49 | Monthly candidate | 195 | 7,020 | 300 | 5 | 1 / 3 | 1 / 1 | $12.05 | $2.06 | $34.89 / 71.2% | $26.50 / 54.1% |
| $69 | Monthly candidate | 290 | 10,440 | 500 | 7 | 1 / 5 | 1 / 2 | $17.21 | $2.78 | $49.01 / 71.0% | $36.94 / 53.5% |
| $99 | Monthly candidate | 435 | 15,660 | 800 | 10 | 2 / 8 | 2 / 3 | $25.79 | $3.86 | $69.34 / 70.0% | $50.95 / 51.5% |
| $149 | Monthly candidate | 655 | 23,580 | 1,300 | 18 | 3 / 12 | 3 / 4 | $39.02 | $5.66 | $104.32 / 70.0% | $76.29 / 51.2% |
| $199 | Monthly candidate | 840 | 30,240 | 2,000 | 27 | 4 / 18 | 4 / 5 | $52.15 | $7.46 | $139.39 / 70.0% | $101.78 / 51.1% |
| $249 | Monthly candidate | 1,000 | 36,000 | 3,000 | 40 | 6 / 25 | 5 / 6 | $65.23 | $9.26 | $174.51 / 70.1% | $126.53 / 50.8% |
| $349 | Monthly candidate | 1,380 | 49,680 | 4,500 | 65 | 8 / 40 | 6 / 8 | $91.77 | $12.86 | $244.36 / 70.0% | $176.43 / 50.6% |

### Candidate Agencies / Companies entries (source: v4 CSV)

| Tier / price | Billing intent | 4-engine cycles | Credits | Crawl pages | Studio docs | Grader / reviews | Brands / seats | Modeled provider+infra cost | Stripe est. | Base contribution / margin | Stress contribution / margin |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| $49 | Monthly candidate | 150 | 5,400 | 100 | 1 | 2 / 0 | 2 / 2 | $11.23 | $2.06 | $35.70 / 72.9% | $28.31 / 57.8% |
| $99 | Monthly candidate | 300 | 10,800 | 300 | 3 | 3 / 2 | 3 / 3 | $21.13 | $3.86 | $74.01 / 74.8% | $59.93 / 60.5% |
| $149 | Monthly candidate | 530 | 19,080 | 500 | 6 | 4 / 4 | 5 / 4 | $33.99 | $5.66 | $109.35 / 73.4% | $86.41 / 58.0% |
| $199 | Monthly candidate | 740 | 26,640 | 750 | 9 | 6 / 6 | 7 / 5 | $47.00 | $7.46 | $144.54 / 72.6% | $112.38 / 56.5% |
| $299 | Monthly candidate | 1,140 | 41,040 | 1,200 | 15 | 8 / 10 | 10 / 7 | $71.67 | $11.06 | $216.26 / 72.3% | $167.43 / 56.0% |
| $399 | Monthly candidate | 1,500 | 54,000 | 1,800 | 22 | 12 / 15 | 15 / 8 | $97.91 | $14.66 | $286.43 / 71.8% | $219.57 / 55.0% |
| $499 | Monthly candidate | 1,850 | 66,600 | 2,500 | 30 | 16 / 22 | 20 / 10 | $123.19 | $18.26 | $357.55 / 71.7% | $272.90 / 54.7% |
| $599 | Monthly candidate | 2,190 | 78,840 | 3,300 | 40 | 20 / 30 | 25 / 12 | $148.56 | $21.86 | $428.58 / 71.5% | $325.94 / 54.4% |
| $799 | Monthly candidate | 2,860 | 102,960 | 5,000 | 60 | 30 / 45 | 40 / 20 | $202.65 | $29.06 | $567.29 / 71.0% | $426.46 / 53.4% |
| $999 | Monthly candidate | 3,450 | 124,200 | 7,000 | 85 | 40 / 60 | 60 / 25 | $253.00 | $36.26 | $709.73 / 71.0% | $532.54 / 53.3% |
| $1,499 | Monthly candidate | 5,300 | 190,800 | 10,000 | 125 | 60 / 90 | 100 / 40 | $374.56 | $54.26 | $1,070.18 / 71.4% | $805.70 / 53.7% |

**Important:** `monitoring_credits` in the v4 file is a **future weighted customer allowance**, not a claim of balances in the current `monitoring_credits` table. It equals `four_engine_cycles × 36` for the model mixture assumed in v4. Do **not** seed it directly as spendable live legacy credit.

### Draft add-on/top-up candidates

| Candidate | Price | Illustrative 4-engine cycles | Weighted monitoring credits |
|---|---:|---:|---:|
| Small boost | $5 | 30 | 1,080 |
| Growth boost | $15 | 105 | 3,780 |
| Plus pack | $39 | 300 | 10,800 |
| Agency pack | $99 | 850 | 30,600 |
| Volume pack | $249 | 2,000 | 72,000 |

All top-ups are drafts; pricing, payment verification, refunds, rollover, purchase limit and whether purchased vs subscription credits share spend order are OPEN (D01, D06–D08, D22). No automatic recharge at launch.

## C. Canonical credit definitions and charging rules

**Units are not interchangeable:**

- `provider_cost_usd`: actual or estimated Savoir expense, high-precision financial units.
- `provider_usage`: tokens, search actions, Serper requests, DataForSEO tasks, Firecrawl credits, etc.
- `customer_monitoring_credit`: proposed commercial allowance unit, versioned; **not dollars**, not provider API keys, not vendor credit units.
- `customer_feature_quota`: independent per-period allowances for crawled pages, Studio docs, grader scans and explicit reviews (can be one entitlement bucket each).
- `operation`: one root customer action; its child API calls are *internal cost*, not multiple customer debits.

**Proposed credits for one collected observation** (subject to approval and real-cost measurement):

| Engine / collection mode | Weight | Representative direct provider cost (USD) |
|---|---:|---:|
| OpenAI GPT-6 Luna, 1 paid web-search action | 12 | 0.010450 |
| Gemini 3.8 Flash, 1 paid grounding query | 20 | 0.017375 |
| Google AI Overview, Serper search | 2 | 0.001000 |
| Google AI Mode, DataForSEO Standard task | 2 | 0.001200 |
| 4-engine complete cycle | **36** | **0.030025** |

Represent estimates as versioned quotes with `provider_rate_version`, `policy_version`, `plan_version`, `engine_mix`, `tool_limits`, `locale` and expiry. Multi-engine composite action reserves the sum of the enabled engine weights; one engine omitted = no credit charge or fake observation for it. Actual API-monitoring collection is not a certified observation of consumer ChatGPT or Gemini UI; label collection method.

**Existing current-state rule to preserve:** SQL monitoring enqueue reserves one legacy monitoring credit per run; success/refusal commits it; failed/uncertain releases it. New weighted units are **NOT** equivalent to that SQL unit. Do not run weighted settlement and legacy settlement simultaneously. Design and simulate an audited cutover using D01/D02/D16/D19; require Finance approval and proof of no double deduction. No automatic backfill or conversion of existing balances.

**Proposed acceptance rules for future product review:**
- New submitted command: validate auth, tenant, plan version, known prices, available budget, rate/capacity/quality limits; show exact or explicitly bounded quote; accept only under authorization.
- Reserve usage/credits atomically in the *approved* single authoritative path before expensive work; one customer operation/root id and one charge identity per policy unit.
- On terminal accepted result, settle exactly once; internal retries and nested tools only increase provider COGS, not customer billable units unless explicitly offered as another approved paid action.
- On failed/uncertain result: **do not invent a charge**. Preserve provider expense as `partial|unknown|reconciled`; use existing legacy release rules until a signed policy decides new outcomes.
- On refusal/no-overview, partial crawl, regenerated content, cache re-use, additional localizations, explicit reviews and publication rechecks: document versions and quote semantics before charge activation (D02/D03/D04/D14/D15).
- Rollovers, expiration, refund-to-credits, cash refund, proration, top-up ordering, expired reserved lots and grace periods are **OPEN**; expose configurable policy fields in admin as drafts only.
- One successful Stripe financial object grants only once. Customer charge events, provider charges, invoice receipts and grants are distinct event types.

## D. Admin Panel — functional specification

### D1. Navigation and access

Proposed admin navigation:
`Pricing Overview` → `Plans` → `Plan Editor & Cost Simulator` → `Features & Entitlements` → `Monitoring Credits & Top-ups` → `Provider Rate Cards` → `Usage & Margin` → `Payments & Subscriptions` → `Reconciliation` → `Audit Log` → `Settings & Approvals`.

Role boundaries (map to actual existing operator auth/RBAC; do not invent unauthenticated superuser APIs):

- `catalog_editor`: create/edit/clone **drafts**, change proposed feature access.
- `finance_approver`: inspect complete cost evidence, approve tariffs, target margins, cost overrides, financial policy.
- `billing_operator`: manage Stripe mapping/sandbox sync and approved transition operations.
- `platform_admin`: schedule approved publication and archive; critical actions require explicit reason and ideally second approver.
- `support_reader`: read redacted tenant subscription/usage, never change charges, private vendor costs, or provider keys.

All authorizations are enforced server-side with tenant/project isolation and operator audit events. UI visibility is not authorization. Never expose provider API keys or unrestricted raw tenant evidence in admin tables.

### D2. Plans list

Filter/search by segment, price, draft/review/approved/published/archived state, payment cadence, feature completeness, cost-confidence status, effective date, Stripe sync, profitability status, and plan version. Show: plan code, name, public price, current/next version, active subscribers, engine/feature quotas, cost baseline/stress, payment fee, estimated margin, unpriced-cost warning, capacity warning, last editor, and approval status.

Required actions: **Create**, **View**, **Edit draft**, **Clone**, **Compare versions**, **Publish approved**, **Schedule**, **Unpublish for new sales**, **Archive**, **Delete never-referenced draft**, **Export**, **View subscribers**, **Audit history**. **Hard-delete must be prohibited** for any plan version referenced by a subscription, price quote, payment, ledger, entitlements or invoice; archive instead. Published price/allowance edits always create a successor version; do not mutate past versions in place.

### D3. Plan Editor and live financial preview

Sections in editable UI:

1. Identity: segment, display label, slug, descriptions, badges, audience, monthly/onetime/custom status, currency, effective timezone, draft/public state.
2. Price/payment: USD price, cadence, future annual proposal if approved, coupon/discount controls, Stripe SKU linkage (empty until verified), tax treatment (TBD), transaction fee scenario.
3. Volume: four-engine cycle benchmark, **editable per-engine response counts** (avoid impossible equal-cycle assumption where mixes differ), sampling frequency, locale multipliers and monthly caps.
4. Feature access: implementation status, on/off, project/brand limits, seats, permitted roles, crawl pages, Studio docs and word/token max, reviews, grader scans, reporting, APIs/integrations, retention/exports, support levels.
5. Cost assumptions: provider/model/tool rates with effective dates, input/output/cache/think/search quantities, retry distributions, Firecrawl credits and pack utilization, DataForSEO Standard/Live, Stripe fee tier and fixed fee, infrastructure allocation, storage, support provision, confidence/source status.
6. Guardrails: target margin, min stress margin, provider USD ceilings, per-engine/global capacity, monthly plan spend, feature-level budget, alert thresholds and exceptions.
7. Preview: real-time per-feature and per-engine cost, known subtotal, missing items, baseline/stress, Stripe, fixed cost allocation, expected gross contribution, effective fee %, recommended minimum monthly price **only when total cost is complete**, and warnings.
8. Approval: product/Finance reviewers, decision IDs, reason, proposed activation/effective date, published customer terms, diff vs current version.

**Preview must use one server-side canonical calculation engine** for UI, API validation, billing quotes and admin exports; never trust a browser-submitted cost or margin. Debounce cost requests, use typed schema validation and record rate version. Show both `modeled_cost` and `actual_reconciled_cost` separately. For partially unpriced operations, show `known_cost_floor`, `unpriced_components[]`, `total_cost=null`, `approved_min_price=null`, and a red/neutral 'unverified' warning rather than displaying a false zero. Finance can save drafts with incomplete costs; **publishing NEW charging rules must be blocked until policy, evidence and capacity gates are signed**.

**Admin plan pricing example:** set the Brand $49 plan to 195 cycles, 300 crawl pages, five Studio docs, one grader, three reviews, $3 monthly infra. Model baseline:

`195×0.03603 + 300×0.0025 + 5×0.08 + 1×0.75 + 3×0.04 + 3 = $12.04585` before Stripe.  
`Stripe_estimate = 0.036×49 + 0.30 = $2.064`.  
`Modeled_contribution = 49 − 12.04585 − 2.064 = $34.89015` (~71.20%).  
Stress cost excl Stripe = `$20.4389625`; stress contribution = `$26.4970375` (~54.08%).

**Dynamic model formula:** `C = Σengine(actual planned calls × effective provider/attempt/tool rate) + crawl + content + grader + reviews + attributable infrastructure + fee categories not included elsewhere`. Apply packed-vendor free allowances **once at provider-account scope**, not per tenant; use FIFO/other attribution policy only after approval. The v4 `cycles × 0.03603` is a seed benchmark only, not a general formula for all engine mixes. `Stripe(P)=r×P+b` for the actual relevant bill (not each operation). `contribution=P−C−Stripe(P)`. `modeled margin=contribution/P` if P>0. If C is complete and billing fee rate r and fixed fee b are known, target margin g requires `P_min=(C+b)/(1−g−r)` when denominator positive. Report it as a modeled lower bound subject to complete inputs, not as guaranteed financial safety. Show COGS vs operating overhead separately.

**Stress and feasibility gates:** configurable Finance-defined target baseline and stress margin; show warnings below targets, prohibit active sale where hard capacity/budget/required feature readiness is false, unpriced critical dependency exists, or Stripe currency/SKU is unverified. Allow explicit, audited exception workflow only where Legal/Finance approves and hard risk is truly bounded. **No admin input can guarantee no loss:** operational limits, invoices and reconciliations are required.

### D4. Provider Rates & Cost Intelligence

Rate cards by vendor, endpoint, model/version, processing tier, currency, per-unit input/output/cache, search, crawl, fixed costs, effective from/to, source URL, verified status, account discounts and quote context. Support testing **alternative model mix** and automatic cost comparison (e.g. Luna vs GPT-5.4 mini) without silently changing target model used for monitoring. Store evidence/raw billing privately. Missing price != zero. Rate editing creates append-only effective-dated versions with approval.

### D5. Admin Finance & Operations

- Revenue, estimated vs reconciled expenses, per-plan contribution, cohort and customer profitability; separate payments fees and fixed payroll/overhead.
- Real actual provider cost by engine and model, tool actions, retries, failed attempts, latency, completion, quota and rate drift.
- Stripe reconciled invoice/settled payments, disputes, refunds; customer grants; monthly liabilities for purchased credits only once evidenced.
- Statements, reconciliation exceptions, stale data, underfunded plans, low-margin plan alert, credit refill requests, payment failures.
- Capacity dashboard (current checked-in per-engine shared 100/day default) with feasibility preview across **ALL** subscribed plans, not isolated plan allowance.
- Safe export and audit log for all admin actions, with before/after diff, source cost evidence and version rollback plan.

## E. Customer panel — functional specification

Public pricing page: switch `Individual Brands / Agencies & Companies`, optional monthly/annual toggle **only if approved**, three-to-four curated price cards per segment, precise quotas (total monitoring credits plus example four-engine cycle equivalent), included features vs gated/coming-soon labels, billing currency/tax/renewal/terms, comparison, FAQ, engine explanation. Do not expose unimplemented feature as ready.

Authenticated pages:
- **Plan & billing:** active plan, next invoice/renewal, real entitlement/version, available plans, plan upgrade/downgrade rules (once approved), cancellation, billing portal and receipts.
- **Credits & usage:** spendable/reserved/used monitoring credits, paid vs promotional lots if implemented, engine-specific consumption, period reset/expiry policy, daily/global rate caps, history downloadable and project breakdown.
- **Before a job:** estimated credits, engine model/version and number of observations, applicable locale/sample multipliers, budget/remaining balance, quote expiry, explicit confirm; show if cost remains uncertain.
- **My workspaces:** project/brand/seat allowances, per-client pooling for agencies, invited seats, role boundaries and scoped reporting.
- **Top-up store:** approved packs, taxes and fees disclosed, verified Stripe checkout, purchase history, no grant before settled payment; no automatic recharge by default.
- **Alerts:** low credits, near limit, delayed monitoring due to global capacity, failed payments, unusual cost, and unsupported feature/migration notices.

Customer must not see internal provider profit margins by default; show commercial credits, fair-use explanations and service evidence. Accessibility: responsive layouts, keyboard-friendly inputs, screen-reader labels, color+text statuses, clear error states and accessible charts/tables.

## F. Data architecture, API contracts and financial invariants

**Reuse rather than replace:** `tenant_subscriptions`, `monitoring_credits`, `monitoring_runs`, `monitoring_events`, `crawl_credits`, `credit_ledger_entries`, `billing_webhook_events`, `billing_credit_grants`, `savoir_monitoring_enqueue/finish`, operator adjustment and existing Stripe fulfillment. Audit active call sites and table definitions before adding migrations. Add candidate `plan_family`, `plan_version`, `plan_feature_entitlement`, `provider_rate_card`, `rate_version`, `plan_cost_simulation`, `plan_approval`, `meter_attempt`, `meter_usage_event`, `cost_valuation`, `cost_reconciliation`, `quote`, `shadow_customer_usage` **only if no equivalent exists**. Names are proposed, not DDL.

Suggested versioned REST resources (adapt to existing endpoints and auth):

| Path | Methods | Result / risk |
|---|---|---|
| `/api/v1/admin/meter/plans` | GET, POST | List/create **draft** families; server RBAC |
| `/api/v1/admin/meter/plans/:id` | GET, PATCH, DELETE | PATCH creates version; DELETE only unused draft else 409 with archive suggestion |
| `/api/v1/admin/meter/plans/:id/versions` | GET, POST | Diff/history/clone; no mutation of active version |
| `/api/v1/admin/meter/plans/:id/simulate` | POST | Canonical baseline/stress per-engine and per-feature preview; no charge |
| `/api/v1/admin/meter/plans/:id/approval` | POST | Product/Finance approvals, separate reason, audited |
| `/api/v1/admin/meter/plans/:id/publish` | POST | Approved, supported, effective-dated only; blocked by hard gates |
| `/api/v1/admin/meter/rates` | GET, POST | Versioned provider rates and evidence |
| `/api/v1/admin/meter/finance` | GET | Redacted cost/profit/uncertainty and reconciliation panels |
| `/api/v1/meter/catalog` | GET | Only public active plans; no draft or internal model costs |
| `/api/v1/meter/me/entitlements` | GET | Current effective plan, quotas and feature access |
| `/api/v1/meter/me/usage` | GET | Tenant-authorized spendable/reserved/used/history |
| `/api/v1/meter/quotes` | POST | No-cost customer quote snapshot and job budget feasibility |
| `/api/v1/meter/topups` | GET | Approved publicly sellable packs |
| `/api/v1/meter/checkout` | POST | Only approved Stripe SKUs; payment verified by webhook |

Money should use decimal (`NUMERIC` or integer minor units) and safe string encoding over JSON, never float ledger writes. Enforce per-event idempotency and unique Stripe financial-object/category grant; do not rely on event ID alone. Keep missing tariff and uncertain provider usage as null with provenance. Root provider expenses roll up by **unique leaf attempt/resource** so child replays are not new customer charges. Use database transactions for state and outbox; do **not** hold a wallet database transaction open during HTTP provider calls. Tenant RLS and administrative audit trails are mandatory.

**Deletion & audit:** DRAFT not referenced → physically delete under explicit administrator action and log it. PUBLISHED/REFERENCED → archive or mark unavailable to new checkout; retain snapshots, finance logs, references, and Stripe Price history for invoices/disputes. Refund/credit correction uses compensating audited transaction, not ledger row edit.

## G. Minimum product/security/reliability acceptance tests

1. Exactly 24 distinct catalog candidates imported from CSV; 13 Brand, 11 Agency. Free and $5 intended cadence correct, all imported draft/unpublished, no current customer entitlements changed.
2. All existing live monitoring SQL reservation/release/settlement tests remain unchanged; a shadow event cannot deduct customer credits.
3. Plan simulation matches v4 Brand $49 (`$12.04585`, `$2.064`, `$34.89015`) and Agency $299 (`$71.6742`, `$11.064`, `$216.2618`) under stored assumptions using decimal arithmetic.
4. Changing model, engine, search quota, volume, crawler pages, Studio quota, grader, fee, country or infra changes quote; unknown critical tariff yields null total and blocked publish.
5. Admin editor cannot use customer session to mutate admin plans; cross-tenant customer access is denied; confidential finance data redacted.
6. Duplicate requests/webhooks and queue retries do not duplicate grants, charges, usage, or settlement.
7. Published plan referenced by subscription cannot be hard-deleted; archive preserves invoice/subscription history; edits create successor version.
8. New plan publication requires readiness, approvals, effective price/currency, Stripe mappings when payable, and feasible shared engine capacities; a rejected publication has no effect on existing subscriptions.
9. Simulate duplicate receipt, late paid invoice, proration, canceled plans, failed/uncertain provider expense, exhausted credits, rejected model and retired embedding dependency.
10. All 24 admin candidates can be rendered without exposing drafts on public pricing page; public list is curated only after explicit publication.
11. User sees commercial credit changes and quota/engines; internal COGS and sensitive vendor data remain admin-only.
12. Typecheck/lint/tests pass for the actual runtime(s), migration up/down passes in disposable DB, and no paid calls/production migrations/deploy occur without authorization.

## H. Start/stop criteria and release sequence

- **Stage 0:** ingest documentation, inspect repo, create gap report; no code mutation.
- **Stage 1:** additive schema, versioned draft catalog and exact 24-row seed; no new charging.
- **Stage 2:** rate catalog, decimal cost engine, baseline/stress simulator, administrative approval and feasibility checks; no new charging.
- **Stage 3:** provider and resource cost observation in shadow mode; invoice matching and missing/unknown expense flags.
- **Stage 4:** admin pricing manager and customer read-only pricing/usage/quote UIs; draft/admin separation.
- **Stage 5:** Stripe sandbox catalog/fulfillment additions and customer checkout behind flags; no live payments until merchant/legal approvals.
- **Stage 6:** measured costs + approved credit-policy migration design, concurrent reservation tests, reconciled backfill cutover plan; never auto-migrate live balances.
- **Stage 7:** phased deployment/Finance review and explicit new-charge go-live gate. Existing paid customers remain on old entitlement snapshot unless migration signed.

### Required product/Finance decisions before NEW charges

Resolve `D01–D24` as relevant, especially: D01/D16 credit weight/conversion, D02/D03 outcomes/partial pages, D05 entitlements, D06 expiry/rollover, D07 top-up and auto recharge, D08 refunds, D09 proration, D10 exact budgets, D12/D13 fees/tax/currencies, D18 plan-state gating, D19 ledger migration, D23 global capacity, D24 admin overrides. Read-only R1 evidence `E00–E14` is not yet signed. Do not represent a proposed policy as approved merely because a database column exists.

**No profit guarantee:** the v4 margin values are best-effort hypothetical unit economics, not production observation. A Finance signoff requires provider invoice reconciliation, payment settlement, capacity, support overhead and retention/acquisition costs where relevant.

## I. Implementation deliverables / required return from Codex

After each stage, return: changed files, migrations, seeded counts, scenario math traces, test results, feature-flag defaults, security/RBAC changes, existing-billing preservation proof, current limitations, unresolved decision IDs and explicit instructions for the next approved stage. STOP; do not proceed to later stage automatically or deploy.

# Commercial decision register

All 24 defaults are **PROPOSED**. No owner signatures were supplied. Current behavior combines the pricing audit with subsequent Meter development. Each acceptance case is a future release gate. Every case also requires tenant authorization, purpose-limited access and an immutable record of the approved version.

## D01 Credit unit and precision / Product + Finance

**PROPOSED.** Whole weighted units in separate cohorts.

| Review item | Decision basis |
|---|---|
| Current behavior | Monitoring currently 1 integer credit/succeeded or refused run; crawl comments say 1/page but execution is not wired |
| Alternatives and scope | Preserve category units; introduce model/feature weights; or separately priced allowances. Decide integer microcredits versus rational quantity; never mix USD with credits. Weight changes affect every reservation/statement |
| Benefit, cost and customer trade-off | Avoids rounding; fractional weights offer finer pricing but complicate holds. |
| Evidence required | Measured cost by model/tool/attempt and accepted result, user comprehension and approved weights/version. Blocks new charging rules; does not block shadow usage |
| Security and compliance | Scope each hold to tenant, lot and denomination. Never value a legacy balance in dollars. |
| Dependencies | D16,D19 |
| Acceptance and control | Reject cross-denomination funding; 36 per complete cycle. |

## D02 Billable completion / Product

**PROPOSED.** Accept documented useful observations; release refusals.

| Review item | Decision basis |
|---|---|
| Current behavior | SQL success/refusal commits; uncertainty/failure releases; Serper no-overview can succeed |
| Alternatives and scope | Define refusal, no overview, unusable/low-quality answer, schema rejection and failed fact-check outcomes separately. Decide whether accepted evidence or provider success is the criterion |
| Benefit, cost and customer trade-off | Customers avoid unusable-answer charges; platform absorbs their cost. |
| Evidence required | Outcome fixtures, quality rubric and cost per useful result. Blocks customer debit policy changes |
| Security and compliance | Store acceptance evidence privately; expose only outcome and run reference. |
| Dependencies | D01,D15 |
| Acceptance and control | Reject malformed evidence; accepted absent Overview commits once. |

## D03 Partial work / Product + Finance

**PROPOSED.** Charge only accepted children.

| Review item | Decision basis |
|---|---|
| Current behavior | Audit can be partial with attempted/fetched/scored/duplicate exclusions; QA can pay for early batches before import fails |
| Alternatives and scope | Debit accepted unique pages/questions, reserve a fixed feature pack with partial refund, or bundle partial failures. Avoid audit+page and batch+question double charges |
| Benefit, cost and customer trade-off | Full-pack fee is simpler but overcharges partial work. |
| Evidence required | Partial/duplicate/late-failure fixtures and user statement examples. Blocks crawl/QA charging |
| Security and compliance | Bind page or child identity to the parent and tenant. Redact URLs from exported financial evidence. |
| Dependencies | D02,D05 |
| Acceptance and control | Duplicate page or failed child adds zero; batch equals accepted sum. |

## D04 Retry and uncertain expense / Finance + Engineering

**PROPOSED.** Absorb internal retries.

| Review item | Decision basis |
|---|---|
| Current behavior | Monitoring retry <=4 durable attempts; uncertain outcome releases credits, provider may still bill |
| Alternatives and scope | Absorb internal retries, cap included retries or explicit user-authorized paid rerun. Define uncertainty hold/release deadline and reconciliation escalation; never blindly replay |
| Benefit, cost and customer trade-off | Paid reruns recover cost but need fresh customer authorization. |
| Evidence required | Provider billing evidence, incident/retry distributions, required no-auto-replay semantics. Blocks uncertainty/retry price policy |
| Security and compliance | Restrict recovery to the active lease. Never disclose private receipts to customers. |
| Dependencies | D02,D10 |
| Acceptance and control | Four attempts use one hold; uncertain expiry releases once. |

## D05 Subscription allowances and scope / Product

**PROPOSED.** Cap by immutable version and tenant.

| Review item | Decision basis |
|---|---|
| Current behavior | Starter/Growth/Enterprise constants and additive invoice grants exist; prompt limits are constants, not proven uniform enforcement |
| Alternatives and scope | Define projects/seats/prompts/context tuples/samples/cadence/content/reviews/storage/export allowances; tenant pooling versus project allocation; Free/Agency are new policies |
| Benefit, cost and customer trade-off | Per-project independent quotas simplify isolation but strand agency capacity. |
| Evidence required | Cohort and saturation costs, capacity simulation, existing plan promises. Blocks commercial plan rollout |
| Security and compliance | Enforce quotas on the server and project membership on every client workspace. |
| Dependencies | D10,D23 |
| Acceptance and control | Parallel clients cannot exceed shared units or seats. |

## D06 Expiration and rollover / Finance + Product

**PROPOSED.** Expire prospective recurring lots, no rollover.

| Review item | Decision basis |
|---|---|
| Current behavior | No credit-lot expiry/reset routine found; balances accumulate. Legacy sources/expiry cannot be reconstructed exactly from general ledger |
| Alternatives and scope | No expiry, capped rollover, time-limited plan credits and/or distinct purchased-credit lots. Define timezone, grace, spend order and treatment of reserved expiring credits |
| Benefit, cost and customer trade-off | Unlimited carry improves flexibility but increases outstanding service obligation. |
| Evidence required | Customer terms, lot provenance/accounting review, boundary fixtures. Blocks expiry/rollover implementation; do not backdate expiry |
| Security and compliance | Preserve immutable grant provenance and reviewed customer terms through expiry. |
| Dependencies | D19,D22 |
| Acceptance and control | Held-at-expiry release cannot resurrect spendable units. |

## D07 Top-up/recharge / Product + Payments

**PROPOSED.** Manual packs only; defer recharge.

| Review item | Decision basis |
|---|---|
| Current behavior | Manual $50/1,000 monitoring-credit Checkout; no automatic recharge |
| Alternatives and scope | Keep manual packs, configurable packs or opt-in recharge threshold/limit. Define consent, off-session payment, max frequency, decline behavior, charge idempotency and credit grant timing |
| Benefit, cost and customer trade-off | Automation reduces interruptions but risks repeated off-session charges. |
| Evidence required | Merchant supported payment contract, abuse and duplicate-payment tests. Blocks auto-recharge; current behavior unchanged |
| Security and compliance | Require explicit revocable consent and signed payment evidence. |
| Dependencies | D08,D18 |
| Acceptance and control | Unpaid checkout grants zero; duplicate success grants once. |

## D08 Refunds and disputes / Finance + Payments

**PROPOSED.** Review cash refunds separately from service corrections.

| Review item | Decision basis |
|---|---|
| Current behavior | `refund` is a ledger type; no Stripe refund endpoint or refund/dispute event normalization. Operator adjustment is not a cash refund |
| Alternatives and scope | Distinguish service credit refund, unused prepaid refund, subscription refund, Stripe refund/reversal and dispute liability. Decide partial refunds, consumed credits, negative/debt handling, taxes and expired credits |
| Benefit, cost and customer trade-off | Blanket instant refunds reduce friction but expose consumed value. |
| Evidence required | Payment/refund accounting and customer terms; partial/refund-reversal/dispute fixtures. Blocks automated financial reversal |
| Security and compliance | Separate cash reimbursement, credit reversal and operator authority; retain original references. |
| Dependencies | D07,D22,D24 |
| Acceptance and control | Repeated partial reversals never exceed original grant or payment. |

## D09 Upgrades/downgrades / Product + Payments

**PROPOSED.** Next-period plan changes.

| Review item | Decision basis |
|---|---|
| Current behavior | Existing subscription routes users to portal; only create/cycle invoice reasons grant full allowance, not subscription_update/proration invoices |
| Alternatives and scope | Immediate or next-period entitlements; incremental grant versus replacement; proration, refunds, existing reservations and old lots; downgrade when usage exceeds new allowance |
| Benefit, cost and customer trade-off | Immediate prorated changes improve access but require incremental grant math. |
| Evidence required | Real merchant portal/price configuration exports, invoice reason/line fixtures, approved transition examples. Blocks plan-change automation |
| Security and compliance | Authenticate subscription owner and validate tenant, product, currency and effective date. |
| Dependencies | D05,D18 |
| Acceptance and control | Update invoice does not grant an entire second allowance. |

## D10 Spend limits/reservations / Finance + Engineering

**PROPOSED.** Reject over-budget batches atomically.

| Review item | Decision basis |
|---|---|
| Current behavior | Credit holds exist only for monitoring; output/model-price limits do not bound total USD |
| Alternatives and scope | Decide tenant/project/platform/provider caps, period/timezone, estimates versus strict bounds, concurrency ownership, low-balance behavior and unknown-cost admission |
| Benefit, cost and customer trade-off | Soft warnings improve throughput but expose unbounded vendor cost. |
| Evidence required | Validated provider input/tool ceilings, conservative envelopes, quota/rate-limit data and race tests. Strict policy must decline unbounded exposure; that rule is a technical requirement, not an approved commercial amount |
| Security and compliance | Serialize admission under a tenant lock. Prevent budget bypass through parallel workspaces. |
| Dependencies | D01,D23 |
| Acceptance and control | Parallel last-unit requests admit at most one. |

## D11 Reconciliation/accounting close / Finance

**PROPOSED.** Daily reconciliation; Finance signs monthly close.

| Review item | Decision basis |
|---|---|
| Current behavior | Stage 3 supports shadow receipts, effective-date valuation and manual invoice reconciliation. Formal accounting close is outstanding. |
| Alternatives and scope | Daily versus more frequent ingest, period close/reopen, late invoice corrections, mismatch thresholds, evidence retention and write-off approval. Unknown expense stays visible |
| Benefit, cost and customer trade-off | Real-time close is faster but vulnerable to late invoices. |
| Evidence required | Account usage export capabilities, invoice SKU samples, expected lag and Finance-approved close controls. Blocks reconciled COGS claim |
| Security and compliance | Restrict period reopen to independent Finance review and preserve original evidence. |
| Dependencies | D12,D21 |
| Acceptance and control | Late line appends correction with original currency and period. |

## D12 Payment fees / Finance + Payments

**PROPOSED.** Allocate contracted fees once per settled payment.

| Review item | Decision basis |
|---|---|
| Current behavior | Public 2.9%+$.30 is only a US example; no actual merchant contract read |
| Alternatives and scope | Decide fee allocation, recurring Billing fees, disputes/FX/refund costs and whether absorbed. Fixed fee once per payment, not each operation |
| Benefit, cost and customer trade-off | Flat blended fee simplifies previews but hides payment mix. |
| Evidence required | Merchant fees/settlement exports and accounting definition of gross margin. Blocks final margins |
| Security and compliance | Limit merchant settlement exports to Finance and authorized payment staff. |
| Dependencies | D11,D13 |
| Acceptance and control | Two SKU lines on one payment incur one fixed fee. |

## D13 Currencies and taxation / Finance + Payments

**PROPOSED.** USD-only pilot conditional on merchant review.

| Review item | Decision basis |
|---|---|
| Current behavior | USD top-up request; subscription price IDs may encode different configuration; no Tax calculation flags in inspected Checkout builder |
| Alternatives and scope | USD-only versus multi-currency, presentment/settlement/cost currencies, FX source/time/rounding, tax inclusive/exclusive, tax engine and revenue net of tax |
| Benefit, cost and customer trade-off | Local currencies reduce friction but introduce FX, tax and refund differences. |
| Evidence required | Merchant geography, account currency/product/Tax exports and qualified tax/accounting decision. No jurisdiction inferred from user timezone. Blocks invoice/tax/currency policy |
| Security and compliance | Confirm permitted jurisdictions and tax handling before exposing checkout. |
| Dependencies | D12 |
| Acceptance and control | Unmapped currency or unsupported tax geography blocks sale. |

## D14 Free/bundled/catalog scope / Product

**PROPOSED.** Budget Free as acquisition, meter explicit feature actions.

| Review item | Decision basis |
|---|---|
| Current behavior | Local parsing/scoring/analytics have no model fee; grader public/promotional; dashboards still have infrastructure cost |
| Alternatives and scope | Decide acquisition budgets, bundled analytics/exports/templates, explicit review quotas, content/publishing paid units and included storage/retention. Initial generation dependencies should not cause duplicate debit |
| Benefit, cost and customer trade-off | Bundling increases adoption but embeds unknown cost. |
| Evidence required | Feature-value acceptance plus measured marginal/shared cost. Blocks additional product charging |
| Security and compliance | Rate-limit acquisition by verified tenant; cap promotion exposure without leaking account existence. |
| Dependencies | D03,D05,D10 |
| Acceptance and control | Dashboard read creates no provider attempt or credit hold. |

## D15 Search economics / Product + AI Engineering

**PROPOSED.** Fresh pinned monitoring, reuse evidence for analysis.

| Review item | Decision basis |
|---|---|
| Current behavior | OpenAI/Gemini/OpenRouter monitoring can retrieve; SDK content paths use supplied facts without web tools |
| Alternatives and scope | Preserve monitored target semantics; analysis may reuse evidence/cache, search on evidence gap or offer premium retrieval. Decide allowed tools/actions/context and freshness; do not reuse an answer as independent monitoring samples |
| Benefit, cost and customer trade-off | Cached monitoring is cheaper but corrupts measurement series. |
| Evidence required | Search action billing/quality experiments and versioned collection policy. Blocks altered monitoring series/search charging |
| Security and compliance | Keep provider evidence private and label API provenance accurately. |
| Dependencies | D02,D16 |
| Acceptance and control | Cached answer cannot become a second engine sample. |

## D16 Model-specific monitoring / Product + Finance

**PROPOSED.** Pin four route-specific draft weights.

| Review item | Decision basis |
|---|---|
| Current behavior | Current one-credit settlement regardless of engine; aliases/returned models can drift |
| Alternatives and scope | Flat credit with restricted engine mix, model-specific weights, premium add-on or tenant-specific negotiated schedules. Define estimate display and immutable quote identity |
| Benefit, cost and customer trade-off | Flat pricing is simpler but subsidizes expensive engine mixes. |
| Evidence required | Full tool/token failure costs, alias resolution and customer acceptance. Blocks weighted/premium monitoring, not legacy settlement |
| Security and compliance | Bind model and tariff version to quote; reject silent routing substitutions. |
| Dependencies | D01,D15,D17 |
| Acceptance and control | Live or aggregator cannot consume Standard/direct quote. |

## D17 Lifecycle migration / AI Engineering + Product

**PROPOSED.** Version model series and reindex embeddings separately.

| Review item | Decision basis |
|---|---|
| Current behavior | text-embedding-004 shutdown 2026-01-14; Gemini 2.5 Flash reroute 2026-12-01; GPT-4o snapshots retirement 2027-01-14 |
| Alternatives and scope | Select/test replacement embedding/model, output dimension/index and re-embedding plan; version observation series; decide migration communications. Do not substitute another model's tariff for the old route |
| Benefit, cost and customer trade-off | Silent substitution is cheaper operationally but invalidates comparison. |
| Evidence required | Official notices in [02](02_PROVIDER_PRICING.md), offline compatibility/quality tests, approved future live validation and re-embedding budget. Blocks viability of affected features |
| Security and compliance | Review data residency and permission for any re-embedding or new provider. |
| Dependencies | D15,D16 |
| Acceptance and control | Offline retrieval parity, dimension compatibility and rollback demonstrated. |

## D18 Subscription state access / Product + Payments

**PROPOSED.** Paid-through access then read-only grace.

| Review item | Decision basis |
|---|---|
| Current behavior | Local default Starter can be active without payment; cancellation/past_due doesn't establish uniform operation gating |
| Alternatives and scope | Trial/grace/dunning/restricted-read policy, existing-credit use on cancellation, paused/deleted workspace and outstanding reservations |
| Benefit, cost and customer trade-off | Immediate lockout reduces risk but interrupts recovery. |
| Evidence required | Explicit entitlement matrix by subscription/tenant/project state and boundary tests. Blocks relying on subscription status alone as authorization |
| Security and compliance | Verify tenant membership independently of paid status on every read. |
| Dependencies | D05,D09 |
| Acceptance and control | Past due cannot create a new hold; owner can read receipt. |

## D19 Legacy accounting cutover / Finance + Engineering

**PROPOSED.** Grandfather all legacy funding and holds.

| Review item | Decision basis |
|---|---|
| Current behavior | 0061 hardens one-unit settlement. No approved weighted cohort, credit conversion or historical repair. |
| Alternatives and scope | Preserve snapshots and provenance; whether/how to backfill only proven events; choose cutover period and exception handling. Never mint missing credit grants to force a ledger match |
| Benefit, cost and customer trade-off | Back-conversion unifies UX but lacks verified liabilities. |
| Evidence required | Read-only balance/events/financial export reconciliation, signed opening checkpoints and rollback tests. Blocks authoritative new journal reporting |
| Security and compliance | Use consented, read-only opening evidence. Forbid retrospective repairs from UI values. |
| Dependencies | D01,D06 |
| Acceptance and control | Legacy pending run still settles one, no historical replay. |

## D20 Attribution and retention / Security + Finance

**PROPOSED.** Separate redacted statements and private evidence.

| Review item | Decision basis |
|---|---|
| Current behavior | RLS/owner helpers and private evidence exist; PII minimization is limited; costs may be platform-only |
| Alternatives and scope | Decide visibility of actual provider costs, model/locale data, retention/delete/legal hold, invoice evidence access and public-grader tenant linking |
| Benefit, cost and customer trade-off | Long retention helps disputes but increases exposure. |
| Evidence required | Security data classification and retention approval; cross-tenant tests. Blocks sensitive dashboards/exports |
| Security and compliance | Separate access to vendor evidence, financial audit, tenant data and customer exports. |
| Dependencies | D11,D24 |
| Acceptance and control | Foreign tenant export denied; legal hold prevents premature deletion. |

## D21 Shared allocation / Finance

**PROPOSED.** Allocate shared packs once, retain unallocated residual.

| Review item | Decision basis |
|---|---|
| Current behavior | No actual infrastructure invoice; account free allowances and committed packs shared |
| Alternatives and scope | Direct marginal versus fully allocated feature COGS, fixed/idle distribution, DB proxy weights and pack amortization; no double expense or per-tenant free allowance cloning |
| Benefit, cost and customer trade-off | Per-user average is easy but duplicates free allowances. |
| Evidence required | Invoice/usage exports and stable resource weights with unallocated pool. Blocks claimed fully loaded feature margin |
| Security and compliance | Minimize identifying data in cross-tenant aggregate cost allocations. |
| Dependencies | D11,D23 |
| Acceptance and control | Sum of allocated plus unallocated equals invoice. |

## D22 Recharge/credit representation / Finance + Engineering

**PROPOSED.** Category units only, no cash wallet.

| Review item | Decision basis |
|---|---|
| Current behavior | Existing wallets are category counts, not stored customer USD balances |
| Alternatives and scope | Keep category-credit wallet; introduce spendable USD only if explicitly approved as a separate financial product. Decide prepaid liability reporting and cash accounting integration |
| Benefit, cost and customer trade-off | USD wallets are legible but create extra accounting and redemption obligations. |
| Evidence required | Accounting review and product decision; technical schema need not create a money wallet now |
| Security and compliance | Separate customer liability evidence from internal expense and accounting entries. |
| Dependencies | D01,D19 |
| Acceptance and control | Displayed credits never post currency revenue automatically. |

## D23 Capacity and SLOs / Engineering + Product

**PROPOSED.** Pilot only against booked engine and worker capacity.

| Review item | Decision basis |
|---|---|
| Current behavior | Daily100 is per engine, Node globally serial request queue; Cloudflare alternate consumers |
| Alternatives and scope | Define quotas/fairness/queue latency and promised cadence per tier; do not promise capacity from entitlement quantities |
| Benefit, cost and customer trade-off | Guaranteed cadence increases value but risks queue misses. |
| Evidence required | Runtime deployment exports, synthetic/mock load tests and approved live observations. Blocks throughput/SLA commitments |
| Security and compliance | Enforce fairness across tenants and audit operator capacity overrides. |
| Dependencies | D05,D10 |
| Acceptance and control | Capacity exhaustion denies new booking and preserves prior holds. |

## D24 Overrides and exception approvals / Finance + Security

**PROPOSED.** Require separate authorship, approval and command receipts.

| Review item | Decision basis |
|---|---|
| Current behavior | Operator-only adjustment is audited. Stage 7B.2 proved command receipts only in a disposable prototype. |
| Alternatives and scope | Decide approval roles/thresholds, support exception visibility, grant restrictions, refund evidence, reprice/close permissions and incident break-glass |
| Benefit, cost and customer trade-off | Single-admin override is fast but allows replay and self-approval. |
| Evidence required | Role matrix, immutable command idempotency and audit fixtures. Blocks privileged new financial mutation API |
| Security and compliance | Bind approval and command payload, retain logged reason, deny self-approval. |
| Dependencies | D08,D20 |
| Acceptance and control | Same command returns prior result; changed payload conflicts. |

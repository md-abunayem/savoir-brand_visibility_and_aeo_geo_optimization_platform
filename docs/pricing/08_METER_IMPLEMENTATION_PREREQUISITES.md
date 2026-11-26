# Prerequisites and recommended Meter sequence

Date: 2026-11-21. Planning only. No item below has been implemented by this audit, and no paid experiment is authorized.

The refinement package adds [09 validation](09_DOCUMENTATION_VALIDATION.md), [10 proposed architecture](10_METER_ARCHITECTURE_INPUTS.md), [11 open decisions](11_OPEN_DECISIONS.md) and [12 roadmap](12_IMPLEMENTATION_ROADMAP.md). They refine this sequence without authorizing changes. Model lifecycle gates now include the already-shut-down memory embedding model, the Gemini 2.5 Flash routing transition on 2026-12-01 and GPT-4o retirement on 2027-01-14; exact evidence is in [02](02_PROVIDER_PRICING.md).

## Gate 1 — establish the financial and product truth

- Confirm deployed runtime(s), provider credentials' account identities, exact model settings/returned IDs, Google search entitlement, S3 vendor/region, Neon plan/compute, cache wiring, flags, queues and retention. Use redacted configuration evidence rather than storing secrets in pricing docs.
- Obtain provider invoices/usage exports/route tariffs and merchant prices/fees. Resolve the verified `text-embedding-004` shutdown through a separately approved viable embedding migration; exact historical tariff and OpenRouter native route charges remain unverified. Version all rates with effective dates, especially Gemini 2027-01-01. Unknown tariffs stay unpriced.
- Reconcile `monitoring_credits`, reservations/events, crawl balances, `credit_ledger_entries`, `tenant_subscriptions` and SQL fulfillment. Establish which table/function is authoritative for each financial transition; do not create parallel balances.
- Approve business boundaries: monitoring success/refusal/no-overview, partial/duplicate/error crawl page, fresh/cached grader, generated/failed content, repeated review/revision, dispatch recheck and confirmed publication. Choose whether audit/page units and batch/question units are alternative or bundled; never both for the same value.
- Confirm exact entitlement enforcement and commercial policy for Starter/Growth/Enterprise, proposed free/Agency, rollover/expiry/refund, model-weighted credits, seats/projects/locales/samples, background capacity and insufficient-credit behavior. Constants and UI labels alone are insufficient.

Exit evidence: deployment inventory, tariff registry with unknowns, balance reconciliation report and approved policy versions. No final price should depend on unresolved usage cost silently set to zero.

## Gate 2 — complete observation before customer charging

Instrument every discovered provider caller, including monitoring, grader, canaries, Studio, fact checker, question batches, embeddings, Firecrawl, publishing pre-send review, email and outbound fetches. Persist usage before parsing/validation can discard an expensive response. Preserve full token/tool/cache/thinking/tier metadata and provider request/returned-model IDs. Add cost status and source evidence references with strict access controls.

Propagate tenant/project/root/parent/attempt IDs through existing queues, SQL claims, outboxes, storage and logs. Reuse existing run IDs and webhook/invoice keys. Add resource quantities to existing tracing, not an unrelated duplicate observability stack. Meter exclusive DB/compute/queue/network/storage/log work and distinguish platform marketing/security/idle costs.

Exit evidence: mocked/offline fixtures prove success, refusal, schema failure, 401/quota, transient retry, timeout/uncertain, provider success+DB failure, evidence-write failure, extraction replay, duplicate queue delivery, multiple QA batches, per-target publishing and cache-hit/miss attribution. No real API request is needed for these contract checks.

## Gate 3 — reconciliation and safe budget exposure

Create a daily provider reconciliation process in a future implementation: observed attempts → provider usage exports → invoice line/adjustment. Keep late and unknown-cost events; don't repeatedly call a provider to resolve an accounting uncertainty. Distinguish customer credit release from provider refund. Reconcile sum of allocated tenant costs plus platform/unallocated and fixed expenses to invoice.

Define conservative dispatch reservations for input/output/reasoning/tools/credits, provider-supported limits and retry allowance. Reject/defer work whose exposure is unknown or exceeds budget under a strict-cap policy. Preserve existing durable monitoring fences and no automatic replay for ambiguous outcomes. Global budget must cover grader/canary/content/embeddings in addition to monitoring, and distinguish tokens, RPM/TPM/RPD, search quota, throughput and USD.

Only a separately approved paid pilot may establish actual token/cost/latency/quality distributions. It requires a concrete spend cap, representative sanitized inputs, exact provider/model/tier/locale, execution limits and reconciliation. The offline AI evaluation assets are useful seeds, not production measurements or authorization. Static examples in this package do not prove p95 or a hard ceiling.

Exit evidence: invoice match rate and unresolved-spend reporting, reservation invariants, fault-injection recovery and an approved experiment report if live validation was authorized. Thresholds should be agreed before rollout; no invented pass percentages are claimed here.

## Recommended development sequence

| Stage | Future change | Required completion evidence |
| --- | --- | --- |
| 1 | Versioned operation/provider/rate registry and financial policy | All live caller/model/tier/tool classes mapped or explicitly unsupported; official/account evidence dated |
| 2 | Observation-only attempt/resource events using existing infra | No customer debits changed; duplicate-safe events on paid success and all failure/uncertain paths |
| 3 | Provider invoice reconciliation and allocation | Account free allowances and prepaid packs applied once; unresolved amount visible; allocations balance |
| 4 | Conservative USD exposure reservations and capacity/fairness controls | Concurrency tests and fault injection show no duplicate paid replay; tool/input/output limits enforce stated bound or decline safely |
| 5 | Shadow customer feature rollups linked to current credit state | Root sum equals unique leaf expense; existing monitoring debit preserved; crawl policy/enforcement gaps designed and tested |
| 6 | Approved entitlement/credit migration, top-up and refund handling | Reuse signed Stripe fulfillment and unique invoice/object grants; backfill/migration and rollback plan; no automatic legacy balance recreation |
| 7 | Customer-visible usage and charging rollout | Statement explains units/refusals/cache/partial outcomes; quota previews match execution; discrepancy review and staged enablement |
| 8 | Profitability/cohort/plan reporting | Actual costs/fees and activity distribution; provider/model/date sensitivity; contribution and fixed overhead clearly separated |

Stage 5 precedes customer charging; stages 1–4 are prerequisites for defensible complete-cost accounting. A shadow meter is not permission to replace existing settlements. No final plan prices until full allowance/high-usage and quality-adjusted costs are reviewed.

## Acceptance invariants

1. One outbound attempt has one usage identity; transport replay does not duplicate usage events. Several attempts under one feature all contribute cost.
2. Successful parse/evidence recovery creates no new sample/provider expense. Immutable evidence can be reused for deterministic analysis without generating independent observations.
3. Existing monitoring reservation is held during retry and committed/released once by fenced terminal transition. Direct ledger deduction is never added on top.
4. Crawl page debit identity includes audit and canonical page/outcome policy; billed provider credits and customer pages need not match.
5. Generation includes its initial embedding and semantic review; later explicit review/publishing recheck cost is attributed once to the correct parent.
6. One signed financial object grants once, even when event IDs/arrival order repeat; checkout creation and subscription linkage do not grant a second monthly allocation.
7. Missing prices/usage and uncertain paid outcomes remain unknown; a zero monetary value requires positive evidence.
8. Root costs equal unique leaf costs, invoice expense is recorded once, shared allowances are not replicated by tenant, and allocated pools reconcile.
9. Requested/returned model, real/simulated geography and collection method remain visible across historical series; no silent series/model replacement.
10. Money arithmetic is decimal or fixed precision, with effective-date tariffs and explicit currency/rounding; transaction fixed fees allocated once per actual payment.

## Audit validation and limits

The original nine-file audit is preserved and refined; the package now contains **13 Markdown files**, including four readiness/design additions. Repository paths, route register and financial illustrations are checked offline; implementation tests are not rerun because production logic is unchanged. No environment file was loaded, database queried, paid endpoint called, provider smoke/canary run, payment initiated, email sent, migration/deploy executed or production configuration edited. Existing untracked AI evaluation and output files were left intact.

The route register is a static source extraction and must not be mistaken for live enabled endpoints. It retains dynamic handlers with explicit expansion where needed. Production telemetry/account tariffs and a paid representative pilot remain future work; no empirical cost distribution is asserted. See [README conclusions](README.md#conclusions) and [risks](07_COST_RISKS_AND_GAPS.md) for the known/estimated/unmeasurable split.

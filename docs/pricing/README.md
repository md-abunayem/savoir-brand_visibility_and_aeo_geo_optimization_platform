# Savoir Meter documentation foundation

Audit date: **2026-11-21 (Asia/Dhaka)**. Repository-grounded, documentation only. No Meter implementation, production code/configuration changes, database access, paid inference, search API requests, crawls, canaries, payments or deployments were performed. Public documentation browsing is the only external research performed for this audit. No environment values were inspected or loaded; file hashes were used only to verify unchanged source/configuration.

Refined on **2026-11-21** for draft SRS, technical architecture, database/API design and delivery planning. The original nine documents are preserved/refined and four readiness/design documents added, for **13 Markdown files**. The accidental original task text was removed from01; the complete operation inventory was not repeated. Proposed contracts are not implemented, and open policy decisions are not approved defaults.

## Decision

Extend the existing accounting infrastructure. Savoir already implements Stripe subscriptions and top-ups, monitoring credit reservations/settlement, crawl credit balances, queues, immutable monitoring evidence, analytics snapshots, tracing and dashboard caches. A second subscription system or independent credit balance would create reconciliation risk.

**Reliable complete USD costs are not currently available for any customer feature.** Source code establishes call structure and configured bounds, not deployed traffic or invoices. Monitoring estimates omit tools; other Gemini operations discard usage; infrastructure billing and resource consumption are unavailable. The package supplies explicit formulas and labeled examples, not fabricated production measurements.

## Index

| Document | Purpose |
| --- | --- |
| [01 Operation inventory](01_OPERATION_INVENTORY.md) | Product operations, nested dependencies, runtime differences and endpoint register |
| [02 Provider pricing](02_PROVIDER_PRICING.md) | Actual integrations, official rates, verification status and restrictions |
| [03 Unit cost analysis](03_UNIT_COST_ANALYSIS.md) | Request/operation/feature formulas, cache/retry scenarios and volume multiplication |
| [04 Infrastructure costs](04_INFRASTRUCTURE_COSTS.md) | Resource drivers, recurring jobs, allocation and deployment uncertainty |
| [05 Metering catalog](05_METERING_CATALOG.md) | Proposed event contracts, attribution, idempotency and aggregation |
| [06 Pricing economics](06_PRICING_ECONOMICS.md) | Margin tables, activity mixes, plan capacity and top-up sensitivity |
| [07 Cost risks and gaps](07_COST_RISKS_AND_GAPS.md) | Evidence-backed financial risks and prioritized remedies |
| [08 Implementation prerequisites](08_METER_IMPLEMENTATION_PREREQUISITES.md) | Gates and recommended development sequence |
| [09 Documentation validation](09_DOCUMENTATION_VALIDATION.md) | Cleanup/corrections, billing findings, M01–M18 measurement requirements and readiness |
| [10 Meter architecture inputs](10_METER_ARCHITECTURE_INPUTS.md) | Current financial authority, proposed lifecycle/schema/TypeScript/API/security/rollback contracts |
| [11 Open decisions](11_OPEN_DECISIONS.md) | D01–D24 unresolved commercial/financial/operational policies and evidence gates |
| [12 Implementation roadmap](12_IMPLEMENTATION_ROADMAP.md) | R0–R12 milestones, dependencies and T01–T12 future test requirements |

## Readiness and important corrections

**Ready for a draft SRS:** source-grounded scope, authoritative existing balances/SQL transitions, observation/attribution contracts, proposed database/API design, invariants, security, reconciliation workflow and staged roadmap. Draft commercial clauses must retain decision IDs/TBDs.

**Not ready for new customer charging:** no complete measured/reconciled feature costs, missing account tariffs/resource/payment evidence, unresolved credit weights/acceptance/expiry/rollover/recharge/refund/proration/limits/tax policies, and unimplemented proposed contracts. Current source behavior remains unchanged. No blanket approval is implied by technical design readiness.

Key corrections: daily monitoring100 is **per engine across tenants**, with separate Node queue-global controls; monitoring SQL balances/events are authoritative, general ledger is incomplete for consumption; crawl missing-row500 is virtual and audit debit is unwired; no automated Stripe refund workflow was found. Official lifecycle evidence now identifies memory embedding shutdown 2026-01-14, Gemini 2.5 Flash reroute 2026-12-01 and GPT-4o snapshot retirement 2027-01-14. Gemini 3.8 token pricing changes 2027-01-01. Exact sources/qualifiers and unverified rates are in 02; no paid access was tested.

## Evidence rules

- **CODE**: current checked-in implementation/default, not proof of deployed configuration.
- **VERIFIED RATE**: public official source checked on the audit date; account entitlement, discounts and effective invoice remain unknown.
- **ILLUSTRATIVE**: hypothetical workload, usage or allocation input. Never observed production usage.
- **UNVERIFIED / UNMEASURED**: unavailable rate / unavailable quantity. Unknown cost is null, never zero.
- **PROPOSED**: future metering or commercial policy; not implemented by this package.

All repository paths are root-relative unless linked. The inventory endpoint appendix records source lines. Financial calculations use USD decimal quantities; examples round only for display. Provider fee schedules are independently versioned from product prices. Three cost levels are alternative views of the same expense, not additive charges.

## Reconciliation with prior work

Read [OpenAI evaluation](../ai/OPENAI_MODEL_EVALUATION.md), its [offline harness](../ai/evaluation/evaluate.py), [dataset](../ai/evaluation/cases.jsonl), [builder](../ai/evaluation/build_dataset.py), [tests](../ai/evaluation/test_evaluate.py) and [validation](../ai/evaluation/VALIDATION.md). They contain synthetic test cases and mocked validation, not live token or invoice measurements. Its suggested future OpenAI analysis routing is not current implementation. The existing deterministic answer parsing and analytics still have no model-call fee.

Also reconciled monitoring, content studio/publishing, memory, Cloudflare and operator documentation in `server/docs/`, and architecture, infrastructure, benchmark and optimization findings in `docs/performance/`. Earlier metadata checks and public latency probes are historical observations by those documents; they were not repeated here and cannot establish current deployment health or cost. In particular, `server/docs/monitoring.md` describes a previously configured Gemini Flash-Lite, while current `server/src/config/env.ts` defaults to `gemini-3.8-flash`. No environment override is inferred.

The older memory document says generation is not connected; current Studio code does instantiate MemoryService for semantic retrieval. The answer worker is a factory with no discovered startup caller, while monitoring parses directly. Grader runs in the API process outside the durable monitoring queue; project launch may compose both monitoring and a technical crawl. These source distinctions override older architecture descriptions for this audit.

## Offline validation

Refinement validation **passed 138 decimal checks**, **487 source-path references and 53 local links**, source-line ranges and UTF-8 integrity across **13 Markdown files**. All30 operation profiles and 199 endpoint rows remain; all 30 OP IDs map into 18 measurement groups;24 open decisions and 13 roadmap stages are present. **471 protected source/configuration hashes remained unchanged.** The original audit's108 checks were expanded; no implementation/integration tests or paid measurements are implied. Work introduced by this task is confined to `docs/pricing/`; temporary verification files are removed before delivery.

## Conclusions

1. **Known accurately:** source call graphs, deterministic versus provider-backed work, current default models/caps, credit settlement rules, advertised plan constants, and selected official public prices.
2. **Estimated:** every workload dollar example, monthly activity mix, cache saving, retry multiplier and allocation. These are planning inputs.
3. **Cannot currently measure from repository:** invoiced provider spend, actual search actions, failure spend, customer activity distribution, deployed infrastructure tier/retention/discounts and end-to-end feature COGS.
4. **Missing instrumentation:** immutable attempt usage, full token/tool/cache metadata, provider request IDs and returned models across all paths, embedding usage, resource quantities, reconciliation and cost-completeness status.
5. **Before Meter:** establish account tariffs and identity, capture complete usage, reconcile uncertain attempts, decide crawl/refusal/review billing semantics, and validate hard limits in an explicitly approved future experiment.
6. **Sequence:** inventory/rate registry → observation-only attempts and resource records → invoice reconciliation → safe budget reservations → shadow feature rollups using existing credits → approved entitlements/top-ups → customer charging → profitability reporting.

Stop at documentation. No recommendation here authorizes paid experiments or implementation.

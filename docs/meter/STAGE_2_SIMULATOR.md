# Stage 2 · Shadow plan management

The private workspace is **Platform Admin → Meter · Plans** at `/operator#meter`. With the Stage 1 development seed it lists 13 Brand and 11 Agency families. Operators can filter the catalog, create or clone a draft, append an edited version, compare versions, inspect earlier and archived versions, export the selected calculation, and record a review with a reason. A Finance draft approval records an internal decision. The Stage 1 database constraints still require private visibility, a null Stripe price and disabled charging.

## Calculation proof

All amounts below are illustrative USD. The coefficients come from the [v4 contract](../../Savoir_Meter_Codex_Implementation_Kit/SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md), [candidate CSV](../../Savoir_Meter_Codex_Implementation_Kit/V4_ALL_24_PRICING_CANDIDATES.csv) and [historical provider audit](../pricing/02_PROVIDER_PRICING.md). A benchmark assumes 2,000 uncached input tokens and 500 billed output tokens per model observation.

| Component | Baseline | Stress |
| --- | ---: | ---: |
| Direct Luna tokens and search | (2,000 × 0.10 + 500 × 0.50) / 1M + 0.010 = 0.010450 | 0.000450 + 2 × 0.010 = 0.020450 |
| Gemini Flash tokens and grounding | (2,000 × 0.75 + 500 × 3.75) / 1M + 0.014 = 0.017375 | 0.003375 + 2 × 0.014 = 0.031375 |
| Serper and DataForSEO | 0.001 + 0.0012 Standard | 0.001 + 0.004 Live |
| USD per four-engine cycle with attempts | 1.20 × 0.030025 = **0.036030** | 1.10 × 0.056825 = **0.0625075** |

| Candidate | Provider and infrastructure cost | Payment estimate | Contribution |
| --- | --- | --- | --- |
| Brand $49 baseline | 195 × 0.03603 + 300 × 0.0025 + 5 × 0.08 + 1 × 0.75 + 3 × 0.04 + 3 = **12.04585** | 49 × (0.029 + 0.007) + 0.30 = **2.064** | 49 − 12.04585 − 2.064 = **34.89015** |
| Brand $49 stress | 195 × 0.0625075 + 300 × 0.005 + 5 × 0.15 + 1 × 1.50 + 3 × 0.10 + 3 × 1.40 = **20.4389625** | **2.064** | **26.4970375** |
| Agency $299 baseline | 1,140 × 0.03603 + 1,200 × 0.0025 + 15 × 0.08 + 8 × 0.75 + 10 × 0.04 + 20 = **71.6742** | 299 × (0.029 + 0.007) + 0.30 = **11.064** | **216.2618** |

The server uses fixed-point integers with 24 fractional places. Input and output money cross JSON as decimal strings. Plan prices use PostgreSQL NUMERIC(14,2). The database validates the decimal-string or JSON-null representation of individual rate-card prices. Target prices round up to cents. The baseline and stress target prices use their respective margin targets. Draft discounts reduce modeled revenue before fees.

Each active route is priced separately. Cached reads and writes are disjoint parts of input. Enter output separately from thinking tokens. The v4 Studio, grader and explicit-review numbers model each whole feature at its supplied unit cost. Incremental resources entered by an editor should exclude resources already covered by the allocated infrastructure figure. Nonzero usage with an unknown rate preserves the known subtotal, lists the missing units and yields a null total. Reconciled spend is null throughout Stage 2.

The 1/10/100/1000 sensitivity recalculates each cohort. The remaining shared Gemini allowance is consumed once. Firecrawl pack mode allocates already-paid credits at the supplied pack unit rate, then models the purchase of one pack and prices excess credits at the incremental rate. Incremental-only mode prices all credits at the supplied per-credit rate. The benchmark assumes exhausted grounding allowance and incremental crawl. Payment fixed fees apply per modeled paid transaction. The capacity check compares expected attempts across locales and samples with per-engine supply after other booked demand, and optionally a global limit. The default 100/day per engine and zero other booked demand describe a scenario. Operators must supply actual competing demand for a deployment-specific assessment.

## Access and evidence

Migration **0057** adds `meter_permissions`, `meter_rate_cards`, `meter_version_sources` and `meter_plan_decisions` with forced RLS. It inserts the dated illustrative v1 rate card. An authorized database owner can assign capabilities to an existing operator user UUID in `meter_permissions`. The ordinary application role cannot grant access or read the private tables. No user receives a capability automatically.

| Capability | Authorized action |
| --- | --- |
| `catalog_editor` | Read and simulate, create, clone, append a draft, delete an unused draft |
| `finance_approver` | Read and simulate, record a new rate-card version with a reason, approve a complete modeled plan authored by another person |
| `platform_admin` | Read and simulate, archive a version |
| Operator without a Meter capability or customer | Denied on all Meter routes, including the Stage 1 reads |

The existing operator router verifies the session, applies CSRF to POST and sends private responses with no-store. Node and Cloudflare share the same calculator and route code. An environment without the isolated operator pool does not mount the private router. The general operator audit view redacts Meter event details. The private workspace shows action, actor, subject, reason and time.

Saving and approving recompute on the server. Each successor stores the inputs, applied rate snapshot, calculator version, outputs and authenticated actor. The underlying version always remains a shadow draft. Approval and archive append separate, immutable decision rows. Concurrent writes check the expected head and workflow state under a transaction lock. A historical predecessor, clone source, reviewed version or version referenced by another table is protected by restrictive foreign keys. Database triggers audit plan and rate changes. The rollback fixture refuses to discard permissions, custom cards, lineage or decisions.

## Changed paths

| Area | Stage 2 paths |
| --- | --- |
| Database | [Migration](../../server/drizzle/0057_meter_simulator.sql), [rollback](../../server/drizzle/rollback/0057_meter_simulator.sql), [journal](../../server/drizzle/meta/_journal.json), [Drizzle schema](../../server/src/db/schema.ts) |
| Model and operator API | [Inputs and benchmark mapping](../../server/src/services/meter/model.ts), [calculator](../../server/src/services/meter/calculator.ts), [catalog service](../../server/src/services/meter/catalog.service.ts), [operator service](../../server/src/services/admin/operator.service.ts), [router](../../server/src/routes/operator.routes.ts), [OpenAPI](../../server/src/config/operator-openapi.ts) |
| Admin UI | [Navigation](../../client/components/owner-admin.tsx), [section type](../../client/components/operator-dashboard.tsx), [editor](../../client/components/meter-plans.tsx), [editor styles](../../client/components/meter-plans.module.css), [wire types](../../client/lib/meter.ts) |
| Tests | [Cost and validation](../../server/tests/meter-simulator.test.ts), [operator HTTP](../../server/tests/operator-http.test.ts), [PostgreSQL workflow](../../server/tests/integration/meter-simulator.test.ts), [migration regression](../../server/tests/integration/meter-catalog.test.ts), [browser workflow](../../client/tests/browser/meter-plans.spec.ts) |
| Report | This file |

## Verification

| Check | Result |
| --- | --- |
| Server unit and HTTP tests | 34 passed across simulator, operator access and existing billing suites |
| PostgreSQL 16 integration tests | 20 passed across catalog, simulator, operator boundary, Stripe fulfillment and multi-engine monitoring suites |
| Browser workflows | 7 passed in Edge, covering the Meter editor and existing operator dashboard. The browser tests used API fixtures. PostgreSQL and HTTP enforcement were tested separately. |
| Static checks | Server, Cloudflare and client TypeScript checks passed. ESLint passed on the changed TypeScript and TSX files. |
| Migration lifecycle | Fresh migration, rollback/reapplication, refusal to discard independent history, and repeat development seed verified in disposable PostgreSQL |

The tests covered the two exact examples, missing rates, out-of-period cards, discounts, fee categories, cached tokens, pack utilization, shared allowances, capacity, request/output sanitization, concurrent rate and plan edits, role denial, protected deletes and archive history. The local Next dev adapter reported a sandbox restriction writing Wrangler's registry/log files. All browser tests completed, and Cloudflare verification was a typecheck.

## Activation dependencies

Verified account tariffs, actual usage and invoice reconciliation, approved policies, payment readiness, model/feature readiness and deployed capacity are still outstanding. The rate card models direct Luna and DataForSEO Standard in the baseline. The repository routes Luna via OpenRouter and implements DataForSEO Live. OpenRouter prices remain unknown on the benchmark card. The initial rate window ends on 31 December 2026 to keep the modeled Gemini token rates within their historical period. An editor can lower readiness within a version. The server prevents a plan from upgrading readiness beyond repository evidence or including a gated feature as working.

The only migration and seed execution for this stage used disposable local fixtures. Customer subscriptions, financial fulfillment and monitoring reservations remain under the existing billing paths.

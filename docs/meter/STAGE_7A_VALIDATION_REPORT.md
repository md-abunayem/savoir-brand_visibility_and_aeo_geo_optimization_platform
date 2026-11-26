# Stage 7A implementation verification

**Release decision: hold weighted charging.** The database exercise supports reservation at admission and exactly-once settlement. It also exposed customer-facing monitoring regressions. Shadow accounting, a catalog approval or a test receipt alone cannot authorize a production grant.

## Scope and working tree

The review used the current checkout at Git HEAD `8c4d260`. Before adding the simulation there were 78 modified tracked paths, plus untracked migrations, source, tests, the implementation kit and documentation. The checkout contains unrelated UI and other work. A clean HEAD alone does not reproduce these results. No earlier changes were committed, reverted or assigned to a stage solely from Git status.

### Changed paths in this review

- `server/tests/integration/fixtures/weighted-cutover.sql`
- `server/tests/integration/weighted-cutover.test.ts`
- `docs/meter/STAGE_7A_VALIDATION_REPORT.md`
- `docs/meter/STAGE_7A_CREDIT_SIMULATION.md`
- `docs/meter/STAGE_7A_RELEASE_BLOCKERS.md`
- `docs/meter/STAGE_7B_IMPLEMENTATION_PLAN.md`

## Source-to-code gap matrix

| Area | Verified implementation and evidence | Gap for release |
| --- | --- | --- |
| 0056 catalog | Private plan families and immutable versions have segment-qualified slugs, unique family/version keys, predecessor references and restricted writes. The development seed and PostgreSQL catalog fixture check 13 Brand and 11 Agency rows, repeat import, distinct same-price plans and guarded rollback. | The database enforces draft, hidden, null Stripe price and charging disabled. Candidate quotas are snapshots. They do not grant allowances. |
| 0057 editor and approvals | Catalog service checks editor, platform-admin and Finance capabilities. Save appends a version and recomputes. Delete requires a draft. Approval checks a different reviewer and complete baseline and stress calculations. Operator HTTP uses auth and CSRF. | Approval records modeled economics. It supplies neither signed D01–D24 policy nor permission to publish. SQL operator credentials remain a trusted administrative boundary. |
| Simulator | Fixed-precision calculator and tests cover disjoint cached input, shared allowances, missing rates, dates and fees. Brand $49 gives provider/infra 12.04585, fee 2.064 and contributions 34.89015 baseline / 26.4970375 stress. Agency $299 gives 71.6742, 11.064 and 216.2618. | These are draft USD benchmarks. A consumed component lacking a rate keeps the total unknown. A complete benchmark still needs account-specific evidence. |
| 0058 observations | Adapters, worker context, immutable attempt/outbox, projector and invoice lines separate provider expense from customer use. Unique attempt/phase and invoice line keys constrain retries. | Persisting receipt evidence can fail across a process or DB outage. Unconfirmed dispatch, truncated payload, missing tool units, shared storage/payment allocation and unknown tariffs require reconciliation. No merchant/provider invoice sample was supplied. |
| Feature quotas and readiness | Server limits readiness to its source-defined ceiling and rejects “included” for gated features. Crawl, grader and explicit review have quantity fields. Studio access, integrations, API, retention and agency roles are gated in the model. | Existence of a quota column or executable feature does not establish enforcement across all entry points. White label and priority support remain marked missing. |
| 0059 pricing and customer reads | SQL filters published, visible, approved, unarchived versions. The customer service reads physical tenant wallets, jobs and subscription data with owner authorization. Empty catalog and mock future published cards passed browser checks. | All 24 drafts are private. Effective Meter version is explicitly null for legacy subscriptions. Unprovisioned crawl rows must stay distinct from the older credit service's virtual display of 500. |
| Quote versus reservation | Customer quote computes legacy observation count per explicit market, with a five-minute expiry and configured-route information. Existing enqueue works per engine and expands geography × language. | Quote expiry and market selection are advisory. There is no binding signed quote or atomic multi-engine promise in production. Preserve exact pairs through admission before offering the weighted total. |
| Customer evidence | Monitoring service projects allowed fields from stored evidence and keeps private provider costs out of customer responses. | Two real integration assertions failed because the projection drops the safe failure metadata together with private fields. Support cannot distinguish quota exhaustion from preflight failure from the returned result. |
| 0060 sandbox | Dedicated test secret, signed connected-account identity and explicit modes separate test receipts from live fulfillment. Mappings validate signed Product/Price evidence, merchant capability and approved plan eligibility for reconciliation. Local tests cover duplicates, late links and reversals. | A draft may be mapped **before** Finance approval. Approval gates the applicable plan preview. Test wallet units are projections, and unexpanded or ambiguous evidence remains pending. Account and merchant readiness are unverified. |
| Legacy monitoring and Stripe | Enqueue reserves against the locked monitoring wallet. Finish consumes/releases under the current lease. Stripe receipts and financial-object/category grant keys deduplicate funding. Operator adjustments are a distinct mutation path. | A second debit after finish would consume 40 for a 36-unit cycle. Legacy adjustments lack a general retry key. The finish evidence predicate can evaluate to SQL NULL for a present key and absent hash. |
| Runtime and UI | Node and Cloudflare call the shared request dispatcher. Local workerd ran that dispatcher with a loopback processor bridge. | Hosted worker/queue delivery, Hyperdrive/network behavior and actual provider capacity have no test evidence here. Two monitoring browser selectors failed reproducibly; see below. |

Source paths include [catalog service](../../server/src/services/meter/catalog.service.ts), [calculator](../../server/src/services/meter/calculator.ts), [observation service](../../server/src/services/meter/observation.ts), [customer service](../../server/src/services/meter/customer.ts), [Stripe sandbox](../../server/src/services/billing/stripe-sandbox.ts), [enqueue](../../server/drizzle/0012_multi_engine_adapters.sql), [finish](../../server/drizzle/0037_monitoring_failure_recovery.sql) and [live fulfillment](../../server/drizzle/0039_billing_webhook_fulfillment.sql).

## Model and cost compatibility

| Component | Source finding | Required evidence or change |
| --- | --- | --- |
| Direct OpenAI / OpenRouter | Direct monitoring defaults to `gpt-4o`. The benchmark names direct `gpt-6-luna`; OpenRouter separately defaults to `openai/gpt-6-luna` and its benchmark rates are unknown. | Validate exact direct and aggregator availability, returned model, tool usage and invoice SKU independently. Inventory grader, onboarding and multi-engine fallback literals as well as environment defaults. |
| DataForSEO / Serper | The DataForSEO adapter calls AI Mode **Live Advanced**. Standard appears in baseline costing and the synthetic cycle. Serper Overview is a separate provider and outcome. | Standard requires its own asynchronous task submission, retrieval, reconciliation and capacity tests. Never count Live as a verified Standard observation. |
| Gemini | Memory service still requests `text-embedding-004`; migration 0044 stores 768-dimensional vectors. Grader/monitoring generation choices have separate lifecycles. | Select an authorized replacement, test dimension and retrieval quality, version vectors, budget re-embedding and rehearse rollback. Changing a generation model does not repair an embedding index. |
| Tariffs and limits | Benchmark card covers 2026-11-23 through 2026-12-31. Source defaults include 100 calls per engine/day. Retries and competing workloads also use capacity. | Recheck provider notices, returned model IDs, account tariffs, quotas and concurrency before approval. Repository lifecycle dates are dated audit evidence. No current vendor availability or price was inferred from an alias. |

## Validation record

- Server units passed **509/509** and client units **48/48**. Client typecheck and whole-project ESLint passed. Server source/test and Cloudflare typechecks and server ESLint passed on the earlier reviewed tree. Final fixture checks are recorded in the simulation report.
- Eight established PostgreSQL suites returned **58/61** on the first run. Provisioning failed before its assertions in Windows sandbox account lookup and passed when rerun with normal user lookup. **Two unresolved assertions** remain in `monitoring.test.ts` at the quota-pause and bounded-preflight cases. Both expected a structured customer failure and received an empty object. The seven other suites passed, including Stripe sandbox, legacy fulfillment and the Meter integrations.
- Browser checks returned **19/21** in Edge. Both failures reproduced in a focused rerun. Google AI Mode was selected, but help text became part of the combobox accessible name. The pagination case finished pagination and then looked for a “Select project” combobox where the UI exposes a “Switch project” button. These failures do not establish a provider outage or lost credits. The dedicated customer and merchant Meter browser cases passed.
- Production deployment, real money, model replacement, vendor execution and historical reconciliation are outside this verification. All payment payloads were generated locally. The run opened no external Stripe connection.

[Simulation and reproduction](STAGE_7A_CREDIT_SIMULATION.md) · [Ranked blockers](STAGE_7A_RELEASE_BLOCKERS.md) · [Stage 7B plan](STAGE_7B_IMPLEMENTATION_PLAN.md)

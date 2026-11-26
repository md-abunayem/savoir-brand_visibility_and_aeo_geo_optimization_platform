# Unit cost analysis

Date: 2026-11-21. All numeric usage envelopes below are **ILLUSTRATIVE**, not live measurements, means or percentiles. Exact production totals remain **UNMEASURED**. Rates are dated in [provider pricing](02_PROVIDER_PRICING.md); unknown components stay symbolic and prevent a complete numeric total. Use decimal arithmetic or integer nanos/micros with a documented rounding policy; JavaScript binary floats are unsuitable as the financial ledger source.

## Three views of one expense

**A — external request:** `R = ordinaryInput*ri/1e6 + cachedRead*rc/1e6 + cacheWrites*rw/1e6 + billedOutput*ro/1e6 + tools + retrieval + fixedRequestFees`. Token partitions must be disjoint. Reasoning/thinking belongs in billed output once. Cache storage has its own time unit. Provider-reported total cost, when complete, replaces this estimate for reconciliation; do not add both.

**B — internal operation:** `B = sum(R for every actual attempt, including failed/uncertain attempts) + attributable network/CPU/DB/queue/storage/log variable cost`. A transport retry that never invokes a provider adds queue/compute, not another model request. Missing failed-attempt usage cannot be valued at zero.

**C — customer feature:** `C = sum(unique leaf request/resource expenses under root operation)`. Children roll into a root using parent IDs. Either aggregate leaf costs or sum exclusive internal operation costs; summing inclusive parent and child totals double-counts. `I` below is exclusive attributable infrastructure from [04](04_INFRASTRUCTURE_COSTS.md), `H` is direct HTTP/network/processing, `E` is embedding input cost, `F` actual Firecrawl credits cost, `D` delivered-email cost, `P` publishing request/plan allocation. None is assumed zero merely because a tariff is unavailable.

## Request envelopes: scenarios, not predicted usage

OpenAI GPT-4o: `R = ((input-cached)*2.50 + cached*1.25 + output*10)/1e6 + .010000*searchActions + X`. `X` is additional search-content cost not already contained in priced input; reconcile billing basis before adding it. No fixed 8k mini search-content block is applied to GPT-4o. Source: [official tool pricing](https://platform.openai.com/pricing/).

| Scenario | Input / cached / output / search actions | Token subtotal | Tool subtotal | Known subtotal + unresolved components |
| --- | --- | ---: | ---: | --- |
| Low | 500 / 0 / 128 / 0 | $0.002530 | $0.000000 | $0.002530 + I |
| Planning typical | 2,000 / 0 / 500 / 1 | $0.010000 | $0.010000 | $0.020000 + X + I |
| High | 8,000 / 0 / 2,048 / 3 | $0.040480 | $0.030000 | $0.070480 + X + I |
| Provider cache illustration | 2,000 / 1,500 / 500 / 1 | $0.008125 | $0.010000 | $0.018125 + X + I |
| Canary illustration | 200 / 0 / 64 / 1 | $0.001140 | $0.010000 | $0.011140 + X + I |
| Four identical typical attempts | 4 × planning typical | $0.040000 | $0.040000 | $0.080000 + sum(X) + I |

Calculation example: `(2000*2.50+500*10)/1000000 + 1*.01 = .020000`. Actual 4o input may already contain search content; `X=0` only when inclusion is demonstrated. Cache-hit calculation: `(500*2.50+1500*1.25+500*10)/1e6=.008125`. A backend dashboard cache hit performs **no** such request; its model spend is zero and infrastructure remains.

Gemini `gemini-3.8-flash` through 2026-12-31: `R=((input-cached)*.75+cached*.075+(candidateOutput+thinkingNotAlreadyIncluded)*3.75)/1e6 + .014000*billableSearchQueries + cacheStorage`. Monthly free query allowance is applied once at account rollup. Source: [official pricing](https://aistudio.google.com/docs/pricing#gemini-3.8-flash).

| Scenario | Ordinary input / all billed output / searches beyond allowance | Token subtotal | Grounding | Known subtotal |
| --- | --- | ---: | ---: | ---: |
| Low, no tools | 500 / 128 / 0 | $0.000855 | $0.000000 | $0.000855 |
| Planning typical | 2,000 / 500 / 1 | $0.003375 | $0.014000 | $0.017375 |
| High | 8,000 / 2,048 / 3 | $0.013680 | $0.042000 | $0.055680 |
| Typical with searches disabled | 2,000 / 500 / 0 | $0.003375 | $0.000000 | $0.003375 |
| Cached input illustration | 500 ordinary + 1,500 cached / 500 / 1 | $0.0023625 | $0.014000 | $0.0163625 |

These exclude `I` and any other unknown fees. Search query count is not citation count, search result count, or reliably inferred from one response alone. Future token prices double on 2027-01-01; a typical grounded request becomes `.006750+.014000=.020750`, assuming the same usage and tariff for search.

OpenRouter: `R_OR = modelTokenPartitionsAtActualRouteTariff + nativeSearch + otherVerifiedFees`. All quantities and exact current tariff require reconciliation. The configured routing ceiling yields at most `.000450` token-only for 2,000 input + 500 output **if** endpoint pricing units and eligibility match the constraint; it does not bound search. This is not a verified Luna selling rate. Serper: illustrative pack rate `.001000*A` regardless of whether overview exists. Firecrawl: `credits*effectiveRate`; at full annual Standard utilization `.000830/page`, incremental Standard extras `.002500/page`. Different utilization and add-ons change these values. Embedding: `E=inputTokens*e/1e6`, with `e=UNVERIFIED` for text-embedding-004.

## Operation formulas and scenario bounds

This table covers every OP profile; SQL/control variants inherit their parent's equation. Low means minimum exercised path, not zero whole-feature cost. High values are workload envelopes, not enforced USD bounds.

| Operations | Low / cache hit | Planning typical / miss | High / retry / optional tool scenario | Actual worst-case status |
| --- | --- | --- | --- | --- |
| OP01 setup/launch | existing project read `I` | SQL activation `I` plus OP02 when requested; explicit launch `exclusive I + actual OP03/04 children` | setup idempotent replay `I`; newly scheduled samples priced when executed in OP04; optional launch audit OP03 | Launch combination cap 500; no measured complete USD bound; setup does not universally trigger full-site audit |
| OP02 domain analysis | reused stored analysis `I` | `1F+H+I` if fallback also needed, or `1F+I` on scrape success | paid scrape failure plus direct fallback still has possible `F+H+I` | No complete USD ceiling; provider failed-result policy unknown |
| OP03 audit | no usable pages still incurs site HTTP + `I` | `P*F + siteWideH + I`, P=100 illustrative → $0.083000 allocated or $0.250000 incremental credits + residual | P=500 → $0.415000 allocated or $1.250000 incremental + residual; fallback HTTP additional. Re-execution adds actual attempted requests only | Requested pages <=500; redirects/site files/credits/add-ons/queue runtime require separate bounds; no total USD ceiling |
| OP04 sample | low model envelope or `I` for preflight rejection | `R_provider+evidence+parse+I`; .020000 OpenAI or .017375 Gemini known subtotal | <=4 durable attempts; search optional by provider/config; .080000/.069500 for four typical envelopes + residual | Output caps exist; no reliable all-in bound on input/tool/failure costs |
| OP05 parsing | already parsed check `I` | local parse + SQL `I` | replay/evidence recovery + `I`, **no new R** | No measured resource envelope; no model tariff needed |
| OP06–09 analytics/citations/competitors/content | backend cache read `I_hit` | SQL/local computation `I_miss` | more samples/prompts/competitors/history = larger query/CPU/rows; brief export local | No universal API request fee; `I` unmeasured, not $0 total |
| OP10 comparison | no paid-provider fee | `2H+I` | refetch/retry sums actual HTTP attempts | Two logical pages; no complete transfer/compute bound |
| OP11 generation | prevalidation rejection `I`; embedding may precede later context rejection | `E + G_generation + G_review + I`; 6,000/4,000 gen + 8,000/1,000 review → .019500+.009750 = **$.029250 + E + I** | illustrative 20,000/16,000 gen + 30,000/16,000 review → .075000+.082500 = **$.157500+E+I**; user repeats add full new requests | No hard full-feature USD ceiling. 100k context bytes and output limits do not establish total token or retry cost |
| OP12 explicit review | deterministic-only/rejected path `I` | 8,000 input + 1,000 billed output → `.009750+I` | 30,000 +16,000 → `.082500+I`; repeat/revision race can pay again | Capture model-called flag; cap and accepted output not guaranteed |
| OP13 classified questions | deduplicated/no new questions `I` | `ceil(N/25)*G_batch+I`; 25 with 4,000 input+500 output → **$.004875** + I | 100 → 4 batches → **$.019500**+I for that envelope; late failure pays preceding batches | Output <=4,096/batch; input bound in chars, not measured tokens |
| OP14 memory | approved facts/rules read `I` | `E+I` per save/query | repeated writes/searches `sum(E)+I`; vector storage cost grows | Exact price/usage unknown, no numeric total |
| OP15–16 AXO/actions | stored draft/read `I` | local generation `I` or `H+I` live verify | multiple action fetches/repeats; no model call from these templates | Resource bounds unmeasured |
| OP17 grader | seven-day report hit `I` | 14 prompts × 2 engines = 28 calls; 14*(.020000+.017375)=**$.523250 + X + H + I** | request/response envelope varies; synthetic guard may stop early, retries can start new scan; failed calls may be paid | 28 logical model calls for current template/engine set, not 42 or 84. No enforced $.50 all-in bound |
| OP18 report | stored report/history `I` | SQL dashboard + template `I + recipients*D` | repeated exports/history and recipients multiply resources | No server PDF render cost inferred; scheduling execution unproven |
| OP19 email/alerts | threshold check `I` | `sendAttempts*D+I` | failed/duplicate delivery costs unknown; outbox retry overhead | Need actual Brevo contract/delivery status |
| OP20 Google sync | stored data read `I` | pages*APIquota + SQL row batches + optional refresh `I+H` | GSC up to 4 data pages before row guard; GA4 up to 10 full data pages plus termination behavior; single replay after 401 per refresh logic | Quota units != USD; row/CPU/network costs not measured |
| OP21 public API/webhooks | auth/read `I` | webhook `H+I` | retries/target latency and payload volume | No AI charge; resource allocation required |
| OP22 preflight/canary | cached metadata `I` | metadata GET `H+I`; canary `R_64+I` | tool calls can dominate 64-output-token inference | Output cap alone no dollar ceiling |
| OP23 billing | balance/history SQL `I` | checkout/portal `H+I`; successful payment fee `f*revenue+b` | webhook retries dedupe grants but still use resources; disputes/refunds separately | Merchant actual contract UNVERIFIED |
| OP24 authentication | cached/security state `I` | hash/SQL/OAuth/password lookup/email `I+H+D` as invoked | abusive traffic, token refresh and delivery retries | Shared overhead; no model cost |
| OP25 publishing | validation reject `I` | per-target `P + optional G_review + I` | more targets/media/status reconciliation and user retries | Count actual re-verification in publishing processor; no generation charge unless invoked |
| OP26 storage | presign `I` | operations + byte-days + egress | large media, evidence retention, repeated downloads | <=5MiB monitoring evidence/object; total objects/days unbounded by this cap |
| OP27 performance memory | SQL read/ingest `I` | Buffer poll `P+I` | per-delivery polls and cluster recomputes multiply | No autonomous polling frequency established |
| OP28 dashboard | `I_hit` | `I_miss` | cache outage/stale refresh repeats SQL; no new paid sample | No production hit-ratio/resource measurements |
| OP29–30 platform/website | `I` even idle | ticks + health + content queries `I` | queue retry/log volume/abuse | Account invoice and volumes required |

The grader .523250 illustration shows real-envelope cost can exceed the synthetic expectation; it is not a claim the current guard actually executes all 28 requests with those exact estimates. With missing configured rates its accumulator uses .01/request, remains .325 after 28 calls, and could admit the full loop despite higher actual spend. Never add its synthetic .045 to measured request costs.

## Volume multiplication

Known provider subtotals only; no volume discount, free allowance, cache saving, inflation, infrastructure or unverified embedding tariff applied. Every column is an illustration at the specified constant envelope.

| Executions | OpenAI grounded sample .020000 | Gemini grounded sample .017375 | Studio .029250 + E | Explicit review .009750 | 100-page crawl .083000 allocated | Serper .001000 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | .020000 | .017375 | .029250 + 1E | .009750 | .083000 | .001000 |
| 10 | .200000 | .173750 | .292500 + 10E | .097500 | .830000 | .010000 |
| 100 | 2.000000 | 1.737500 | 2.925000 + 100E | .975000 | 8.300000 | .100000 |
| 1,000 | 20.000000 | 17.375000 | 29.250000 + 1,000E | 9.750000 | 83.000000 | 1.000000 |
| 10,000 | 200.000000 | 173.750000 | 292.500000 + 10,000E | 97.500000 | 830.000000 | 10.000000 |
| 100,000 | 2,000.000000 | 1,737.500000 | 2,925.000000 + 100,000E | 975.000000 | 8,300.000000 | 100.000000 |

Amounts are USD. Scale other operations by the exact formula above, not a fabricated generic request rate. Grader at .523250: 1/10/100/1k/10k/100k = $.523250/$5.232500/$52.325000/$523.250000/$5,232.500000/$52,325.000000 plus residuals. A 100-page crawl at incremental .0025 credits costs .250000, so the allocated-crawl column would be multiplied by .250/.083 if that tariff actually applies.

## Recurring fan-out, capacity and uncertainty

For homogeneous schedules: `samples = projects * prompts * engines * samplesPerContext * contextTuples * cycles`. Only multiply country count by language count when every Cartesian pair is scheduled. If settings represent one chosen country/language tuple per run, multiplier is one. For heterogeneous projects/targets, sum actual selections; do not multiply unrelated optional dimensions. Competitor count alone does not multiply model generation in existing monitoring.

Concrete monitoring input bounds in `server/src/validations/monitoring.validation.ts`: one engine per run/schedule request, <=100 prompt IDs, <=10 countries, <=10 languages, <=5 samples, and `boundBatch` rejects prompt×country×language×sample >500. Manual run **defaults to 3 samples**; schedules default to 1. These arrays create Cartesian selections in the reservation path. Multiple engines require summing their actual requests/schedules. Illustrations with sample=1 are explicit assumptions, not the manual-run default. Monitoring cadence supports daily/weekly/custom, custom interval >=60 and <=43,200 minutes; tenant minimum interval/credits can further constrain it.

Additional source bounds: crawler follows at most five redirects after the initial HTTP request (up to six network requests for one logical fetch) in `server/src/services/technical/firecrawl-crawler.ts`. Publishing schedule accepts <=20 distinct targets with <=10 media IDs each; uploaded media <=100MiB/file in `server/src/services/publishing/publishing.validation.ts`. `media.service.ts` copies pending to final public object and does not delete the pending object in that method: retention inventory must account for both until a separate cleanup is proven. A generation published to 20 new remote targets may cause 20 additional fact checks before sending (up to $.195000 for the typical-review envelope), separately from the initial included generation review; provider request/status/channel-discovery and media costs also remain.

At 30 daily cycles: 1 project ×10 prompts ×2 engines ×1 sample ×1 context =600 samples, 300 each OpenAI/Gemini → **$11.212500** known model/search subtotal. Weekly planning with 4 cycles gives 80 samples → **$1.495000**. Six explicitly scheduled contexts gives 3,600 samples → **$67.275000**, before retries/residuals.

Three independent samples multiply by three; ten projects by ten; twice daily by two. Hypothetical independent retry probability q, max 4 attempts: expected attempt factor `1+q+q²+q³`; q=.10 gives **1.111**, not 1.4. Correlated incidents require measured attempt distributions. Unknown paid outcomes may contribute expense without a completed sample. Cost per useful result = all attempt/resource costs / accepted results; undefined when denominator=0.

Source defaults (`server/src/config/env.ts`) configure 100 monitoring calls/day and 10s spacing. **The durable daily counter is per engine**, shared across tenants, in `monitoring_provider_state`; see `server/drizzle/0012_multi_engine_adapters.sql` and generated claim-run function in `0036_monitoring_request_queue.sql`. Thus 3,000 calls/30 days is a per-engine bound under those defaults, not a platform-wide total. Two configured engines could allow 6,000 starts/30 days before retries/availability/worker constraints. Node additionally coordinates request-queue global concurrency 1 and spacing via BullMQ (`monitoring.worker.ts`); Cloudflare consumer settings constrain its alternate runtime. The spacing-only theoretical upper bound for a serial 10s-start path is 8,640 starts/day, below which latency may constrain throughput; per-engine daily limits are much stronger for typical default use. Grader, canaries, Studio, embeddings and classification bypass these monitoring counters. None is a global USD cap. Planned 100,000 operations remain economic projections requiring explicit capacity configuration and testing.

## Validation refinements and dimensional rules

Recomputed all numeric examples with decimal arithmetic. No live usage distribution was supplied. The named low/typical/high envelopes are scenarios only; a low token envelope is not a guaranteed minimum charged request, and a four-identical-attempt scenario is not the expected retry distribution.

`H` and `I` must partition exclusive resources: H covers direct HTTP transport/processing resources assigned there; I excludes those same resources. In the operation table, `P` in the crawl row means page count (write `N_pages` in implementation); elsewhere publishing P means provider cost. `F` must be a **per-page rate** when multiplied by page count, or use `sum(actualCreditUnits*rate)` directly. These symbols are planning shorthand, not database column names or sufficient pricing contracts. Cache writes with different TTLs are separate disjoint partitions at their own rates.

If a root has both known and unknown child expenses, publish `{known_component_usd, total_usd:null, completeness:'partial'}`. Do not call its known subtotal a reconciled total. Confirmed zero-charge provider attempts require positive provider/account evidence. Studio examples assume a viable future embedding path: the current hardcoded model is shut down per [02](02_PROVIDER_PRICING.md), so these remain hypothetical generation economics, not an executable production benchmark. Rate-change projections keep the same hypothetical usage; they do not predict unchanged future token consumption or output quality.

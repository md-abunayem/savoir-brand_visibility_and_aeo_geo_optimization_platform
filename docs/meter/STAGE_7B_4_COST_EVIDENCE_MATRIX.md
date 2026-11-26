# Cost evidence matrix · 24 November 2026

Treat four levels separately. L1 is a published price for a specific SKU, tier, currency and date. L2 is an authorized contracted rate matched to the account and effective usage time. L3 is the provider's attempt receipt with disjoint quantities and optionally a reported charge. L4 is the resulting invoice or settlement line reconciled to the same account, period, SKU and currency. A returned cost can establish a reported amount without establishing an invoice match. For every operation here, real L2, L3 and L4 data were unavailable. Synthetic matches exercise the pipeline only.

| Operation | Known illustrative USD subtotal or calculation | Missing exposure and valuation rule |
|---|---|---|
| Direct Luna candidate | 2,000 uncached input + 500 output at 0.10/0.50 per million = 0.00045; one modeled $0.010 search makes 0.01045 | Search content, cache writes, variable actions, actual returned snapshot/tier. Direct GPT-4o at historical 2.50/10.00 gives 0.01000 tokens alone on identical input. Never price GPT-4o as Luna. |
| OpenRouter | Sum reported disjoint tokens x aggregator rate plus native searches, or retain provider-reported cost separately | Route-specific rates, upstream model, native fees, credit purchase fees. No account subtotal calculable. max_price is a filter. |
| Gemini monitoring | 2,000 x 0.75/M + 500 x 3.75/M = 0.003375. One modeled billed query adds 0.014 after shared allowance. | Subtract cached from ordinary input; sum candidates and disjoint thinking once. Query strings are metadata, not proof of a bill. Reconcile account-wide allowance and tool-token residual. |
| Studio, classification, review and grader | SDK generation with supplied facts has zero requested search actions; value its own measured input/output. Grader splits actual child provider attempts. | Batch retries, secondary reviews, tool-enabled grader calls and infrastructure. Aggregate by parent without duplicating child expenses; fixed-cost simulator coefficients are hypotheses. |
| Embedding | Charged input tokens x compatible embedding SKU rate | Missing counters, retired SKU, migration/retry and new storage cost. Leave amount null. |
| Serper | Example historical pack $50/50,000 = 0.001 per used credit at full utilization | Require returned credit count plus pack expiry/idle allocation. Missing credit count is unknown even for empty result. |
| DataForSEO | Historical Standard 0.0012 or Live stress 0.004 per successful modeled call. Live raw envelope/task cost is one reported amount. | Never sum overlapping envelope and task charges. Capture task status/ID for failed, partial and timed-out attempts. Standard requires new integration and account evidence. |
| Firecrawl | Example incremental $5/2,000 = 0.0025/credit | Match creditsUsed, pack balance, expiry and SKU. Allocate committed pack cost once across tenants; incremental overage only for excess. Retain unused pool expense. |
| Email, publishing, identity, billing, hosting, storage | Separate counts of deliveries, requests, bytes, retained byte-days, payment objects and compute time | Original contract currency, tier, fixed/idle allocation, fees, FX and period unresolved. Complete attributable amount null. |

Known subtotal = sum of evidenced quantity times effective rate for individually priced lines. Without an actual priced line, label the evidence absent. Never report zero actual spend. Any unresolved consumed component leaves total, actual contribution and actual margin null. For example a known $0.00045 token scenario plus an unknown search amount has a $0.00045 floor and null total. Preserve account, effective UTC timestamp, original currency, attempt/root/tenant linkage and rate version. Failed billed attempts may increase expense while their customer units are released.

**Benchmark reproduction.** Base = 1.20 x (0.01045 + 0.017375 + 0.001 + 0.0012) = **0.036030**. Stress = 1.10 x (0.02045 + 0.031375 + 0.001 + 0.004) = **0.0625075**. Historical mixed-route scenarios use direct Luna and baseline Standard, neither certified here. Public price verification supplied no new actual expense input for any of the 24 plans. Preserve all 24 [scenario results](STAGE_7B_3_PROFITABILITY_GUARDRAILS.md) and null actual totals.

**High risk and exit.** FinOps should first obtain consent and effective account rate evidence, next match observations and reconcile invoices, then rerun server calculator.ts with a successor rate card. Keep requested and returned models separate and isolate ambiguous receipts. Public price references checked 2026-11-24: [OpenAI](https://developers.openai.com/api/docs/pricing), [Gemini](https://ai.google.dev/gemini-api/docs/pricing), [OpenRouter search](https://openrouter.ai/docs/guides/features/plugins/web-search), [Serper](https://serper.dev/), [Firecrawl](https://www.firecrawl.dev/pricing).

## Public-price route sensitivity

The vendor lists Standard normal, priority and Live at $0.0012, $0.0024 and $0.004 per SERP page respectively. Same product family, different execution methods. [DataForSEO AI Mode pricing](https://dataforseo.com/pricing/google-serp/google-ai-mode-serp-api), checked 2026-11-24.

This diagnostic changes only the v4 model-token and SERP-method coefficients. It holds calls, token counts, feature use, fees and all remaining assumptions constant. Under the published GPT-4o text example, $0.01000 token cost replaces $0.00045; using Live instead of Standard adds $0.0028 before retries. Base cost therefore increases by $0.01482 per cycle. Stress already models Live, so stress cost increases by $0.010505 per cycle. Search-content tokens remain unpriced in this sensitivity. Subtract each increment from the corresponding historical contribution. All actual account totals remain NULL. This table is a route comparison, not a candidate revision.

| Candidate | Conditional base cost USD | Conditional stress cost USD | Conditional base contribution USD |
|---|---:|---:|---:|
| Individual Brand Free | 0.47670 | 0.686025 | -0.47670 |
| Individual Brand $5 | 0.88180 | 1.264100 | 3.63820 |
| Individual Brand $9 | 2.08460 | 3.003325 | 6.29140 |
| Individual Brand $19 | 5.19120 | 7.526900 | 12.82480 |
| Individual Brand $29 | 8.40625 | 12.2665625 | 19.24975 |
| Individual Brand $39 | 11.91875 | 17.5071875 | 25.37725 |
| Individual Brand $49 | 14.93575 | 22.4874375 | 32.00025 |
| Individual Brand $69 | 21.50650 | 32.323625 | 44.70950 |
| Individual Brand $99 | 32.23975 | 48.7604375 | 62.89625 |
| Individual Brand $149 | 48.72675 | 73.9231875 | 94.60925 |
| Individual Brand $199 | 64.59400 | 98.580500 | 126.94200 |
| Individual Brand $249 | 80.05000 | 123.712500 | 159.68600 |
| Individual Brand $349 | 112.22300 | 174.207250 | 223.91300 |
| Agencies / Companies $49 | 13.45750 | 20.201875 | 33.47850 |
| Agencies / Companies $99 | 25.57500 | 38.353750 | 69.56100 |
| Agencies / Companies $149 | 41.84050 | 62.496625 | 101.49550 |
| Agencies / Companies $199 | 57.96400 | 86.929250 | 133.57200 |
| Agencies / Companies $299 | 88.56900 | 132.484250 | 199.36700 |
| Agencies / Companies $399 | 120.13500 | 180.518750 | 264.20100 |
| Agencies / Companies $499 | 150.60250 | 227.273125 | 330.13350 |
| Agencies / Companies $599 | 181.01150 | 274.197375 | 396.12450 |
| Agencies / Companies $799 | 245.03100 | 373.515750 | 524.90500 |
| Agencies / Companies $999 | 304.13250 | 466.443125 | 658.60350 |
| Agencies / Companies $1,499 | 453.10500 | 694.716250 | 991.63100 |

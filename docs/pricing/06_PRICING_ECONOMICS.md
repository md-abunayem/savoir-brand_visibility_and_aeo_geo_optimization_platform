# Preliminary pricing economics

Date: 2026-11-21. **No final commercial prices proposed.** Current constants are documented, not endorsed. All workloads/usage costs here are ILLUSTRATIVE; complete variable COGS remains unavailable. `U` is unresolved cost (infrastructure, embeddings, extra search content, failure/retry spend, unpriced fees). Any table omitting `U` is a known-component floor, not a sufficient selling price.

## Margin is not markup

For complete variable cost C and target gross margin g: `price = C/(1-g)`. Multipliers: 50%=2; 60%=2.5; 70%=10/3; 75%=4; 80%=5. A 100% markup is 50% margin. Round customer prices only after calculating the complete period/pack cost, not each token.

When payment fees are included in COGS and fee is `f*price+b`: `price=(C+b)/(1-g-f)`, valid only when denominator positive. For one invoice covering many operations, apply fixed b once, not per operation. If recurring billing adds rate h, denominator becomes `1-g-f-h`. Merchant country, discounts, tax, FX and billing product fees remain **UNVERIFIED**.

[Stripe's public domestic-card example](https://stripe.com/pricing) is 2.9% +$.30, not a confirmed Savoir contract. At C=$10 and g=70%, price without fees=$33.333333; with f=.029 and b=.30, price=$38.007380 (rounded display), using denominator .271. Refund/dispute/FX and recurring Billing costs are additional when applicable. Taxes collected are not contribution revenue; recognize net revenue consistently.

## Candidate feature floors by margin

Each cost is a scenario from [03](03_UNIT_COST_ANALYSIS.md), with no retry or shared-infrastructure allowance and no transaction fees. Complete floor adds `U/(1-g)` to each cell. USD displayed to six decimals; repeating results rounded half-up. These are feature execution costs, not the price for a raw HTTP request.

| Feature unit / known component C | 50% | 60% | 70% | 75% | 80% |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenAI monitoring sample .020000 | .040000 | .050000 | .066667 | .080000 | .100000 |
| Gemini monitoring sample .017375 | .034750 | .043438 | .057917 | .069500 | .086875 |
| Serper sample .001000 | .002000 | .002500 | .003333 | .004000 | .005000 |
| Grader fresh scan .523250 | 1.046500 | 1.308125 | 1.744167 | 2.093000 | 2.616250 |
| 100-page basic audit .083000 allocated | .166000 | .207500 | .276667 | .332000 | .415000 |
| 100-page audit .250000 incremental extras | .500000 | .625000 | .833333 | 1.000000 | 1.250000 |
| Studio document .029250, embedding excluded | .058500 | .073125 | .097500 | .117000 | .146250 |
| Explicit semantic review .009750 | .019500 | .024375 | .032500 | .039000 | .048750 |
| Question classification per 25 .004875 | .009750 | .012188 | .016250 | .019500 | .024375 |

Provider route differences require separate cost sensitivity inputs; whether customer allowances/weights differ is OPEN (D01/D16), even when the customer sees one credit. OpenRouter, memory, comparison, publishing, reports and integration sync cannot receive a numeric margin price until their complete rates/resources are measured. For each of those candidate units use the same parallel floor vector `(2C,2.5C,10C/3,4C,5C)` with its respective formula in 03. Bundling local dashboard/analytics/template operations is a proposed product policy; zero model tariff does not justify calling total service COGS zero.

## Current implemented entitlements and saturation risk

Source: `server/src/services/billing/stripe.adapter.ts`, `billing.service.ts`, fulfillment SQL. Actual Stripe Price objects and recurring invoices were not inspected.

| Existing tier | Display monthly USD | Monitoring / crawl credits | Prompt constant | Full monitoring allocation at .020000 | Contribution after only that model/search subtotal |
| --- | ---: | ---: | ---: | ---: | ---: |
| Starter | 99 | 2,000 / 500 | 100 | 40.000000 | 59.000000 (59.595960%) |
| Growth | 299 | 8,000 / 2,000 | 500 | 160.000000 | 139.000000 (46.488294%) |
| Enterprise | 899 | 30,000 / 10,000 | 5,000 | 600.000000 | 299.000000 (33.259177%) |

These are optimistic contribution figures, **not complete gross margins**, because crawl/content/resources/payment fees/failures are excluded. At the .070480 high OpenAI envelope full allocations cost $140.960000/$563.840000/$2,114.400000 before residuals; loss can occur before full allowance use. Prompt constants are not proof every path enforces those limits.

100 prompts ×2 engines ×30 daily cycles=6,000 samples, exceeding Starter 2,000 credits. The source daily limit is per engine across tenants: 100/day permits 3,000 starts/engine/30 days, so two engines could theoretically admit this 6,000-start workload with no retry headroom, before worker/provider availability constraints. This corrects the earlier description of a global 3,000/month cap. Growth/Enterprise allowance feasibility depends on the actual engine mix and shared tenant contention, not a single invented aggregate limit. Capacity, successful observations and allowances are distinct; a larger plan does not increase provider quotas or worker capacity.

## Activity mixes: customers do not use everything equally

30-day planning month. Samples split equally between OpenAI/Gemini at typical grounded envelopes; blended sample subtotal .0186875. Crawl column assumes basic Firecrawl annual Standard full-utilization allocation .000830/page; it is not marginal overage. Studio .029250/document excludes embeddings. No separate charge/cost for initial Studio fact review. Every row adds U; report/email/publishing costs remain separate when exercised.

| Workload archetype | Project/prompt/engine/sample/context/cycle choices | Samples | Crawled pages | Studio documents | Known monthly subtotal |
| --- | --- | ---: | ---: | ---: | ---: |
| Low activity / potential free trial | 1×5×2×1×1×4 weekly cycles | 40 | 25 | 0 | .747500+.020750 = **.768250 + U** |
| Active single-brand / Starter input | 1×10×2×1×1×30 daily | 600 | 100 | 8 | 11.212500+.083000+.234000 = **11.529500 + U** |
| Growth research team | 3×20×2×1×1×30 | 3,600 | 600 | 40 | 67.275000+.498000+1.170000 = **68.943000 + U** |
| Agency portfolio | 10×30×2×1×1×30 | 18,000 | 2,000 | 120 | 336.375000+1.660000+3.510000 = **341.545000 + U** |
| High-use enterprise | 20×50×2×3×2 explicit contexts×30 | 360,000 | 10,000 | 500 | 6,727.500000+8.300000+14.625000 = **6,750.425000 + U** |

These are planning workloads, not claims of supported/default capacity. The last row substantially exceeds current plan credits and worker budgets. At 100 customers use a weighted mix of observed cohorts rather than multiply the enterprise row by every customer. Example 70 active-single-brand +25 Growth +5 Agency = `70*11.529500+25*68.943000+5*341.545000 = $4,238.365000 + sum(U)` monthly known subtotal, no unobserved cohort assumed to be real.

## Inputs for future plan decisions

| Plan concept | Implemented status | Inputs and economic controls to resolve |
| --- | --- | --- |
| Free | No billing tier named free in current PlanTier | Bounded lifetime or monthly samples/pages, restricted tool/provider mix, public grader acquisition cap, fraud/rate limit and expiry; use low-activity cost scenario, no unlimited background generation |
| Starter | Implemented constants above | One active project assumption needs explicit entitlement decision; track expected versus 100% credit use, cadence, model/tool mix, crawl utilization, content/review allowance and payments |
| Growth | Implemented | Several projects, team seats, multiple contexts, report/sync cadence, provider-weighted spend and reserved queue capacity |
| Agency | Proposed; not implemented PlanTier | Portfolio/root tenant, project-specific attribution, consolidated invoices, shared allowance/fairness, client branding/reports, no cross-tenant evidence reuse |
| Enterprise | Implemented display tier, contract terms unverified | Exact negotiated models/locales/samples, throughput/SLA, regions/retention, dedicated capacity/support, account-specific tariffs and commitment floors |
| Credit top-up | Implemented $50/1,000 monitoring credits | Cost weight/model mix, balance authority, fulfillment idempotency, expiration/rollover/refund policy, fees and outstanding-credit liability |

## Top-ups and sensitivity

Current pack gross revenue=$50, unit revenue=$.05/monitoring credit. At 1,000 typical OpenAI samples subtotal=$20, leaving $30/60% before other costs. With only illustrative Stripe domestic-card fee=$1.75, remainder=$28.25/56.5% before residuals. At 1,000 high-envelope OpenAI samples subtotal=$70.48 → loss=$20.48 before fees, $22.23 after that illustrative fee. $50 pack at 70% margin after .029 rate +.30 fixed fee permits `C <=50*(1-.70-.029)-.30 = $13.25`, only $.013250/credit; .020000 typical OpenAI subtotal already exceeds it.

At no transaction fee, 70% target and .020000 known sample cost, $99 supports at most1,485 samples **before** other variable cost; $299 →4,485; $899 →13,485. Residual cost lowers these limits. For complete period cost C, required contribution to cover fixed platform expense F is `revenue - C - paymentFees >= F`; customer break-even count for identical cohort contribution k is `ceil(F/k)` only if k>0. F remains UNVERIFIED; no fabricated break-even count.

Sensitivity tests before commercial approval: all allowances used; Gemini token rate doubling January 2027; 3 searches/answer; output at cap; four monitoring attempts; repeated Studio review and per-target publish verification; cold cache; high retention/video egress; expired unused vendor packs; declining quality acceptance; correlated outage; account free allowance exhausted. **Only the Gemini token component doubles** in this two-provider illustration; the blended total does not double: `.5*(.020000+.020750)=.020375`, versus .0186875 now, at the same request envelope. This forward scenario applies only before the cited GPT-4o retirement and requires a separate post-retirement model scenario; no uninterrupted future 4o service is assumed. Per-customer profit requires both usage mix and total variable infrastructure, never token markup alone.

## Commercial status clarification

The feature floor table is a what-if comparison, not approval of billability, credit weight or a price. A different provider cost creates a sensitivity input; **whether it changes customer credits remains an open product decision** ([D01/D16](11_OPEN_DECISIONS.md)). Current monitoring charges one credit for succeeded/refused run regardless of engine. Subscription grants currently accumulate without a discovered expiry job; that observed behavior is not a finalized rollover promise. Automatic recharge, refunds, tax calculation and proration are not established by these projections. Studio's embedding dependency is lifecycle-blocked; projected Studio costs assume that dependency is resolved in a future approved change.

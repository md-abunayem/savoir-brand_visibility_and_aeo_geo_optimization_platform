# PROFITABILITY GUARDRAILS - PROPOSED

| Candidate | USD | Base cost | Stress cost | Fee | Base contribution | Stress contribution | Base margin | Stress margin | Minimum USD | Target | Base attempts per engine |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| brand-free | 0 | 0.44706 | 0.665015 | 0 | -0.44706 | -0.665015 | n/a | n/a | 2.83 | subsidy | 2.4 |
| brand-5 | 5 | 0.76324 | 1.18006 | 0.48 | 3.75676 | 3.33994 | 75.14% | 66.80% | 4.03 | meets | 9.6 |
| brand-9 | 9 | 1.69928 | 2.730195 | 0.624 | 6.67672 | 5.645805 | 74.19% | 62.73% | 7.58 | meets | 31.2 |
| brand-19 | 19 | 4.12416 | 6.77054 | 0.984 | 13.89184 | 11.24546 | 73.11% | 59.19% | 16.76 | meets | 86.4 |
| brand-29 | 29 | 6.55375 | 10.9534375 | 1.344 | 21.10225 | 16.7025625 | 72.77% | 57.60% | 25.97 | meets | 150 |
| brand-39 | 39 | 9.32525 | 15.6688125 | 1.704 | 27.97075 | 21.6271875 | 71.72% | 55.45% | 36.46 | meets | 210 |
| brand-49 | 49 | 12.04585 | 20.4389625 | 2.064 | 34.89015 | 26.4970375 | 71.20% | 54.08% | 46.77 | meets | 234 |
| brand-69 | 69 | 17.2087 | 29.277175 | 2.784 | 49.0073 | 36.938825 | 71.03% | 53.53% | 66.33 | meets | 348 |
| brand-99 | 99 | 25.79305 | 44.1907625 | 3.864 | 69.34295 | 50.9452375 | 70.04% | 51.46% | 98.84 | meets | 522 |
| brand-149 | 149 | 39.01965 | 67.0424125 | 5.664 | 104.31635 | 76.2935875 | 70.01% | 51.20% | 148.94 | meets | 786 |
| brand-199 | 199 | 52.1452 | 89.7563 | 7.464 | 139.3908 | 101.7797 | 70.05% | 51.15% | 198.66 | meets | 1008 |
| brand-249 | 249 | 65.23 | 113.2075 | 9.264 | 174.506 | 126.5285 | 70.08% | 50.81% | 248.22 | meets | 1200 |
| brand-349 | 349 | 91.7714 | 159.71035 | 12.864 | 244.3646 | 176.42565 | 70.02% | 50.55% | 348.76 | meets | 1656 |
| agency-49 | 49 | 11.2345 | 18.626125 | 2.064 | 35.7015 | 28.309875 | 72.86% | 57.78% | 43.70 | meets | 180 |
| agency-99 | 99 | 21.129 | 35.20225 | 3.864 | 74.007 | 59.93375 | 74.75% | 60.54% | 81.18 | meets | 360 |
| agency-149 | 149 | 33.9859 | 56.928975 | 5.664 | 109.3501 | 86.407025 | 73.39% | 57.99% | 129.88 | meets | 636 |
| agency-199 | 199 | 46.9972 | 79.15555 | 7.464 | 144.5388 | 112.38045 | 72.63% | 56.47% | 179.16 | meets | 888 |
| agency-299 | 299 | 71.6742 | 120.50855 | 11.064 | 216.2618 | 167.42745 | 72.33% | 56.00% | 272.63 | meets | 1368 |
| agency-399 | 399 | 97.905 | 164.76125 | 14.664 | 286.431 | 219.57475 | 71.79% | 55.03% | 371.99 | meets | 1800 |
| agency-499 | 499 | 123.1855 | 207.838875 | 18.264 | 357.5505 | 272.897125 | 71.65% | 54.69% | 467.75 | meets | 2220 |
| agency-599 | 599 | 148.5557 | 251.191425 | 21.864 | 428.5803 | 325.944575 | 71.55% | 54.41% | 563.85 | meets | 2628 |
| agency-799 | 799 | 202.6458 | 343.47145 | 29.064 | 567.2902 | 426.46455 | 71.00% | 53.37% | 768.74 | meets | 3432 |
| agency-999 | 999 | 253.0035 | 430.200875 | 36.264 | 709.7325 | 532.535125 | 71.04% | 53.31% | 959.49 | meets | 4140 |
| agency-1499 | 1499 | 374.559 | 639.03975 | 54.264 | 1070.177 | 805.69625 | 71.39% | 53.75% | 1419.93 | meets | 6360 |

## How to read the 24 scenarios

All amounts are USD per candidate grant period. The fee is the single payment estimate used in both scenarios. Read each row alongside its identically named entitlement row. The server's parseCatalog verified the CSV manifest and counts. Each snapshot was passed to benchmarkPlan with its segment and decimal price, then to simulate(plan, benchmarkCard). Rate version 1 and as-of 2026-11-23 describe a frozen hypothetical scenario. No database or merchant lookup is involved.

Contribution is price less modeled provider/resource costs and payment fees. Contribution margin divides that difference by price. At zero revenue margin is undefined. Minimum is the higher of the server's two target prices, rounded up by scenario. For recurring benchmark pricing the floor is (modeled cost + fixed fee) / (1 - percentage fees - target margin). Free's minimum is diagnostic under its zero-payment assumption, not a proposed sale price. The $5 pass benchmark inherits the v4 fee scenario; confirm actual one-time fee applicability separately.

Brand $49 baseline uses 195 cycles x $0.03603 + 300 pages x $0.0025 + 5 docs x $0.08 + 1 scan x $0.75 + 3 reviews x $0.04 + $3 allocated infrastructure = $12.04585. Less $2.064 fees leaves $34.89015; stress leaves $26.4970375. Agency $299 has $71.6742 base cost and $11.064 fees. Both depend on the modeled mix. Nonuniform engine use, tool calls, exhausted shared allowances, support tickets, retention, FX, disputes and acquisition costs can consume the modeled headroom.

**Capacity and operating cost.** The last column is per-customer demand per engine assuming 1.2 attempts, one locale and sample. Compare with 100/day x 30 = 3,000 attempts per engine across all tenants before other bookings. Agency $799, $999 and $1,499 each exceed this modeled supply even alone. A seven-day pass has a shorter delivery window. Node's serial queue also bounds aggregate throughput across engines. Actual available capacity and support coverage for every row are unverified. Require measured p95 service time, worker concurrency, quota windows, other demand, queue-delay target and staffing costs. Reserve headroom for retries and outages. No priority response time or throughput commitment.

**Proposed financial gate.** Use configurable defaults of 70% base and 50% stress contribution, after full-cost reconciliation and worst allowed mix. Free is an explicitly capped acquisition loss. Reject negative contribution on paid plans, unknown required costs, failed capacity, or unapproved features. Keep known subtotal and set actual total/margin/floor to null when evidence is missing. Invoice-proven provider SKUs, storage, shared pack utilization, labor, acquiring and Billing fees remain unknown across all rows. Apply shared allowances once across the whole cohort. Recompute before approval and on rate change. A time-limited acquisition subsidy needs Product and Finance signatures, maximum enrollments and aggregate loss, expiry and stop threshold. No override for unknown exposure, isolation or payment readiness.

**Conditional pilot shortlist.** Review Brand $49 and Agency $49 first, with a bounded Free preview only under an approved acquisition cap. Their baseline demands are 234 and 180 attempts per engine per period; their audiences and quotas differ. Open no slots until staffing, merchant, engine eligibility and budget gates pass. Defer the pass and higher-volume variants until support load and acquisition economics are measured. Full simulated four-engine coverage cannot be advertised today.

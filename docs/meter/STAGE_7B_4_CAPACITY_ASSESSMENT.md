# Capacity assessment

Synthetic admission model, one 30-day window. For each plan and cohort, the cell gives attempted calls / calls above supply **on each of four engines separately**. A useful equal-mix observation requires 1.20 attempted calls on average. Supply is 3,000 attempts per engine. A deficit of 120 attempts therefore implies about 100 unfulfilled observations on that engine. The four columns are alternative homogeneous cohorts sharing one engine pool, not additive allocations. Max useful cycles = floor(minimum remaining per-engine supply / 1.20). Fractional attempts are planning expectations.

| Candidate | 1 tenant | 10 tenants | 100 tenants | 1,000 tenants |
|---|---:|---:|---:|---:|
| brand-0 | 2.4 / 0.000000 | 24 / 0.000000 | 240 / 0.000000 | 2400 / 0.000000 |
| brand-5 | 9.6 / 0.000000 | 96 / 0.000000 | 960 / 0.000000 | 9600 / 6600.00 |
| brand-9 | 31.2 / 0.000000 | 312 / 0.000000 | 3120 / 120.00 | 31200 / 28200.00 |
| brand-19 | 86.4 / 0.000000 | 864 / 0.000000 | 8640 / 5640.00 | 86400 / 83400.00 |
| brand-29 | 150 / 0.000000 | 1500 / 0.000000 | 15000 / 12000.00 | 150000 / 147000.00 |
| brand-39 | 210 / 0.000000 | 2100 / 0.000000 | 21000 / 18000.00 | 210000 / 207000.00 |
| brand-49 | 234 / 0.000000 | 2340 / 0.000000 | 23400 / 20400.00 | 234000 / 231000.00 |
| brand-69 | 348 / 0.000000 | 3480 / 480.00 | 34800 / 31800.00 | 348000 / 345000.00 |
| brand-99 | 522 / 0.000000 | 5220 / 2220.00 | 52200 / 49200.00 | 522000 / 519000.00 |
| brand-149 | 786 / 0.000000 | 7860 / 4860.00 | 78600 / 75600.00 | 786000 / 783000.00 |
| brand-199 | 1008 / 0.000000 | 10080 / 7080.00 | 100800 / 97800.00 | 1008000 / 1005000.00 |
| brand-249 | 1200 / 0.000000 | 12000 / 9000.00 | 120000 / 117000.00 | 1200000 / 1197000.00 |
| brand-349 | 1656 / 0.000000 | 16560 / 13560.00 | 165600 / 162600.00 | 1656000 / 1653000.00 |
| agency-49 | 180 / 0.000000 | 1800 / 0.000000 | 18000 / 15000.00 | 180000 / 177000.00 |
| agency-99 | 360 / 0.000000 | 3600 / 600.00 | 36000 / 33000.00 | 360000 / 357000.00 |
| agency-149 | 636 / 0.000000 | 6360 / 3360.00 | 63600 / 60600.00 | 636000 / 633000.00 |
| agency-199 | 888 / 0.000000 | 8880 / 5880.00 | 88800 / 85800.00 | 888000 / 885000.00 |
| agency-299 | 1368 / 0.000000 | 13680 / 10680.00 | 136800 / 133800.00 | 1368000 / 1365000.00 |
| agency-399 | 1800 / 0.000000 | 18000 / 15000.00 | 180000 / 177000.00 | 1800000 / 1797000.00 |
| agency-499 | 2220 / 0.000000 | 22200 / 19200.00 | 222000 / 219000.00 | 2220000 / 2217000.00 |
| agency-599 | 2628 / 0.000000 | 26280 / 23280.00 | 262800 / 259800.00 | 2628000 / 2625000.00 |
| agency-799 | 3432 / 432.00 | 34320 / 31320.00 | 343200 / 340200.00 | 3432000 / 3429000.00 |
| agency-999 | 4140 / 1140.00 | 41400 / 38400.00 | 414000 / 411000.00 | 4140000 / 4137000.00 |
| agency-1499 | 6360 / 3360.00 | 63600 / 60600.00 | 636000 / 633000.00 | 6360000 / 6357000.00 |

**Workload sensitivity.** One sample and one actual market pair per engine consume one cycle. For a fixed prompt schedule multiply by market-pair count x samples x prompts x occurrences; two locales and three samples imply 6x demand, or one sixth the prompt coverage within fixed credits. Do not multiply an already exhausted credit budget twice. For unequal mix, accepted engine observations <= floor(units/weight); demand multiplies by the route-specific attempt factor. The v4 stress *cost* scenario uses 1.10 attempts with more tool calls. Outage planning should separately model the four-attempt ceiling. Free/pass demand must also fit the seven-day window (700 hypothetical attempts/engine).

**Enforcement.** MONITORING_DAILY_CALL_LIMIT defaults to 100, configurable 1?100000. SQL claim locks per-engine state, resets the UTC daily counter and applies spacing/backoff before leasing. This is shared provider-state accounting, not 100 calls per tenant. Native Node request queue sets BullMQ global concurrency to one; wrangler.jsonc configures single-message, single-concurrency consumers and three queue retries. Both dispatch through database gates. Delivery retry and an actual vendor request are different quantities. Provider preflights, grader, canaries and other features may compete outside monitoring's accounting. Replica counts and queue settings cannot simply be added across runtimes.

**High deployment uncertainty.** The Node DB pool config sets max 10 per pool. Fleet aggregate connections, PostgreSQL/Hyperdrive limits, locks, Redis retention and bytes/job, S3 bytes/evidence and retention, Firecrawl prepaid pack balance, quotas and reset times are unverified. Measure queue delay and p95 service duration, backlog age, expiry releases, connections and resource headroom. Effective throughput is bounded by the minimum of engine cap, vendor quota, spacing and shared worker seconds divided by service time. Daily totals alone cannot prove on-time scheduled work.

Platform Engineering should first obtain approved redacted deployment limits, then replay representative arrivals against synthetic slow and failing providers. Reserve platform headroom, bound attempts, allocate tenant concurrency fairly, enforce per-tenant and global caps atomically, and expose delayed scheduling before taking new bookings. Accept only if the mixed cohort meets signed queue-latency and cost ceilings during bursts and recovery. These calculations are a deterministic workload model, not a measured production load test.

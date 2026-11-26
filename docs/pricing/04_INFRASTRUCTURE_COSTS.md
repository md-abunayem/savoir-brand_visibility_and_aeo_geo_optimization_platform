# Infrastructure cost drivers and allocation

Date: 2026-11-21. No provider console, invoice, database, Redis or deployed telemetry was accessed. Configuration proves supported topology and checked-in limits; it does not prove active account tiers. Historical evidence in [infrastructure review](../performance/INFRASTRUCTURE_REVIEW.md) identifies reachable Cloudflare frontend/API on its earlier review date; this audit did not reprobe them.

Refinement verification, 2026-11-21: rechecked the official Workers, Queues and Neon pricing URLs below; the numeric examples still use published list rates, not a measured Savoir bill. No vendor invoice or live resource quantity was obtained. `http.fetches` wall time cannot be substituted for Worker CPU, nor query wall time for billed Neon CU-hours.

## Runtime alternatives

| Resource | Source and observed configuration | Variable drivers / missing deployment inputs |
| --- | --- | --- |
| Cloudflare API Worker | `server/wrangler.jsonc`, `server/cloudflare/worker.ts`, `runtime.ts`; node compatibility, CPU limit 300,000ms, per-invocation infrastructure, pool max 3, close via waitUntil | Requests, CPU, scheduler/consumer invocation and logs; waiting on upstream latency is not itself equal CPU. No Hyperdrive binding found. Actual request/CPU/plan/included allowance usage missing |
| Frontend Worker/OpenNext | `client/wrangler.jsonc`, `client/open-next.config.ts`, `client/public/_headers` | Page/SSR/rewrite/asset requests, CPU, CDN hits. One browser navigation may cause several frontend/API invocations; do not equate pageviews with requests |
| Cloudflare Queues | `server/wrangler.jsonc`, `server/src/jobs/cloudflare-queue.ts`; platform/monitoring queues, batch/concurrency 1, retries 3, DLQ | Write/read/delete operations by message size, retry reads, DLQ writes, consumer CPU; count queue operations and Worker CPU separately as different invoice SKUs |
| Durable Object state | `server/cloudflare/state.ts`, `runtime.ts`; SECURITY_STATE SQLite classes for counters/values/alarms | Object requests, duration, SQLite row reads/writes/storage and alarms. Redis-compatible facade does not imply deployed ioredis billing. Exact DO tariff/account allocation UNVERIFIED; [official rates](https://developers.cloudflare.com/durable-objects/platform/pricing/) |
| PostgreSQL / Neon | `server/src/db/`, `server/src/services/infrastructure.service.ts`, Cloudflare runtime; docs identify Neon, Docker provisions Postgres 16 locally | CU-hours/active time, branch/storage/index/vector/WAL/backup retention, transfer; query count is an allocation proxy, not a Neon invoice SKU. Account plan, region, CU size, active duration, extensions and autosuspend unknown |
| Node server/BullMQ alternative | `server/src/index.ts`, `server/src/workers/`, `server/src/jobs/connection.ts`, `server/compose.backend.yaml`, `compose.dev.yaml`, `compose.yaml`, `Dockerfile` | Host instance/RAM/CPU/disk/network plus Redis persistence/commands and worker processes. Default pool max 10. No basis to assert deployed Render/Vercel bill. Do not sum this hosting stack with Cloudflare as if both active |
| Redis/dashboard cache | `server/src/services/dashboard-cache.ts`, `infrastructure.service.ts`, env schema | Memory GB-hours, persisted job/result data, command rates, network and optional separate dashboard endpoint. Cache locks/invalidations/poll loops cost commands. Redis tariff and active cache wiring unknown |
| S3-compatible evidence/private/public media | monitoring `evidence.ts`, publishing `media.service.ts`, infra/runtime | PUT/GET/HEAD/COPY/DELETE, bytes retained and served, lifecycle/versioning, egress between regions/clouds. Vendor/region/storage class not proven. S3 protocol does not identify AWS S3 or R2 billing |
| Tracing/logging | `server/src/observability/trace.ts`, `postgres.ts`, `bullmq.ts`, `service.ts`, logger; Cloudflare observability enabled | Events ingested, retention/query, request/DB/provider/queue spans. Existing duration/count traces are not invoice-grade cost events. Actual log volume/sampling/export/paid sink unknown |
| Firecrawl, Brevo, Buffer, payments | provider files in [02](02_PROVIDER_PRICING.md) | Direct vendor usage versus fixed subscription/allowance allocation. Same Firecrawl invoice cannot be expensed as full subscription plus full allocated per-credit cost in consolidated COGS |

## Public tariff examples, not a deployed bill

Public sources checked 2026-11-21. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) lists Standard $5/month, 10M requests and 30M CPU-ms included, excess $.30/M requests and $.02/M CPU-ms. Model account-level total as:

`W = 5 + max(0,requests-10,000,000)*.30/1e6 + max(0,cpu_ms-30,000,000)*.02/1e6`.

This covers those SKUs only, not all Cloudflare products. Apply shared allowances once across the relevant account, not once per tenant or Worker. CPU limit 300,000ms is a ceiling setting, not actual usage.

[Queues pricing](https://developers.cloudflare.com/queues/platform/pricing/) lists 1M paid-plan operations/month included, $.40/M excess; units are 64KB message chunks (including metadata). For a small successfully delivered message, approximately write+read+delete =3 operations. Additional reads/retries/DLQ paths add units. `Q = max(0,operations-1e6)*.40/1e6` for those operations, plus any other applicable SKU. Example 100k small successful messages →300k operations →$0 operations overage **if all account allowance remains**; 1M such messages →3M ops →$.800000 excess. Consumer compute remains separate.

[Neon pricing](https://neon.com/pricing) lists Launch $.106/CU-hour, Scale $.222/CU-hour. Illustrative .25 CU active 720 hours →180 CU-hours →$19.080000 Launch compute only. Same .25 CU active 90 hours →22.5 CU-hours →$2.385000. Neither is measured deployed usage. Storage/branch/backup/transfer fees require exact current plan and quantities; no fixed Savoir Neon monthly bill can be asserted.

## Idle and recurring overhead

`server/cloudflare/worker.ts` minute cron always enqueues technical ticks; email, monitoring and publishing ticks require their respective enable flags. 30 days →43,200 cron events. With all three flags enabled, four messages/event →172,800 tick messages → **518,400 queue operations** at three small-message operations each; with all three disabled, 43,200 technical messages →129,600 operations. Add cron/consumer invocations, DB role checks/state and real work. Deployment flags are unverified. No customer credit should be charged just because a tick ran.

Node monitoring/email ticks every 5s imply 518,400 scans/process in 30 days if continuously active; technical 60s →43,200 scans; heartbeat 10s →259,200 beats/worker. Publishing dispatch timer and queue polling add work. These are alternative-runtime counts, not additive to the Cloudflare estimate. Real feature schedules, not scan frequency, determine model requests/crawl pages.

Monitoring sample storage upper-envelope example: 100,000 evidence objects ×5MiB cap =524,288,000,000 bytes, about488.28125GiB. This is a **capacity bound**, not expected object size; average 100KiB would instead be10,240,000,000 bytes (~9.53674GiB). Retention days, extra lease/version objects, GETs/HEADs and user media must be measured. No established automatic retention policy should be invented.

## Expense classes and allocation

**A Direct variable:** actual provider attempts, paid search/grounding, embeddings, Firecrawl consumed credits/overage, email delivery where metered, payment transaction fees, attributable object operations/egress. Attribute tenant/project/root operation where known. Public grader marketing spend and platform canaries use platform cost center rather than an arbitrary customer.

**B Shared variable:** DB compute/transfer, API/worker CPU, queues/DO, log ingestion and cache operations. First compute the actual account invoice after shared allowances. Allocate each homogeneous resource pool by measured usage weight: `allocation(t,pool)=poolInvoiceVariable*weight(t)/sum(weight)`. Prefer CPU-ms, DB query execution-ms/rows/bytes, queue operations, retained byte-days and egress bytes to plain request count. Keep unmapped usage in `platform.unallocated`; never force it into a convenient tenant.

**C Fixed:** base hosting/subscription minimums, committed vendor packs, reserved capacity, observability subscriptions and support agreements. Actual amounts **UNVERIFIED**. Maintain a separate fixed-overhead contribution view. A minimum pack is fixed committed expense plus marginal extra credits; unused capacity is platform idle expense. Feature fully-loaded allocation can distribute the pack but must reconcile exactly to invoice without adding it again.

For byte-day storage: `cost(t)=invoiceStorage*tenantByteDays/totalByteDays`; snapshots/versioned objects remain attributable until physically removed. For DB compute, allocate active-variable pool using query-ms and separately show baseline idle/retention expense. Compare request-count versus query-time allocation sensitivity until enough telemetry exists. Network often crosses API/DB/storage/provider regions; avoid pricing every byte as internet egress without origin/destination direction and vendor terms.

Required close: sum tenant direct + shared allocations + platform/unallocated + fixed = vendor invoice net adjustments. Keep credits purchased, cash paid, consumed units and recognized expense distinct. No invented monthly infrastructure total is provided because deployed tiers, utilization, vendor identity and invoices are unavailable.

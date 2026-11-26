# Infrastructure Performance Review

**Measured:** 2026-11-16 09:28 UTC  
**Scope:** Repository configuration review and unauthenticated public endpoint probes. No deployments, migrations, authenticated requests, or direct production database/provider connections were made. The public readiness route did run its configured checks: PostgreSQL `SELECT 1`, S3 `HeadBucket`, and a transient Durable Object counter update with a 60-second expiry.

## Actual Deployment Topology

### Cloudflare deployment

- The documented production frontend and API are Cloudflare Workers at `savoir-client.sabbirhossainnde.workers.dev` and `savoir-api.sabbirhossainnde.workers.dev`. Both responded during this review; this confirms endpoint reachability, not the health of every production feature.
- The frontend is Next.js/OpenNext. [`client/wrangler.jsonc`](../../client/wrangler.jsonc) configures the OpenNext Worker, static asset binding, and self-reference service. The build-time API origin is used for API rewrites.
- The API Worker runs the existing Express application through Cloudflare's `cloudflare:node` bridge ([`server/cloudflare/worker.ts`](../../server/cloudflare/worker.ts)). It uses `nodejs_compat`, Cloudflare Queues, Cron, and a Durable Object for state; this deployment does not run ioredis or BullMQ.
- The Worker creates its PostgreSQL pool, S3 client, and Express application for each HTTP invocation, then closes the infrastructure in `waitUntil`. The Worker PostgreSQL pool is capped at 3 with a 15-second connection timeout ([`server/cloudflare/runtime.ts`](../../server/cloudflare/runtime.ts)). No Hyperdrive binding appears in [`server/wrangler.jsonc`](../../server/wrangler.jsonc).
- Queue consumers are configured with batch size and concurrency 1, three transport retries, and a dead-letter queue. A one-minute Cron Trigger enqueues scheduled work. These are configuration values; queue wait time, utilization, and production failure rates were not available.
- The API Worker documentation identifies Neon PostgreSQL and S3-compatible object storage as external services ([`server/docs/cloudflare-workers.md`](../../server/docs/cloudflare-workers.md)). The live database/storage region and their network RTT were not independently verified.

### Node.js deployment path

- The repository also supports a long-lived Node.js 22 Express process ([`server/src/index.ts`](../../server/src/index.ts), [`server/package.json`](../../server/package.json)). It creates shared infrastructure at startup and closes it during shutdown.
- The Node path uses a reusable `pg` pool (default max 10; 10-second connection timeout) and ioredis. Separate BullMQ worker entry points are present in [`server/package.json`](../../server/package.json).
- No production Node hosting manifest or deployment workflow was found. [`server/compose.yaml`](../../server/compose.yaml) provisions local PostgreSQL and Redis only. The GitHub workflows run checks/builds and disposable CI infrastructure; they do not deploy production.
- The local TCP ports 5432 and 6379 accepted connections during this review. This is only a local socket check, not a database/Redis protocol health check or evidence that production uses those local services.

### Static delivery

- The frontend Worker serves `.open-next/assets`; [`client/public/_headers`](../../client/public/_headers) sets Next.js static assets to `public,max-age=31536000,immutable`.
- The API Worker has Cloudflare observability enabled in `server/wrangler.jsonc`. No authenticated runtime traces or per-dependency measurements were available through this review.

## Measured Infrastructure Latency

Measurements used `curl.exe` from this Windows workstation, over HTTP/1.1, against the documented public Cloudflare origins. Each series contains five sequential, unauthenticated GETs. Times are end-to-end from this vantage point; the sample median and observed range are reported instead of claiming a statistically meaningful p95.

| Probe | Status and response | Median total time | Observed range | Notes |
|---|---:|---:|---:|---|
| API `/v1/health/live` | 200; 84 bytes | 3.125 s | 2.842–3.760 s | Liveness route; does not establish database, Redis, or provider latency. |
| API `/v1/health/ready` | 200; 84 bytes | 3.938 s | 3.190–5.504 s | Readiness runs PostgreSQL `SELECT 1`, a Durable Object counter update, and S3 `HeadBucket` concurrently; response intentionally exposes only aggregate status. The counter expires after 60 seconds. |
| Frontend `/` with redirect followed | 200; 34,318 bytes | 0.395 s | 0.273–0.477 s | One redirect was followed. No authenticated dashboard session was used, so this is not dashboard useful-content timing. |
| Frontend immutable JS chunk | 200; 13,638 bytes | 0.321 s | 0.253–0.434 s | A request returned `CF-Cache-Status: HIT` and the configured immutable cache header. |

These are current-state baseline measurements only; no before/after delta is available because this review made no infrastructure changes.

The API health responses were materially slower than the public frontend/static responses from this vantage point. The liveness route is not a user-facing interactive endpoint, so these numbers must not be presented as dashboard or general API p50/p95. The per-request Worker initialization path is a plausible contributor, but these black-box measurements do not isolate Worker startup, Express construction, database connection, S3, or edge/network time.

**Not measured:** authenticated route p50/p95/p99, browser LCP/INP, database or Redis RTT, worker-to-database latency, query execution/CPU, queue wait and processing time, external-provider latency, and region-to-region latency. Readiness is an aggregate check, and no server timing breakdown was returned. Local open ports do not substitute for production measurements. The five-sample series is insufficient for a reliable p95 or cold-start conclusion.

## Changes Made

No application, infrastructure, deployment, or database changes were made. This file is the only deliverable for this infrastructure review. In particular, no connection pool, Cloudflare binding, queue concurrency, cache policy, or paid service was changed or introduced.

Requested backend checks were run from `server/`:

- `npm run typecheck` — **passed**
- `npm run typecheck:cloudflare` — **failed** at [`server/src/middlewares/request.middleware.ts`](../../server/src/middlewares/request.middleware.ts):19: TS18046, `chunk` is `unknown`. This pre-existing dirty file is outside the infrastructure review; it was not changed.
- `npm run build` — **passed**
- `npm run build:cloudflare` — **passed** (dry-run only; no deploy)
- `npm run lint` — **passed**
- `npm test` — **passed**, 62 test files / 441 tests. Integration tests that could use database/Redis were not run.

## Remaining Limitations

- The observed API health latency merits investigation with Cloudflare request traces and dependency spans before changing the Worker lifecycle. The Worker intentionally scopes and closes database/storage clients per invocation; reusing sockets across requests without validating Workers runtime constraints could harm correctness or reliability.
- Production database/storage region, connection establishment time, query time, and pool saturation were not observable here. There is no Hyperdrive configuration to inspect; no recommendation to add it is made without latency and workload evidence.
- The production Cloudflare Queues, Durable Objects, and Node BullMQ worker deployments were not inspected through provider telemetry. Repository configuration proves intended settings, not live capacity or success rates.
- External AI/search/crawl providers were not called, so their latency, request cost, and impact on the interactive path remain unmeasured.
- Measurements are unauthenticated, short, single-vantage HTTP/1.1 probes. They do not represent browser HTTP/2 or HTTP/3, authenticated tenant paths, geographic variability, load, or formal p95.
- The Cloudflare dry-run bundle was 7,778.33 KiB (1,499.51 KiB gzip). This is build output, not a measurement of cold-start time or downloaded bytes for a particular request.

## Cost Implications

No paid resources were provisioned and no migrations or deployments were performed. The probes did not invoke AI, search, or crawling, or mutate PostgreSQL. Readiness probes did perform their configured dependency checks and transient Durable Object counter updates; those requests may incur ordinary request/compute/storage usage. No new ongoing cost is introduced by this report.

No paid infrastructure is proposed. If later measurements justify a different database connection path or additional worker capacity, compare expected connection/query and queue workloads against the current deployment and obtain approval before changing services.

## Rollback Instructions

There is no code/configuration or production state to roll back. To remove this documentation-only deliverable, delete `docs/performance/INFRASTRUCTURE_REVIEW.md`; no database rollback or deployment action is required.

# Final Performance Benchmark and Regression Report

**Run date:** 2026-11-16  
**Comparison source:** [`BASELINE_REPORT.md`](./BASELINE_REPORT.md)  
**Scope:** Current optimization worktree; no application behavior changes were made for this benchmark.

## Executive Summary

A comprehensive user-journey performance comparison could not be completed safely: no approved staging endpoint, test credentials, seeded tenant/project dataset, or isolated provider/Redis/worker controls were supplied. The baseline report also records that representative API, database, cache, provider, queue, and browser-navigation measurements were not collected. Therefore, no endpoint improvement percentages can be calculated and none of the latency targets is marked as met.

This report distinguishes executed local validation from staging-only benchmark scenarios. Production was not used for login, tenant switching, analysis submission, fault injection, load, or other stateful tests. No deployment, migration, production mutation, or business-logic change was made.

## Baseline Comparison

The original baseline is dated 2026-11-15. It contains no authenticated endpoint p50/p95/p99, response payload sizes, query timings/counts under a representative workload, cache hit/miss measurements, provider/job timings, LCP, or INP. The optimization entries in that document describe source-level changes and focused test coverage, not measured before/after latency.

The only baseline timing is a local synthetic request-middleware comparison (Node 22.14.0; loopback Express; 80 warm-ups and 1,000 requests per mode): middleware-off p50/p95 2.719/9.257 ms; middleware-on 3.151/9.697 ms. It is not a user-journey or platform endpoint baseline. No equivalent current measurement was run, so no change percentage is available.

### User-journey results

| Endpoint / journey            | Baseline latency | Current optimized latency | Improvement | Samples / conditions                                     | Result  |
| ----------------------------- | ---------------- | ------------------------- | ----------- | -------------------------------------------------------- | ------- |
| Login → Dashboard             | Not measured     | Not run                   | N/A         | Requires staging credentials and an isolated tenant      | Blocked |
| Dashboard initial load        | Not measured     | Not run                   | N/A         | Requires authenticated staging project and browser trace | Blocked |
| Dashboard repeat load         | Not measured     | Not run                   | N/A         | Cold/warm cache state unavailable                        | Blocked |
| Project switching             | Not measured     | Not run                   | N/A         | Requires two seeded, isolated projects                   | Blocked |
| AEO/GEO score retrieval       | Not measured     | Not run                   | N/A         | No representative scored project                         | Blocked |
| AI visibility summary         | Not measured     | Not run                   | N/A         | Requires seeded analysis history and tenant              | Blocked |
| Competitor analytics          | Not measured     | Not run                   | N/A         | Requires small/large competitor datasets                 | Blocked |
| Technical audit overview      | Not measured     | Not run                   | N/A         | No disposable audit data or worker control               | Blocked |
| Historical charts             | Not measured     | Not run                   | N/A         | Requires seeded time-series history                      | Blocked |
| Analysis submission           | Not measured     | Not run                   | N/A         | Would create jobs and may incur paid provider calls      | Blocked |
| Background job status/results | Not measured     | Not run                   | N/A         | No controlled staging queue/worker                       | Blocked |
| Report retrieval              | Not measured     | Not run                   | N/A         | Requires an authorized generated report                  | Blocked |

These are not pass results. The 300 ms cached-dashboard API, 1,000 ms critical-API, and 1,000 ms initial useful-content targets remain **unverified**.

### Current-state diagnostic (not a user-journey benchmark)

The prior infrastructure review made five unauthenticated public probes from one workstation over HTTP/1.1. It observed `GET /v1/health/live` median 3.125 s (range 2.842–3.760 s) and `/v1/health/ready` median 3.938 s (range 3.190–5.504 s). These timings include edge/network and Worker request setup; readiness also runs PostgreSQL, Durable Object, and S3 checks. They are not representative critical dashboard API measurements, have no comparable baseline, and must not be used to claim a target pass/fail for dashboard routes.

The frontend root and one immutable asset were also probed in that review, but no authenticated dashboard content, LCP, or INP was measured.

## Test Environment and Safety

- Worktree: branch `nayem`, HEAD `f4752e1`, with pre-existing uncommitted optimization changes; host Windows, Node.js v22.14.0. Server and client dependencies are installed.
- A user-owned Next.js process is already listening on port 3000. It was left running; client production/Cloudflare builds and browser E2E were not run because they would share its `.next` output or interact with that local session.
- Local PostgreSQL/Redis ports responded, but their purpose, credentials, and isolation were not verified. The integration harness creates and drops databases/roles, truncates fixture tables, and uses Redis; the real-infrastructure suite can also access S3 when configured. `npm run test:integration` was not run without an explicitly disposable environment.
- No staging base URL, test accounts, tenant/project seed IDs, or controlled failure/worker-restart procedure was available. No production login, load, provider call, or fault injection was attempted.
- No cold/warm cache, small/large dataset, multi-tenant load, concurrency, slow-provider, Redis failure, Worker restart, or application cold-start scenario was measured.

## Regression Validation

| Validation                                 | Result                       | Notes                                                                                                                                                                                   |
| ------------------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server `npm run typecheck`                 | Passed                       |                                                                                                                                                                                         |
| Server `npm run typecheck:cloudflare`      | Failed                       | TS18046 at `src/middlewares/request.middleware.ts:19:69`: `chunk` is `unknown`; this file was already modified before this benchmark and was not changed here.                          |
| Server `npm run lint`                      | Passed                       |                                                                                                                                                                                         |
| Server `npm test`                          | 440/441 passed; suite failed | `password-compatibility.test.ts` exceeded its 10-second test timeout (10.078 s). A targeted rerun with `--testTimeout=30000` passed (1/1; 10.75 s); no source/test timeout was changed. |
| Server `npm run test:integration`          | Not run                      | No verified disposable DB/Redis configuration                                                                                                                                           |
| Server `npm run build`                     | Passed                       |                                                                                                                                                                                         |
| Server `npm run build:cloudflare`          | Passed                       | Dry run only; never deploy                                                                                                                                                              |
| Server `npm run format:check`              | Incomplete                   | No result after more than 10 minutes at “Checking formatting…”; stopped to avoid leaving a runaway process.                                                                             |
| Client `npm run typecheck`                 | Passed                       | Current task run                                                                                                                                                                        |
| Client `npm run lint`                      | Passed                       | Current task run                                                                                                                                                                        |
| Client `npm test`                          | Passed                       | Current task run: 8 files / 45 tests                                                                                                                                                    |
| Client production build / Cloudflare build | Not rerun                    | Would share `.next` output with the existing local Next process                                                                                                                         |
| Client browser E2E                         | Not run                      | Default Playwright base URL is the existing local process; no isolated staging session                                                                                                  |

An earlier standalone client validation on this worktree passed typecheck, lint, 45 unit tests, production build, and a home-route HTTP 200 probe. It did not measure LCP/INP or authenticated dashboard journeys; it is recorded separately in `client/.tsupgrader/runtime-validation/standalone-result.json`.

Unit-test passes establish only the behaviors those tests exercise. They do not replace the requested staging regression checks for authentication, tenant isolation, score correctness, monitoring/publishing, cache invalidation, and job recovery.

## Targets and Remaining Bottlenecks

- Cached dashboard API p95 ≤ 300 ms: **not measured**.
- Critical dashboard API p95 ≤ 1,000 ms: **not measured**.
- Initial useful dashboard content ≤ 1,000 ms: **not measured**.
- Long-running asynchronous analysis and reliable progress/result handling: **not revalidated end-to-end**.
- API p50/p95/p99, response size, query count/time, cache hit rate, provider request count, queue wait/processing, browser LCP/INP, and error rates: **not measured in a representative staging workload**.

The health-probe latency is the only recent end-to-end API timing available, but it does not identify a dominant component or user-facing endpoint. The smallest responsible next step is to run a controlled staging benchmark with request/DB/cache/provider/queue spans and browser traces, using seeded small and large projects plus two tenants. Only then should a follow-up optimization be selected; the current evidence does not justify a specific infrastructure change.

## Benchmark Reproduction Requirements

Provide a staging-only API/client origin, disposable accounts for at least two tenants, project IDs with documented small/large histories, dedicated DB/Redis and object-storage test resources, and an approved worker restart/failure procedure. Use bounded concurrency and stub or explicitly budget provider calls. Capture at least 1,000 requests per critical endpoint for stable tail-percentile estimates, record cache state and error rate, and collect browser traces for initial and repeat navigation. Do not use production for fault injection or load testing.

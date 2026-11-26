# Background jobs and workers

**Coverage: PARTIAL.** Queue definitions, worker lifecycles, Cloudflare execution and deployment processes still need queue-by-queue reconciliation.

## Asynchronous request pattern

```mermaid
sequenceDiagram
  participant UI as Feature UI
  participant API as Express route and service
  participant Q as Queue adapter
  participant W as Worker
  participant DB as PostgreSQL
  UI->>API: Submit operation
  API->>DB: Create or reserve work record
  API->>Q: Enqueue job when configured
  Q-->>API: Queue acknowledgement
  API-->>UI: Accepted response and work identifier
  Q->>W: Deliver job
  W->>DB: Persist progress and result
  UI->>API: Refresh or poll persisted status
  API->>DB: Read current state
  API-->>UI: Status and result
```

The diagram is generic; a feature may run synchronously, use in-process fallback, use queue infrastructure, or run through a deployment-specific adapter. Follow the source before reusing this pattern.

## Located job families

| Work | Producer / queue | Worker evidence | Status |
|---|---|---|---|
| Technical audit crawl | [technical-audit-queue.ts](../../server/src/jobs/technical-audit-queue.ts) | [technical-audit.worker.ts](../../server/src/workers/technical-audit.worker.ts) | Source traced in [audit guide](pages/technical-aeo-audit.md); deployment runtime varies. |
| Monitoring collection | [monitoring queue](../../server/src/jobs/monitoring-queue.ts) and dispatch | [monitoring worker](../../server/src/workers/monitoring.worker.ts) | Source exists; lifecycle and retry behavior need full trace. |
| Content publishing | publishing queue/dispatch under `server/src/jobs` | worker under `server/src/workers` | Source exists; see server docs for operating configuration. |
| General job abstraction | [job-queue.ts](../../server/src/jobs/job-queue.ts), [queues.ts](../../server/src/jobs/queues.ts) | runtime dependent | Needs queue and deployment matrix. |
| Cloudflare jobs | [server/cloudflare](../../server/cloudflare) | Cloudflare entrypoints | Source exists; equivalence with BullMQ workers is unverified. |

## Worker checklist

For each queue, document queue name, payload schema, idempotency key, deduplication, concurrency, attempts, backoff, rate limiting, progress writes, shutdown behavior, failed-job retention, recovery after process restart, and operator visibility. Never infer retry guarantees solely from a queue's `attempts` setting: a worker may catch and mark an error as terminal.

## Operating guidance

Read the applicable [Docker guide](../../server/docs/docker.md), package scripts and environment template before starting a worker. Do not run a production crawl or billable provider call to validate this handbook. Use an isolated test environment and safe fixtures for manual verification.

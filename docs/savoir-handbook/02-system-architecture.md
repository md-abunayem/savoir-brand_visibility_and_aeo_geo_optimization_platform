# System architecture

**Coverage: PARTIAL · Evidence type: source inspection.** Package versions below are declared in the manifests; they are not a runtime or deployment attestation. See [remaining work](reference/documentation-gaps.md).

The declared stack is Next.js 16 / React 19 on the client and Node.js / Express 5 / TypeScript on the server. Persistence uses PostgreSQL through `pg` and Drizzle; BullMQ and ioredis provide queue infrastructure. S3-compatible object storage is configured through the server storage services. See [client manifest](../../client/package.json), [server manifest](../../server/package.json), and [environment schema](../../server/src/config/env.ts).

```mermaid
flowchart TD
  Browser[Browser] --> Client[Next.js app and workspace]
  Client -->|HTTP requests| API[Express application]
  API --> Middleware[Request context, security, auth, validation]
  Middleware --> Services[Domain services]
  Services --> Postgres[(PostgreSQL and Drizzle)]
  Services --> Redis[(Redis: rate limits, sessions, queues, cache where configured)]
  Services --> Providers[Website and provider adapters]
  Services --> Queue[BullMQ job queues]
  Queue --> Workers[Monitoring, audit, and publishing workers]
  Workers --> Postgres
  Workers --> Providers
  Services --> Storage[(S3-compatible object storage)]
```

This is a source-level component map. A production deployment can disable optional providers or use an alternate worker runtime. `createApp` registers request-context, security, cookie, body-parsing, route and error handling ([app.ts](../../server/src/app.ts)); [createApplication](../../server/src/application.ts) wires domain services to infrastructure. The [worker directory](../../server/src/workers) and [queue directory](../../server/src/jobs) show background paths. Cloudflare-specific job handling also exists in [server/cloudflare](../../server/cloudflare).

The app's many Next.js route files are often shells. [WorkspaceRouter](../../client/components/workspace-router.tsx) selects a `WorkspaceView`, and [Workspace](../../client/components/workspace.tsx) composes lazily loaded feature components. The [route inventory](reference/page-inventory.md) maps both URL and rendered feature.

## Request lifecycle

```mermaid
sequenceDiagram
  participant U as User browser
  participant F as Next.js feature
  participant A as Express API
  participant M as Middleware and route
  participant S as Domain service
  participant D as PostgreSQL / Redis
  U->>F: Open page or activate control
  F->>A: api.request(method, path, body)
  A->>M: request context, security, router middleware
  M->>M: authenticate, authorize, validate (route-dependent)
  M->>S: invoke use case
  S->>D: read/write or enqueue (feature-dependent)
  D-->>S: records / queue acknowledgement
  S-->>A: domain result
  A-->>F: status and response envelope
  F-->>U: render updated data or error
```

Exact middleware differs by router. This diagram is a navigation aid, not a claim that every endpoint has every check. Read [backend architecture](04-backend-architecture.md) and each route file before relying on a particular sequence.

## Synchronous versus asynchronous work

For queue-backed operations, the initial API call records work and returns before the worker finishes. The caller then refreshes or polls persisted status. Technical Audit is traced in [its guide](pages/technical-aeo-audit.md). Monitoring and publishing have separate queues/workers; their lifecycle is summarized in [background jobs](07-background-jobs-and-workers.md). Other routes may perform the service work in the request. Do not infer queue use from a page label.

## Infrastructure ownership

| Layer | Source of truth | Notes |
|---|---|---|
| UI routes and state | `client/app`, `client/components`, `client/lib` | Route-to-workspace mapping is explicit; screen composition lives in `workspace.tsx`. |
| HTTP API | `server/src/app.ts`, `server/src/routes` | Routers add route-specific middleware and validation. |
| Business behavior | `server/src/services` | Service functions own domain processing and persistence calls. |
| Persistent data | `server/src/db/schema.ts`, `server/drizzle` | Schema, migrations, constraints and RLS require separate table-by-table review. |
| Queues and workers | `server/src/jobs`, `server/src/workers`, `server/cloudflare` | Runtime differs by deployment profile. |
| External systems | `server/src/services/**/` adapters | Provider presence in config does not prove credentials or availability. |

See [database and storage](05-database-and-storage.md), [integrations](09-external-integrations.md), and [status/traceability](reference/implementation-status.md).

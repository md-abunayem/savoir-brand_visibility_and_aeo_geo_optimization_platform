# Backend architecture

**Coverage: PARTIAL · Source of truth:** `server/src`.

The backend is an Express 5 application assembled from an application entry point, shared HTTP middleware, route modules, domain services, infrastructure adapters and worker processes. The exact order matters: inspect [app.ts](../../server/src/app.ts) and [application.ts](../../server/src/application.ts) for current construction and mounts.

## Request-processing path

```mermaid
flowchart TD
  Req[HTTP request] --> Context[Request ID and request context]
  Context --> Web[Helmet, CORS, cookies, body limits]
  Web --> Mount[Mounted versioned router]
  Mount --> Guard[Route-specific auth, CSRF, rate limit, validation]
  Guard --> Handler[Route handler]
  Handler --> Service[Domain service]
  Service --> Data[(Database, Redis, storage, or queue)]
  Service --> Response[API response envelope]
  Response --> Error[Central error handler for thrown errors]
```

Router middleware is not uniform. Some endpoints are public, some use authentication, and write routes may add CSRF, tenant/project authorization, rate limiting and schema validation. Read the concrete route file before making a security or API claim. Error serialization is centralized in [error.middleware.ts](../../server/src/middlewares/error.middleware.ts); response wrapping uses utilities under [server/src/utils](../../server/src/utils).

## Dependency construction

[createApplication](../../server/src/application.ts) builds or receives infrastructure and wires services such as monitoring, answer analytics, technical audit, content, AXO, action center, integrations, billing and reporting. Provider adapters are conditionally constructed from validated environment configuration. A configured adapter in source is not proof of an operational credential or provider account.

## Route families

Route modules are grouped by domain under [server/src/routes](../../server/src/routes). The declared API paths and links are catalogued in [API inventory](reference/api-inventory.md). That inventory contains declarations; it still needs systematic correlation with all frontend callsites, authorization semantics and response schemas.

## Errors and response contracts

The API uses centralized error handling and common response utilities, but the exact envelope/status behavior is route-dependent. Use source validators and service errors to populate endpoint examples. Do not infer error responses from the HTTP method or a frontend label. See [API guide](10-api-reference.md) and [technical audit](pages/technical-aeo-audit.md).

## Backend tracing checklist

For each operation, follow: router mount → router middleware → validator → handler → service → DB/Redis/queue/provider → response helper → client response handler. For asynchronous operations continue into queue options, worker registration, error policy and result retrieval. The [function catalog](reference/function-catalog.md) is a starting index, not an exhaustive call graph.

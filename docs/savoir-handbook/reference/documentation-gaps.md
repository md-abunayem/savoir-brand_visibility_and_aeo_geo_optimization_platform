# Progress and continuation

**Handbook completion: IN PROGRESS.** This edition adds a navigable handbook, system/stack and frontend/backend architecture, a product-area map, a route-to-workspace component map, API mount prefixes, initial feature guides, partner/developer guides, data lineage, implementation status, glossary, and a more detailed Technical AEO Audit trace. It does not claim exhaustive A-to-Z feature coverage or runtime correctness.

## Baseline

- Branch: `main`
- Commit: `8c4d260`
- Existing working-tree changes were present before this handbook edit; they were preserved.
- Sources sampled: `client/app`, `client/components/workspace-router.tsx`, `client/components/workspace.tsx`, API client and types; `server/src/app.ts`, `application.ts`, route families, selected services, schema and migrations, job queues/workers, and existing `server/docs`.
- No application behavior, API contracts, schema, migrations, environment files, dependencies or tests were modified by the handbook work.
- Tests and external provider calls were not run. The local dashboard browser path redirected to login, so no authenticated product screenshot or visual runtime review is included.

## Completed documentation in this edition

- [README/table of contents](../README.md), [platform overview](../01-platform-overview.md), [architecture](../02-system-architecture.md), [frontend](../03-frontend-architecture.md), [backend](../04-backend-architecture.md), [persistence](../05-database-and-storage.md), [security](../06-authentication-and-security.md), [workers](../07-background-jobs-and-workers.md), [caching](../08-caching-and-performance.md), and [integrations](../09-external-integrations.md).
- [API guide](../10-api-reference.md), [function index](../11-function-index.md), [onboarding](../12-developer-onboarding.md), [testing/debugging](../13-testing-and-debugging.md), [partner guide](../14-partner-guide.md), and [glossary](../15-glossary.md).
- [Page inventory](page-inventory.md), [API declaration inventory](api-inventory.md), [function discovery index](function-catalog.md), [implementation/traceability matrix](implementation-status.md), [data lineage](data-lineage.md), and the [Technical AEO Audit guide](../pages/technical-aeo-audit.md).

## Remaining work, in order

1. Finish the audit guide: document each rule's exact predicate, input, output, severity, evidence, recommendation and tests; crawler security (SSRF, DNS rebinding, redirects, size/time limits); full request/response examples; schedule persistence/timezone; each error and retry path; and every requested workflow diagram.
2. Replace the declaration-only API inventory with verified full URLs, frontend caller, middleware, schemas, response contracts, service, read/write, queue/provider behavior, errors and tests for every endpoint.
3. Produce a complete schema/ERD catalog: columns/types, foreign keys, indexes, constraints, RLS migrations, tenant scoping, data retention and storage cleanup.
4. Expand every page guide to its actual controls, forms, tables, states, permission logic, API dependencies, user tutorial, QA cases and implementation gaps. Standalone auth, onboarding, grader, operator, help, project settings/progress and update routes need page-specific guides.
5. Complete monitoring, answer, visibility, citations, competitor, content, AXO, actions, traffic, reporting, billing, accounts and project workflows through all frontend and backend layers.
6. Trace every BullMQ/Cloudflare queue, worker, scheduled job, retry, idempotency and recovery behavior. Inventory exact cache keys/TTLs/invalidation/failure fallback and dashboard query lineage.
7. Expand the function index and page/API/function/data/test traceability matrix, then validate all links and Mermaid syntax. Record validation results and date.

## How to resume

Update the baseline commit and working-tree note first. Continue at item 1 above, use current code as the authority, preserve unrelated local changes, and update the specific page plus API/function/data/status indexes with each completed workflow. Keep gaps explicit until evidence closes them.

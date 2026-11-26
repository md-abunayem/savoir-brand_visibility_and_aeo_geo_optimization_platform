# Savoir Platform Handbook

> **Developer guide · Partner guide · Source-linked feature reference**  
> Documentation baseline: 23 November 2026 · Branch `main` · Commit `8c4d260`  
> **Coverage status: IN PROGRESS.** This handbook records verified source paths and open questions separately. Source inspection does not establish that the current local or production services are running correctly.

## Start here

This handbook follows a feature from the page the user sees, through the frontend request, backend route and service, persistence or queue, and back to the rendered result. It is intended for engineers, QA, product, and business partners.

### Architecture and onboarding

- [Platform overview](01-platform-overview.md)
- [System architecture](02-system-architecture.md)
- [Frontend architecture](03-frontend-architecture.md)
- [Backend architecture](04-backend-architecture.md)
- [Database and storage](05-database-and-storage.md)
- [Authentication and security](06-authentication-and-security.md)
- [Background jobs and workers](07-background-jobs-and-workers.md)
- [Caching and performance](08-caching-and-performance.md)
- [External integrations](09-external-integrations.md)
- [Developer onboarding](12-developer-onboarding.md)
- [Testing and debugging](13-testing-and-debugging.md)

### Feature handbook

- [Technical AEO Audit](pages/technical-aeo-audit.md) — the reference implementation trace, still being expanded
- [Feature guides and implementation map](pages/feature-guides.md)

### Reference indexes

- [Page and route inventory](reference/page-inventory.md)
- [API declaration inventory](reference/api-inventory.md)
- [Function discovery catalog](reference/function-catalog.md)
- [Implementation status and traceability](reference/implementation-status.md)
- [Data lineage](reference/data-lineage.md)
- [Glossary](15-glossary.md)
- [Documentation gaps and continuation checklist](reference/documentation-gaps.md)

## Reading implementation status

The status labels describe repository evidence, not product availability in a particular deployment:

| Label | Meaning |
|---|---|
| **IMPLEMENTED IN SOURCE** | UI and a corresponding backend path or persistent operation are present in the inspected code. Runtime/deployment behavior is not implied. |
| **PARTIAL** | A meaningful path exists, but a documented control, provider, state, data source, or end-to-end behavior is missing or incomplete. |
| **UI ONLY** | A page or control is present, while no corresponding persisted/server capability was verified. |
| **MOCKED** | The visible result is generated from fixed or simulated data in the inspected code. |
| **PLANNED** | A repository plan describes the feature, but an implementation was not found. |
| **UNVERIFIED** | Evidence has not yet been followed far enough to classify the behavior. |

“Implemented in source” does not mean tested, deployed, production-ready, or guaranteed to produce a desired search outcome.

## Evidence baseline and limitations

The source baseline is the current working tree on `main` at `8c4d260`, including existing uncommitted changes. The guide links to source rather than copying behavior assumptions from product names. No external provider calls, production crawls, database migrations, or tests were run while writing this edition. The local browser redirected `/dashboard` to `/login`; therefore this edition does not claim a live authenticated visual review or embed a misleading login screenshot.

## Documentation update checklist

1. Record the current branch, commit, and pre-existing working-tree changes.
2. Trace each edited page from route and event handler through API, middleware, service, persistence/queue, and response renderer.
3. Refresh contracts and status labels from current source and tests.
4. Reconcile the page, API, function, data, and test indexes.
5. Validate Markdown links and Mermaid syntax; document any unverified behavior explicitly.

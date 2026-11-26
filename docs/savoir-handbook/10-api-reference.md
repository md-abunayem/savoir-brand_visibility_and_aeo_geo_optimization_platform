# API reference and request tracing

**Coverage: DECLARATION INVENTORY AVAILABLE · END-TO-END CONTRACT AUDIT INCOMPLETE.**

Use [API declaration inventory](reference/api-inventory.md) to locate route methods, suffixes and source lines. It is generated/discovery documentation: it does not by itself establish the complete URL prefix, auth behavior, request schema, response body, frontend caller, or production availability.

## How to read an API entry

1. Read the router mount in [server/src/app.ts](../../server/src/app.ts) to determine the full prefix.
2. Read the route registration and middleware in the referenced `server/src/routes/*.routes.ts` file.
3. Follow the validator under `server/src/validations` or the OpenAPI/config schema where used.
4. Follow the handler into the service and inspect DB, Redis, queue and external calls.
5. Confirm the response helper and every reachable status/error branch.
6. Search client feature code for `api.request` and reconcile field names and expected states.
7. Read existing tests for assertions, while keeping test presence separate from a passing test run.

## Common path shapes

The API contains versioned tenant/project feature paths, public endpoints and auth/onboarding endpoints. Prefixes vary by domain; do not assume every endpoint shares a single `/v1/tenants/.../projects/...` prefix. These mounts are read from [app.ts](../../server/src/app.ts):

| Router family | Mounted prefix |
|---|---|
| Auth | `/v1/auth` |
| Public API | `/v1/public` |
| Customer Q&A | `/v1/projects/:projectId/qa` |
| Content Studio | `/v1/projects/:projectId/studio` |
| Social analytics/performance memory | `/v1/projects/:projectId/performance-memory` |
| Projects | `/v1/projects` |
| Project management | `/v1/project-management` |
| Onboarding | `/v1/onboarding` |
| Monitoring | `/v1/tenants/:tenantId/projects/:projectId/monitoring` |
| Answers | `/v1/tenants/:tenantId/projects/:projectId/answers` |
| Visibility | `/v1/tenants/:tenantId/projects/:projectId/visibility` |
| Citations | `/v1/tenants/:tenantId/projects/:projectId/citations` |
| Competitors | `/v1/tenants/:tenantId/projects/:projectId/competitors` |
| Technical Audit | `/v1/tenants/:tenantId/projects/:projectId/technical` |
| AXO | `/v1/tenants/:tenantId/projects/:projectId/axo` |
| Content Intelligence | `/v1/tenants/:tenantId/projects/:projectId/content` |
| Action Center | `/v1/tenants/:tenantId/projects/:projectId/actions` |
| Integrations/traffic | `/v1/tenants/:tenantId/projects/:projectId/integrations` |
| Reporting | `/v1/tenants/:tenantId/projects/:projectId/reporting` |
| Billing | `/v1/billing` |
| Operator | `/v1/operator` |
| Grader | `/v1/grader` |
| Health / readiness | `/v1/health` |
| OpenAPI document | `/v1/openapi.json` |

Routers are mounted conditionally based on constructed dependencies (and auth for most workspace modules), so a mount declaration is not proof that an endpoint is live in a given environment. The route inventory should be the first lookup, then verify its mount and runtime configuration.

## Endpoint contract template

Use this template when completing each feature endpoint. Replace every placeholder from source before publishing it as a contract.

| Field | Required evidence |
|---|---|
| Method + full path | `app.ts` mount plus route registration |
| Authentication / authorization | Middleware and service ownership checks |
| Headers | CSRF/session/idempotency headers actually read |
| Params, query and body | Validator/schema with types, defaults and bounds |
| Success | Actual status, response envelope and serialized data |
| Failure | Reachable validation/auth/conflict/dependency errors |
| Side effects | DB rows, Redis keys, queue job, provider calls, storage |
| Async contract | Ack, identifier, status retrieval, progress and terminal states |
| Client use | Callsite and response normalization |
| Tests | Test names and asserted paths; execution status recorded separately |

Do not insert invented sample fields. Example payloads must be labeled illustrative and match validators. Never document secret values.

## API coverage gaps

The declaration inventory may omit indirect mounts, dynamic registrations, route-local chained handlers, response schemas and error handling. Route-to-client mapping, auth matrix, pagination semantics and OpenAPI drift remain open. See [documentation gaps](reference/documentation-gaps.md).

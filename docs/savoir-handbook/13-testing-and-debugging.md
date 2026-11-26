# Testing and debugging

**Coverage: TEST INVENTORY INCOMPLETE · No tests were run for this handbook edition.**

## Test locations

Client tests are under [client/tests](../../client/tests); server tests are under [server/tests](../../server/tests). Relevant current Technical Audit examples include `client/tests/browser/technical-audit.spec.ts`, `server/tests/technical-rule-engine.test.ts`, `server/tests/technical-audit-query.test.ts`, `server/tests/technical-audit-queue.test.ts`, and `server/tests/integration/technical-access.test.ts`. Verify current filenames before relying on this list.

## Test the whole trace

For a feature, map tests by layer:

| Layer | What a test should establish |
|---|---|
| Client unit | Local parsing, formatting, state helpers and response normalization |
| Client browser | Visible controls, loading/empty/error states and user actions |
| Route/integration | Middleware, validation, authorization, status and response envelope |
| Service | Business rules, DB boundaries, external errors and side effects |
| Worker/queue | Payload, idempotency, retries, progress and terminal states |
| Migration/schema | Constraints, indexes, tenant policies and backward compatibility |

These are coverage goals, not assertions that every category already has tests.

## Debug sequence

1. Confirm the requested route and project/tenant selection.
2. Check client console/network state without exposing credentials.
3. Inspect API request ID, route, status and sanitized error message.
4. Follow the request through route middleware, service and DB/queue logs.
5. For background work, check queue state and worker health, then persisted work status.
6. For providers, confirm config presence and provider-specific authentication/quota diagnostics through approved checks.
7. Compare response values to the underlying persisted records and transformation function.

## Operational safety

Use a dedicated test tenant/project and non-production credentials. Avoid running live provider requests or crawling third-party sites from tests unless specifically authorized and cost/scope are understood. Never paste secrets into issue reports or handbook examples.

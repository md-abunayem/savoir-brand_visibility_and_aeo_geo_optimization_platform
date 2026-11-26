# Technical AEO browser verification

The subsequent [Citation Intelligence integration](citation-browser-verification.md) reuses the same provider and worker with separate citation provenance. This document records the Technical AEO integration.

Technical Audit now associates user-approved browser attempts with persisted technical findings through the shared verification foundation. Existing crawling and scoring remain the source of the static audit. The new evidence dimension records observations and uncertainty without changing scores or resolving findings.

## Workflow and supported checks

The audit crawler and rule engine run as before. A finding detail loads its registry eligibility and existing attempts. An owner approves an individual request. The API derives the objective from the finding's persisted code and synthetic fixture marker, then calls VerificationService. Its existing credit admission, PostgreSQL outbox, BullMQ worker, Kane adapter, evidence storage and Savoir Meter settlement execute the attempt asynchronously. Normal reads and audit completion start no paid jobs.

| Existing code                    | Registered check                                   | Version                 |
| -------------------------------- | -------------------------------------------------- | ----------------------- |
| HEADING_H1_MISSING               | Main heading is visible                            | technical-heading-v1    |
| THIN_CONTENT, CSR_CONTENT_GAP    | Expected main content is visible                   | technical-render-v1     |
| FETCH_FAILED, HTTP_4xx, HTTP_5xx | Internal guide navigation displays the destination | technical-navigation-v1 |
| SCHEMA_FAQPAGE_INCOMPLETE        | FAQ control reveals the expected answer            | technical-faq-v1        |

The FAQ mapping identifies an interaction candidate and does not validate structured-data correctness. Customer execution remains unavailable for every mapping. Indexing, crawler access, rankings, factual truth, and AI visibility have no browser-verification claim. Citation-link objectives, viewport coverage, CTA checks and other expandable widgets require a future qualified registry extension. Selection is individual and ordered by existing severity. The capability response explains eligibility, priority, execution policy and the provisional credit reservation.

## API

Routes use the existing authenticated, rate-limited, CSRF-protected technical router under `/v1/tenants/:tenantId/projects/:projectId/technical`. The owner context comes from server authentication, with membership and project checks in the existing tenant transaction.

| Method and suffix                                                     | Behavior                                                                                                              |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| GET /audits/:auditId/verification                                     | Counts of eligible findings, latest verified/confirmed/inconclusive outcomes, unverified findings and active attempts |
| GET /audits/:auditId/issues/:issueId/verification                     | Finding, eligibility, capability explanation and newest 50 attempts                                                   |
| POST /audits/:auditId/issues/:issueId/verification                    | Explicit approved asynchronous submission, returns 202 with an attempt ID                                             |
| GET /audits/:auditId/issues/:issueId/verification/:attemptId          | Normalized attempt and reusable handoff                                                                               |
| POST /audits/:auditId/issues/:issueId/verification/:attemptId/cancel  | Durable cancellation request                                                                                          |
| GET /audits/:auditId/issues/:issueId/verification/:attemptId/evidence | Authorized redacted evidence manifest                                                                                 |
| GET /verification/demos                                               | Synthetic findings for this project                                                                                   |
| POST /verification/demos                                              | Idempotently creates development demonstration candidates                                                             |

Submission accepts a strict body with `idempotencyKey` as UUID, `approveProviderCredits: true`, optional `previousAttemptId`, and `variant` of `broken` or `fixed`. The variant selects a registered fixture version only. An example is `{"idempotencyKey":"<UUID>","approveProviderCredits":true,"variant":"broken"}`. Clients cannot supply URLs, objectives, command flags or authenticated identities.

A repeat with the same key and linkage returns its existing attempt. Another active attempt for the same finding is rejected. Re-verification requires a terminal predecessor belonging to the same issue, project, tenant, audit and objective version. Error codes include `VERIFICATION_FINDING_NOT_FOUND`, `VERIFICATION_UNSUPPORTED_ISSUE`, `CUSTOMER_EXECUTION_NOT_QUALIFIED`, `VERIFICATION_DISABLED`, `VERIFICATION_ALREADY_RUNNING`, `VERIFICATION_CONFLICT`, `VERIFICATION_BUDGET` and `VERIFICATION_CAPACITY`. Runtime provider readiness failures remain normalized provider errors. An eligible mapping alone grants no execution capability.

## Frontend

The existing audit page includes a compact persisted-count summary. Expanded finding details show capability, credit approval, selected attempt, objective, expected and observed behavior, duration, provider consumption, reason, uncertainty, next action, history, re-verification and cancellation. Active attempts poll every three seconds. Terminal attempts stop polling. The evidence action displays the redacted manifest. Encrypted original packs, provider share links and raw logs have no frontend endpoint.

The synthetic demonstration has its own collapsible section. Its findings are labeled synthetic and carry a separate audit provenance marker. Owner capability derives from the authorized backend response. Loading, permission and API errors have accessible status or alert feedback.

## Demonstration reproduction

Use a disposable development environment with migration 0065 applied after the foundation migrations. Follow the shared [worker guide](verification.md) for Node, Chrome, pinned Kane 0.10.9, a dedicated account, restricted application and worker roles, Redis and private S3. Enable the existing development fixture policy and set a deliberate credit budget, reservation, timeout and concurrency. Use a dedicated OS account or VM, owner-only seed profile permissions, provider-side spending controls and explicit operator consent.

First qualify the simple title fixture using the existing command.

```text
npm run verification:smoke -- --approve-provider-credits TENANT_UUID OWNER_UUID PROJECT_UUID REQUEST_UUID
```

Inspect a screenshot infrastructure failure before approving further runs. No live test was executed during this integration. The title smoke and subsequent scenarios remain paid acceptance gates.

In Technical Audit, expand Synthetic browser verification demonstration and prepare findings. This creates synthetic candidates without provider spend. Open a candidate, select Original fixture, approve credits and submit. The backend owns the loopback listener and its ephemeral port. The original navigation fixture opens a same-origin unavailable destination. The FAQ original control reveals no answer. Render and heading originals omit expected content.

For re-verification select Corrected fixture, approve a new attempt and preserve the predecessor. Native details/summary reveals the fixed FAQ answer. The fixed navigation route displays guide content. The same expected content and assertion remain unchanged. Every page has a restrictive CSP, no external scripts/fonts, no forms and no caller markup. Only GET requests to the two registered paths are served.

These prebuilt variants demonstrate the integration's correction and history capabilities. They do not establish that an AI agent analyzed feedback or performed remediation. A genuine closed-loop demonstration must retain actual failed browser feedback, an agent's reviewed fixture code correction, and an independent successful re-test. Claim it only after those steps actually occur.

## Persistence and isolation

Migration 0065 adds a synthetic-audit marker, a fixture scenario marker on technical findings, and `technical_audit_id` on verification attempts. A provenance trigger validates finding, audit, project and tenant relationships. A partial unique index protects active technical attempts. New restrictive RLS policies hide demonstration audits and findings from normal customer queries, including reports and Action Center harvests. Only the verification transaction explicitly opts into demo reads. Technical Audit latest/history also explicitly exclude demonstration audits.

The additive migration preserves historical attempts. The guarded rollback is limited to disposable test databases with no technical verification history or demonstrations. The existing Meter catalog rollback test includes it before rolling back 0064.

Public customer execution is always denied. Before enabling it, qualify disposable renderer execution, separate agent and renderer egress, DNS/rebinding checks on every connection, redirect and subresource controls, WebSocket restrictions, private/metadata blocking, credential isolation, and CPU, memory, PID, disk and time bounds. URL validation and ordinary containers alone do not meet that requirement. Independently confirm vendor uploads, commercial processing rights, retention, deletion and sharing. Reservations are admission controls, and actual reported consumption may exceed them.

## Action Center and Citation Intelligence

The attempt response includes a handoff with tenant, project, audit, finding, attempt, objective version, expected behavior, observed behavior, classification, evidence reference, next action, uncertainty and previous attempt. Action Center can consume this data through TechnicalVerificationService.attempt without rerunning the crawl. Citation Intelligence can later register a read-only citation-link objective and reuse VerificationService and the same worker. Scoring and issue lifecycle policy require a separate reviewed integration.

## Tests and implementation inventory

All automated provider output is simulated. The registry/fixture unit tests run with the foundation parser tests. Integration tests exercise real PostgreSQL provenance, tenant boundaries, duplicate prevention, history and unchanged scores. Frontend tests render loading, error and permission feedback using the existing Vitest and React runtime. Live-browser screenshots and paid success claims require the explicit live acceptance gate.

New files are `src/services/verification/registry.ts`, `src/services/technical/browser-verification.service.ts`, `drizzle/0065_technical_verification.sql`, its guarded rollback, `tests/technical-verification.test.ts`, `tests/integration/technical-verification.test.ts`, this document, `client/components/technical-verification.tsx` and `client/tests/technical-verification.test.ts`.

Modified files include scoped verification styles in `client/app/globals.css`, the shared verification contract, service, processor, parser, fixture and Kane adapter, the technical router and service, application wiring in `src/app.ts` and `src/application.ts`, migration journal, Meter rollback-chain test, the existing audit component and shared verification documentation. No new queue, worker, accounting system or evidence store was introduced. Git metadata remains unavailable.

Run from server with `npm test`, `npm run typecheck`, `npm run build`, `npm run typecheck:cloudflare` and `npm run test:integration -- tests/integration/technical-verification.test.ts tests/integration/meter-catalog.test.ts tests/integration/memory-identity.test.ts --hookTimeout 120000`. Run from client with `npm test`, `npm run typecheck` and `npm run build`. Use disposable local PostgreSQL with pgvector for integration tests. Validation results are recorded after the checks complete.

## Exact file inventory

Created paths are relative to the workspace root.

```text
server/src/services/verification/registry.ts
server/src/services/technical/browser-verification.service.ts
server/drizzle/0065_technical_verification.sql
server/drizzle/rollback/0065_technical_verification.sql
server/tests/technical-verification.test.ts
server/tests/integration/technical-verification.test.ts
client/components/technical-verification.tsx
client/tests/technical-verification.test.ts
server/docs/technical-browser-verification.md
```

Modified paths follow.

```text
server/src/services/verification/contract.ts
server/src/services/verification/service.ts
server/src/services/verification/processor.ts
server/src/services/verification/fixture.ts
server/src/services/verification/kane.ts
server/src/services/verification/stream.ts
server/src/services/technical/technical-audit.service.ts
server/src/routes/technical.routes.ts
server/src/app.ts
server/src/application.ts
server/drizzle/meta/_journal.json
server/tests/integration/meter-catalog.test.ts
client/components/technical-audit.tsx
client/app/globals.css
server/docs/verification.md
server/docs/verification-implementation.md
```

## Validation and acceptance report

The server unit suite passed all 530 tests across 75 files. The focused foundation/technical parser and fixture run passed 16 tests. The frontend suite passed all 50 tests across 10 files, and the focused loading/error/permission rendering run passed its two tests. These runs use simulated provider output and static React rendering.

The finding/provenance and Meter rollback integration tests passed in disposable PostgreSQL. The combined run with memory identity reported three passed and one failed. The existing memory identity failure reproduced with `Response.clone: Body has already been consumed` while expecting `MEMORY_EMBEDDING_INVALID`. Source inspection identified response cloning in the memory embedding transport's inspection callback and in the Savoir Meter observation wrapper. The available failure does not establish which consumer first used the original body. Memory, SDK and Meter code were left intact because the Technical AEO integration does not depend on changing their response handling.

No paid Kane execution occurred. The simple title smoke and actual browser screenshots remain untested acceptance gates. Demonstration fixtures and predetermined corrected variants do not constitute completed AI remediation. A successful live title run should precede approved navigation and FAQ runs. A public deployment additionally requires independently qualified renderer/agent network isolation and vendor privacy, commercial-use and retention approval.

The migrations were applied only to disposable test databases. Existing real application databases and provider credentials were preserved. Git metadata remains unavailable, and the source inventory above records this phase's edits directly. Generated build output follows the repository's ordinary build commands.

The final Technical AEO access/provenance regression run passed four tests across two integration files. Server source and test type checks, client type checking, server compilation, the Next.js production build, Cloudflare type checking, changed-file ESLint and the verification-file Prettier check passed. The production build generated all 36 frontend pages. Both task-owned disposable PostgreSQL containers were removed after testing.

Additional commands used during this phase included `npm test -- --maxWorkers=2` in server, `npm test -- tests/verification.test.ts tests/technical-verification.test.ts`, the focused frontend rendering test, local `tsc` checks, targeted `eslint` and `prettier` commands, and Docker run/port/stop commands for the disposable databases. No new dependency, environment setting, paid-provider execution, deployment, commit or push was introduced.

Actual browser UI screenshots were not captured during this phase. Frontend validation used compilation, type checking, lint and static React rendering. Live-browser acceptance should start with the approved title smoke, then exercise original and corrected navigation/FAQ fixtures with the same assertions. After that, independently qualify public-target isolation before adding customer objectives. The existing foundation implementation report records earlier CLI version and authentication probes separately.

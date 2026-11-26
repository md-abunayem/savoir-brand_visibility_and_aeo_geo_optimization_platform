# Citation Intelligence browser verification

Citation Intelligence now exposes verification for individual citation observations through the existing shared VerificationService, Kane adapter, BullMQ worker, private S3 evidence store and Savoir Meter. Accessibility, destination integrity and claim support are independent evidence dimensions. Existing frequency, share-of-voice, competitor analytics and scores remain authoritative.

## Existing entities and integration points

| Existing entity                                       | Meaning and integration                                                                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `citations.id`                                        | One URL citation extracted from an AI answer. This is the customer record identity for the new API. Its `answer_id` and the answer's `run_id` establish origin.                                              |
| `claims.id`                                           | An independently extracted answer claim. Sharing an answer with a citation does not establish that source supports that claim. The current schema has no explicit claim-to-citation relation.                |
| `source_domains` and aggregated page/domain responses | Classification overrides and frequency analytics. These aggregate rows are not individual citation identities.                                                                                               |
| `broken_citations`                                    | Existing HTTP scan/task records, sometimes referencing `citations.id`. Browser verification adds its own observations without changing these tasks.                                                          |
| Website references and Content Studio facts           | Separate data domains. Website references are not silently converted into AI-answer citation records. The Content Studio fact checker uses approved product memory, which is a different evidence authority. |

The existing extraction/normalization entry is `src/services/answer/citation-extractor.ts`. Monitoring and Answer Explorer persist answer citations and independent claims. Existing aggregation is in `src/services/analytics/citation.service.ts`; its counts and scoring logic were preserved. The existing Citation Intelligence page remains in `client/components/citation-intelligence.tsx`.

Customer records can be inspected individually, but browser execution remains denied. Claim support is not inferred from an entire answer or from a shared `answer_id`. Future customer claim analysis requires an explicitly reviewed source association as well as public-execution qualification.

## Workflow and provenance

An owner opens an individual observation or an explicitly labeled synthetic citation. Eligibility and history are database reads. An approved submission uses a stable UUID, the shared tenant admission lock, credit reservation and persistent attempt table. The existing worker claims it once, invokes the registered objective, validates evidence and optionally performs separately approved semantic analysis. The terminal transaction records the normal Kane usage receipt. Reads, monitoring and aggregation start no paid verification.

Migration **0066** follows the inspected 0065 migration head. It adds citation and synthetic-citation references plus an immutable claim/context snapshot to `verification_runs`. The two references are distinct foreign keys. Technical `issue_id` and `technical_audit_id` cannot be combined with citation provenance. Tenant/project checks, source-origin checks, a provenance trigger, per-identity active-attempt unique indexes, and predecessor identity/version checks protect the links. The guarded rollback refuses retained attempts or demonstration data, and the Meter rollback-chain test unwinds 0066 first.

Synthetic records live in `citation_verification_demos`, with their own claim identities and scenarios. They never enter `citations`, `answers`, `claims`, source aggregation or broken-citation task tables. RLS requires the explicit verification transaction setting to read or insert them. The customer API, shared submission service and worker each preserve the unqualified-customer execution gate.

## Registered objectives and fixtures

The versioned policy is `citation-source-v1`. Its registered targets are `savoir:fixture/citation-{scenario}-v1` and `savoir:fixture/citation-{scenario}-corrected-v1` for the seven scenarios below. It opens the same-origin cited study and extracts only `source_title`, `source_path` and `source_excerpt`, with a 120-character title and 600-character excerpt ceiling. The policy has a six-step reasoning ceiling. Existing title and Technical AEO objectives retain four steps. Both use the already supported `--agent`, `--headless`, `--url`, `--max-steps` and `--timeout` arguments.

| Fixture scenario    | Observation and claim behavior                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| supporting          | Accessible pilot source and a paraphrased claim. Optional semantic review can compare “one fifth” with 20%, subject to explicit approval and a configured model. |
| broken              | Controlled 404 destination. Claim evidence remains insufficient.                                                                                                 |
| unrelated           | Accessible gardening source with an unexpected identity and no support for the product claim.                                                                    |
| numerical           | Original claim says 40%. The associated 2026, 100-team pilot source reports 20% under the documented setup.                                                      |
| numerical corrected | Changes the claim to the contextual 20% statement. Source content and verification policy remain the same.                                                       |
| partial             | Cost-reduction evidence supports one clause but supplies no satisfaction evidence.                                                                               |
| redirect            | Same-origin 302 to the registered archive, with the expected source identity. Redirects alone are not defects.                                                   |
| restricted          | Controlled restricted response. Claim evidence remains insufficient.                                                                                             |

The worker owns the ephemeral numeric-loopback server. Its only citation routes are the landing page, `/source` and `/archive`. The redirect is fixed and same-origin. Pages have restrictive CSP, no external resources or scripts, no forms and no caller markup. Registered corrected variants repair the controlled destination or contextual claim within the same scenario. The original and corrected numerical claims preserve the same policy and source.

## Evidence contract and privacy

The fixture records the exact HTML hash, response status, served main paragraph, title, path, timestamp and actual redirect handling when the source is requested. The adapter accepts CLI extraction only when it exactly matches that controlled receipt, a consistent completed CLI stream and an ingested private pack containing a validated screenshot. Missing, malformed, contradictory, oversized or unrecognized observations remain unknown. A screenshot or an agent-generated summary alone supplies no claim-support evidence.

The resulting narrow observation contains logical source reference, expected title, observed title, final registered path, response status, redirect flag, bounded excerpt, location, timestamp, content SHA-256, pack SHA-256 and objective version. This contract is limited to known server-owned source content. It grants no capability to retain arbitrary customer extraction.

The result stores that validated observation under the existing tenant/project attempt boundary. The existing evidence endpoint still returns only the redacted pack manifest. Raw logs, original encrypted archives, provider sharing links and screenshot downloads have no new endpoint. On evidence expiry, attempt reads immediately remove excerpts and analysis quotes. The worker's existing expiration sweep also removes those values from persisted result JSON and deletes the S3 copy. Classification history can remain, with evidence marked unavailable. Claim snapshots follow database business-record retention.

## Independent dimensions and analysis

Accessibility can be accessible, broken destination, restricted, redirected, temporarily unavailable, inconclusive, provider error or unverified. A 404/410 can establish the controlled missing destination. Rate limits, restrictions, timeouts and screenshot failures do not establish a broken citation. Expected identity and visible content are evaluated separately from successful HTTP transport.

Claim outcomes are supported, partially supported, contradicted by the available evidence, unsupported by the available evidence, insufficient evidence, not applicable or not evaluated. Unsupported does not establish global falsity. Numerical contradiction checks require the registered metric, year, population and setup context. Exact contextual matches and known partial/unrelated fixture evidence can be compared deterministically. There is no calibrated confidence percentage or new citation trust score.

The optional reviewer reuses the existing GoogleGenAI SDK, Gemini configuration, `modelJsonSchema`, Zod validation, external-call observation and `shadowFetch`/`withShadow` Savoir Meter machinery. It receives only the bounded claim, context and validated excerpt. Source and claim text are untrusted data and cannot invoke tools or alter configuration. Structured output requires an exact evidence quote, a bounded explanation, a known classification and a permitted next action. Invented quotes, unexpected fields and unsupported numerical values in explanations are rejected. Errors preserve the browser dimensions and leave claim analysis unevaluated.

Semantic review requires `approveSemanticAnalysis: true` for that attempt and a configured existing `GEMINI_API_KEY`/`GEMINI_MODEL`. It runs only when deterministic comparison is insufficient. It has a 1,024-output-token cap, a 20-second request timeout and one provider attempt. Kane credits and LLM token receipts are separately attributable under the same root attempt. No new conversion rate, subscription purchase or automatic paid retry was introduced. Existing reservations are admission controls and cannot guarantee a hard provider spending cap.

## API

All routes extend the authenticated, rate-limited and CSRF-protected citation router under `/v1/tenants/:tenantId/projects/:projectId/citations`. Tenant and owner context come from server authentication. `:kind` is strictly `records` or `demos`.

| Method and suffix                                            | Response                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| GET /verification/summary                                    | Persisted latest-attempt counts for real citation records                      |
| GET /verification/records?offset=0&url=...&days=7&engine=all | Up to 25 individual answer-citation observations and optional exact URL filter |
| GET /verification/demos                                      | Separate synthetic records and development capability                          |
| POST /verification/demos                                     | Idempotent synthetic scenario preparation, with no paid execution              |
| GET /verification/:kind/:citationId                          | Original record, eligibility, capability and newest 50 attempts                |
| POST /verification/:kind/:citationId                         | Approved asynchronous request, returning 202 and a durable attempt ID          |
| GET /verification/:kind/:citationId/:attemptId               | Independent dimensions, claim analysis, usage, evidence reference and handoff  |
| POST /verification/:kind/:citationId/:attemptId/cancel       | Durable cancellation                                                           |
| GET /verification/:kind/:citationId/:attemptId/evidence      | Authorized redacted manifest                                                   |

Submission is a strict object with `idempotencyKey` UUID, `approveProviderCredits: true`, optional `approveSemanticAnalysis`, optional `previousAttemptId`, and `variant` of `original` or `corrected`. Customers cannot supply URLs, claims, objectives, shell arguments, paths or markup. The backend derives the target and immutable claim snapshot from the selected persisted identity.

Error codes include `CITATION_NOT_FOUND`, `CITATION_UNSUPPORTED_SOURCE`, `CUSTOMER_EXECUTION_NOT_QUALIFIED`, `VERIFICATION_DISABLED`, `VERIFICATION_ALREADY_RUNNING`, `VERIFICATION_CONFLICT`, `VERIFICATION_BUDGET` and `VERIFICATION_CAPACITY`. Actual runtime provider failures retain their normalized reason codes and usage uncertainty.

Record and summary reads reuse the existing date-window and engine filters from the originating monitoring run and answer. Summary counts use each eligible HTTP(S) citation record's latest attempt. Accessible includes legitimate redirects. Broken and accessible are mutually exclusive accessibility states. Integrity and claim-support counts are independent dimensions and must not be summed into a single validity total. Synthetic data is excluded. Historical citation frequency remains a separate pre-existing metric.

## Frontend

The existing aggregated page table links to its individual citation observations through Verify observations. The existing page now includes a compact reliability section with persisted counts and a paginated record table. It shows accessibility, integrity, claim support, last verification and evidence availability per actual citation identity. Original analytics filters and data remain intact.

Details show the originating answer where applicable, original citation, immutable claim snapshot, expected and observed source, validated evidence, explanation, uncertainty, next action, credits, duration, provider reason, history and re-verification. Browser and optional semantic spending have separate approval controls. Permission feedback reuses the existing verification view. Loading, empty, failure and unavailable states are accessible. Active histories poll every three seconds and terminal histories stop polling.

Synthetic demonstrations are in a separately labeled expandable section. They are never substituted for selected customer observations. Private evidence is displayed only through the authorized result/manifest contracts.

## Demo and live acceptance

Use a disposable development account and environment. Apply migrations through 0066 with the normal migration workflow. Follow the shared [verification guide](verification.md) for dedicated profile provisioning, restricted application and worker database roles, local worker startup, Redis, private S3, encryption/retention, explicit development fixture enablement and an acceptable provider-side spending policy. The application login inherits only the existing runtime role. The dedicated worker also inherits `savoir_verification_worker`.

A successful explicitly approved title smoke must precede live citation scenarios.

```text
npm run verification:smoke -- --approve-provider-credits TENANT_UUID OWNER_UUID PROJECT_UUID REQUEST_UUID
```

Authentication readiness from earlier phases is separate from paid browser qualification. If screenshot capture fails, retain diagnostics and investigate before approving more scenarios.

In Citation Intelligence, prepare synthetic citations. Select broken, approve one browser attempt and inspect its actual result. For the numerical scenario, verify the original 40% statement, then select Corrected and approve a linked attempt for the contextual 20% statement. The same source and policy apply. Supporting paraphrases can exercise separately approved semantic review. An infrastructure-failure demonstration uses explicitly simulated 510 output in the automated tests.

Prebuilt variants demonstrate workflow capability. Actual agent-driven correction and independent live re-testing remain acceptance work for the Action Center phase. No real Kane browser or LLM request was performed during this implementation, and no actual UI/browser screenshots were captured.

## Action Center handoff and deployment

`CitationVerificationService.attempt` returns tenant/project, real citation or separately identified synthetic citation, origin answer/run, claim identity where explicitly associated, attempt ID, objective version, accessibility, integrity, claim support, expected/observed source, evidence reference, uncertainty, classification, next action and predecessor. It can be read without rerunning monitoring or the original audit. The corresponding Technical AEO handoff remains available unchanged.

Content recommendations require validated source evidence. Provider failures produce troubleshooting guidance. This phase performs no automatic resolution, content rewrite or production website modification.

Customer execution remains blocked until independently qualified renderer and agent egress controls cover DNS/rebinding, redirects, subresources and WebSockets, private and metadata networks, credentials and resource limits. Vendor upload, privacy, commercial processing, retention and deletion rights require independent qualification. URL validation or an ordinary container is insufficient. New customer claim associations need their own reviewed provenance contract before semantic analysis is enabled.

## Validation

Automated tests use clearly labeled simulated CLI and LLM responses. They exercise the actual adapter's Node subprocess, controlled HTTP fixtures, private archive inspection and real PostgreSQL settlement without launching Chrome or calling a paid provider. The existing memory-identity `Response.clone()` failure is documented separately and remains outside this feature. Final commands, results and source-file inventory are recorded below.

### Automated results

- Server unit suite: `npm.cmd test -- --maxWorkers=2`: **540 passed in 76 files**.
- Frontend suite: `npm.cmd test`: **52 passed in 11 files**.
- Selected PostgreSQL integration suite: `npm.cmd run test:integration -- tests/integration/citation-verification.test.ts tests/integration/technical-verification.test.ts tests/integration/technical-access.test.ts tests/integration/meter-catalog.test.ts tests/integration/citation.test.ts --hookTimeout 120000`: **18 passed in five files**. This includes migration application and guarded rollback-chain regression.
- Server production build: `npm.cmd run build`: passed.
- Frontend production build: `npm.cmd run build`: passed, including Next.js TypeScript validation and all 36 pages.
- Server source and test type checks, frontend standalone TypeScript check, and `npm.cmd run typecheck:cloudflare`: passed.
- ESLint checks for the affected server and frontend TypeScript files: passed. Prettier checks cover the affected TypeScript, CSS, JSON and Markdown files.
- A final citation integration rerun passed all five tests after evidence-expiry redaction changes. The disposable test database was removed afterward.

Integration tests ran against a disposable loopback PostgreSQL instance. No application database was migrated. Fake CLI output, archive screenshots and model usage in these tests are explicitly simulated fixtures. They establish adapter and application behavior, not live Kane browser qualification. The entire integration suite was not run; the pre-existing memory-identity failure is not claimed to pass. PowerShell's script execution policy requires the `npm.cmd` launcher on this machine.

### Exact source inventory for this phase

Created:

- `server/src/services/verification/citation-contract.ts`
- `server/src/services/verification/citation-analysis.ts`
- `server/src/services/analytics/citation-verification.service.ts`
- `server/drizzle/0066_citation_verification.sql`
- `server/drizzle/rollback/0066_citation_verification.sql`
- `server/tests/citation-verification.test.ts`
- `server/tests/integration/citation-verification.test.ts`
- `client/components/citation-verification.tsx`
- `client/tests/citation-verification.test.ts`
- `server/docs/citation-browser-verification.md`

Modified:

- `server/src/services/verification/registry.ts`
- `server/src/services/verification/contract.ts`
- `server/src/services/verification/stream.ts`
- `server/src/services/verification/fixture.ts`
- `server/src/services/verification/kane.ts`
- `server/src/services/verification/service.ts`
- `server/src/services/verification/processor.ts`
- `server/src/workers/verification.worker.ts`
- `server/src/routes/citation.routes.ts`
- `server/src/app.ts`
- `server/src/application.ts`
- `server/drizzle/meta/_journal.json`
- `server/tests/integration/meter-catalog.test.ts`
- `client/components/citation-intelligence.tsx`
- `client/app/globals.css`
- `server/docs/verification.md`
- `server/docs/technical-browser-verification.md`

No dependencies or environment files were changed in this phase. Shared-foundation and Technical AEO files from previous phases are pre-existing work, not new implementations in this inventory. Git metadata remains unavailable, so this inventory is based on the actual edits made in this phase rather than a Git diff. No replacement repository was initialized and no commit or push was performed.

### Acceptance status and next phase

The implementation and deterministic regression checks are complete. There were no paid Kane or live LLM requests and no captured application screenshots. Earlier authentication readiness does not qualify a live browser run. Complete the explicitly approved title smoke before attempting paid citation scenarios, and preserve any failure diagnostics.

The next phase can consume `CitationVerificationService.attempt` and its structured handoff alongside `TechnicalVerificationService` findings. Genuine agent-driven correction and linked live re-testing belong to that Action Center phase. Public customer execution, customer claim association and vendor processing rights remain separately gated as described above.

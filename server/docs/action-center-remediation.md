# Action Center agentic remediation and linked verification

This phase extends Savoir's existing Action Center. It adds evidence-linked proposals, exact human approval, controlled synthetic corrections, immutable target revisions, independent Kane re-verification and an evidence-backed resolution sub-state. Existing Action Center priorities, assignments, comments, manual completion, CSV export and AEO/GEO scores retain their meaning.

## Existing architecture and reused integrations

Action Center already lives in `src/services/action-center/action-center.service.ts`, `action-harvester.ts`, `fix-generator.ts`, `action-verifier.ts`, its authenticated router and `client/components/action-center.tsx`. Actions use `action_items` with backlog, todo, in_progress, done and dismissed statuses; comments use `action_comments`. The harvester combines module findings and deduplicates by module-specific keys. Existing FixGenerator output is explicitly estimated deterministic guidance. Existing ActionVerifier performs HTTP checks when manually completing applicable actions. None of that output is represented as a new live AI-agent decision or a Kane result.

The new `ActionRemediationService` consumes `TechnicalVerificationService.attempt` and `CitationVerificationService.attempt`. It retrieves persisted browser findings without rerunning a crawl, audit, monitoring run or source extraction. Technical sources retain finding and audit IDs. Citation sources retain citation, answer and monitoring-run IDs. Synthetic citation IDs are a separate discriminant. No answer-wide claim association is inferred.

Shared `VerificationService`, the existing KaneProvider, VerificationProcessor, BullMQ queue, verification worker, private evidence processing and Savoir Meter remain the only browser execution infrastructure. The existing GoogleGenAI SDK, `modelJsonSchema`, Zod, `measureExternal`, `shadowFetch` and `withShadow` support the proposal agent. There is no new dependency, browser worker, billing system, arbitrary code runner or customer publishing mechanism.

Content Studio's existing approved publishing/revision system has a different target authority. This phase does not grant it authority over customer websites. Future AXO and Content Studio integrations can consume the discriminated findings and proposal references, after separately reviewed scope and revision adapters.

## Handoff and action reuse

Action remediation details return `context` containing:

- A discriminated source: technical finding/audit, real citation/answer/run, or synthetic citation.
- The original module handoff, tenant/project scope, objective identifier and version, expected and observed result.
- Current attempt, predecessor, status, reason, progress, reported Kane usage, evidence reference and expiry, and uncertainty.

`action_verification_links` enforces typed foreign keys, tenant/project/action/attempt provenance and one action link per attempt. Linking the same attempt again returns the existing action ID. Existing technical actions are reused by M8 finding identity. Citation actions are reused by M6 citation identity or the existing broken-citation dedup key for that persisted citation URL. URL aggregation alone never becomes a claim association.

Customer findings can be linked and reviewed; customer corrections and browser execution remain unavailable. Synthetic demonstrations require explicit `includeSynthetic: true` selection in an enabled development environment. They remain separate Action Center records, hidden by restrictive RLS from normal queries and explicitly excluded from normal action listing and executive-dashboard counts. No normal harvest starts a paid request or imports demonstration findings.

## Eligibility

Provider errors, screenshot failures, timeouts and unknown/over-budget usage lead to provider investigation guidance. They never justify website or content corrections. Missing, expired, cancelled or inconclusive evidence leads to manual review. Confirmed technical assertion failures, controlled missing destinations, destination mismatches and evidence-backed contradicted/unsupported claims can be proposal candidates. An accessible citation with insufficient claim evidence cannot establish a correction.

A successful check does not resolve unrelated static audit findings. Browser resolution is limited to the specific registered synthetic correction. Existing score formulas and technical issue statuses are unchanged.

## AI proposal agent

A proposal requires `approveModelUsage: true`, a configured existing Gemini provider, an eligible isolated demonstration and a validated screenshot-containing private evidence manifest. Input contains the normalized persisted finding, bounded validated observation, current typed target document, immutable policy, evidence reference and previous proposal history. Expired prior proposal decisions are omitted from the input.

The model returns only a strict operation decision, exact evidence attempt reference, an allowed probable-cause classification, low risk, bounded-evidence uncertainty and required human approval. It cannot return arbitrary prose quotations, URLs, paths, commands, code or markup. The server validates its selected operation and cause against the registered target and exact failed attempt. Invalid output becomes manual review; it is not coerced into a plausible correction.

Server-owned explanatory text and a concrete reviewable before/after change set accompany the model decision. These are controlled templates, not free-form model-authored patches. The model chooses the allowed operation based on normalized evidence. A decision of `manual_review` grants no executable correction.

The proposal persists its input SHA-256, input references, structured decision, actor, mode, revision and evidence attempt. Source excerpts are not copied into proposals, action evidence or timeline entries. Model input references and hashes retain traceability without creating secondary retained source text. The raw model prompt/content is not saved as a second evidence archive. Export reconstructs the actual structured model input from its references only while the required evidence remains available, checks its canonical input hash, and otherwise returns an explicit unavailable state. Provider usage is separately attributable using proposal ID as Meter root and source browser attempt as parent. A narrow owner-scoped SQL function projects model endpoint, model, receipt outcome and normalized units; raw Meter tables retain their existing operator access.

A live request uses a 512-output-token ceiling, 20-second deadline and one provider attempt, with no tools. Interrupted admitted requests remain `generating` until reviewed/cancelled and are never automatically replayed. Errors do not assert zero consumption. Simulated agents are accepted only with process `NODE_ENV=test` and are labeled in persisted proposal history.

## Controlled corrections and revision integrity

`fixture-revision.ts` defines an exact synthetic document schema. Its only fields are registered scenario, repair state and a constrained synthetic claim. Supported operations are:

| Operation                | Registered synthetic target behavior                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| restore_faq              | Replace the inert FAQ control with a native details/summary interaction and the registered answer |
| restore_navigation       | Restore the registered same-origin guide destination                                              |
| restore_content          | Restore required visible main content                                                             |
| restore_heading          | Restore the registered visible heading                                                            |
| repair_citation          | Restore the controlled unavailable source                                                         |
| replace_unrelated_source | Correct the registered unrelated destination                                                      |
| correct_claim            | Revise 40% to the source's contextual 20% pilot statement                                         |
| manual_review            | No correction permission                                                                          |

Only the approved structured operation can create a child revision. Original and corrected documents, parent links, hashes and actors are immutable. The canonical document SHA-256 covers scenario, repair state and claim, separated by newline; database and application recompute the same hash. These are hashes of the persisted typed content revision, not claims that a screenshot's pixel hash equals that document hash. Citation observations additionally retain the existing served source HTML hash.

The fixture renderer consumes that specific immutable document. Corrections change the actual served content/behavior at the **same logical target**, not the prebuilt `-fixed` or `-corrected` target selector. Re-verification keeps the original target, objective text, objective version and expected assertion. The worker fetches the referenced document under tenant/project/action scope, validates the hash and scenario, and passes it to the existing Kane adapter. The normalized result records `testedRevision.id` and `testedRevision.hash`.

For the numerical example the claim changes, while the supporting source and `citation-source-v1` validation policy remain unchanged. The synthetic citation snapshot trigger validates the claim against the immutable revision without weakening unrelated citation provenance.

No operation accepts a file path, shell command, browser instruction, executable code, arbitrary markup, credentials or external URL. Existing fixture CSP, GET-only routes, same-origin allowlists and customer-execution gates remain intact.

## Approval, lifecycle and resolution

The existing action status remains authoritative for normal task management. `action_remediations.state` is an additive sub-state:

`awaiting_proposal → proposal_generating → awaiting_approval → approved → awaiting_reverification_approval → reverification_queued → reverification_running → verified_resolution`

Alternative states are manual_review, correction_unsuccessful, inconclusive, provider_error, rejected, cancelled and rolled_back. An immutable `correction_applied` event records execution before the state starts awaiting separate re-test approval.

Each transition locks the action's remediation row. Approval binds the exact proposal ID and current target revision ID, source attempt and actor. Applying a stale, unapproved or already-superseded proposal fails. Correction application is idempotent for the same applied proposal. A model request UUID and re-verification request UUID prevent duplicate paid calls. The tenant admission lock serializes the model-call budget, and unique constraints protect pending proposals and browser attempts.

The default iteration limit is two admitted model proposals per action, configurable from one to three using `REMEDIATION_ITERATION_LIMIT`. `REMEDIATION_MODEL_CALL_BUDGET` defaults to two admitted model calls per tenant across remediation records, including failed or unknown calls; it accepts zero to disable admission and at most 100. This is a conservative count admission budget, not a guaranteed provider token or currency cap. Existing provider authorization, available account budget and acceptable spending controls remain required.

Failed re-verification can generate one separately approved subsequent proposal within the bounds. The agent receives the latest actual evidence and earlier decisions. A target already marked repaired cannot silently repeat the same operation: it requests manual review, preserving the failed feedback.

Rollback requires the exact current revision, no active re-test, and an eligible synthetic state. It creates another immutable child with the preserved baseline document, leaving prior revisions and results intact. It returns the demo action to todo/manual verification. Cancellation records an event and requests durable browser cancellation through VerificationService; late model output cannot become an approved correction.

Only a synthetic action can be marked `resolution_method=browser_verified`, distinct from manual resolution. Resolution requires a verified terminal result, current valid screenshot-containing evidence, the approved tested revision and hash, correct action/attempt provenance, unchanged target/objective/assertion, linked predecessor and satisfactory citation dimensions where applicable. Expired evidence, wrong revision, cancellation, provider errors and inconclusive results cannot resolve the action. Database triggers independently protect the revision provenance and current-evidence resolution transition.

Terminal reconciliation occurs when authorized remediation details/export are read; active UI polling drives it. The shared worker executes and settles the browser attempt as before. There is no extra background orchestration worker. A headless deployment that needs immediate action-state projection should invoke the same authorized reconciliation read after the terminal attempt.

## Persistence and rollback

Migration **0067_action_remediation** follows the inspected 0066 head. It adds:

- `verification_demo` and `resolution_method` on existing action items.
- Action verification links, immutable target revisions, remediation sub-state, proposal revisions and immutable events.
- `remediation_action_id` and `fixture_revision_id` on existing verification attempts.
- Typed/composite foreign keys, duplicate protections, RLS, immutable-history and provenance triggers.
- A narrow owner-scoped model usage projection.

The updated citation trigger preserves its existing rules and adds only the approved revision-backed synthetic claim path. The guarded rollback requires the repository's disposable test database naming pattern, the exact migration head and no retained remediation data or revision-linked attempts. Meter rollback tests unwind 0067 before 0066. No application database was migrated.

Evidence reads reuse the existing private manifest and retention boundary. Proposal decisions and derived change sets are redacted using **each proposal's own source attempt expiry**. Model-input hashes, IDs and event labels carry no excerpts. Immutable typed synthetic content revisions retain authored fixture content; they do not retain arbitrary extracted customer page text. Existing evidence sweep deletes S3 copies and citation excerpts through its original mechanisms.

## API contracts

Routes extend the existing authenticated, CSRF-protected, rate-limited Action Center router:

`/v1/tenants/:tenantId/projects/:projectId/actions`

All context comes from authentication, with owner membership and project checks in `withTenantClient`. Strict inputs reject unknown fields.

| Method and suffix                              | Input / behavior                                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| GET /verification/candidates                   | Optional includeSynthetic=true; up to 50 persisted typed attempts                      |
| POST /verification/link                        | attemptId, includeSynthetic; reuses or creates an existing-domain action, no paid call |
| GET /:actionId/remediation                     | Context, eligibility, cycle, proposals, revisions, linked history and events           |
| POST /:actionId/remediation/proposals          | idempotencyKey, approveModelUsage=true                                                 |
| POST /:actionId/remediation/decision           | proposalId, revisionId, decision=approve or reject                                     |
| POST /:actionId/remediation/apply              | proposalId, revisionId; apply exact approved synthetic change                          |
| POST /:actionId/remediation/reverify           | idempotencyKey, revisionId, approveProviderCredits=true; 202 with shared attempt ID    |
| POST /:actionId/remediation/cancel             | Cancel current workflow and any current browser attempt                                |
| POST /:actionId/remediation/rollback           | revisionId; create immutable baseline-restoring revision                               |
| GET /:actionId/remediation/evidence/:attemptId | Authorized linked private manifest only                                                |
| GET /:actionId/remediation/export              | Sanitized JSON demonstration record                                                    |

The export includes policy, source references, structured proposals and input hashes/references, human approvals, actual before/after documents, revision hashes, linked browser results, evidence availability, model usage projection, Kane credits, events and resolution. It remains tenant-authorized and is not a public sharing URL. Live acceptance is explicitly pending. No raw provider logs, original encrypted archives or public provider links are exposed.

## UI integration

The existing Action Center page and action details remain in place. Verification findings lets an owner link a persisted technical/citation attempt. An explicit checkbox opts into synthetic development records; these do not appear in the ordinary customer action board or reporting.

Existing action details embed source context, current and prior browser attempts, model proposal and actual change-set preview, exact approve/reject controls, application of the approved correction, revisions and hashes, rollback, separate model/browser spending approvals and an actual persisted activity timeline. Shared VerificationState provides accessible loading, error and permission feedback. Active model/browser states poll every three seconds; terminal states stop. Inspect evidence reads only the authorized redacted manifest. Preparing the demonstration record retrieves sanitized JSON for review.

## Reproducible demonstration and live gate

The title qualification result remains blocked before paid submission. See the retained `server/tmp/live-title-qualification-20261125/readiness-report.md`. Authentication and a balance probe do not establish successful live browser qualification. This phase made no paid Kane or LLM calls and captured no application screenshots.

Before live demonstration, satisfy the shared verification guide: dedicated account and restricted OS environment, acceptable provider spending controls, disposable database/Redis, migrations through 0067, restricted application/worker roles, private evidence storage and retention, and a successful **separately authorized** title smoke. Do not duplicate the title test or purchase credits under this implementation request.

After those prerequisites and separate execution approvals:

1. Prepare a synthetic FAQ finding in Technical Audit. Approve one original FAQ browser test.
2. Require genuine failed assertion feedback with validated evidence. A screenshot infrastructure error is a troubleshooting result, not a remediation candidate.
3. In Action Center open Verification findings, explicitly include synthetic records and link the failed attempt.
4. Review the evidence and current baseline document. Approve one metered model proposal.
5. Inspect the returned operation, probable cause, evidence reference, exact before/after change set, uncertainty and unchanged acceptance criterion.
6. Approve that proposal/revision, then apply it. Inspect the actual immutable child revision and hashes.
7. Separately approve Kane credits to re-test that revision. The original FAQ target and assertion are reused with a predecessor link.
8. Inspect the actual terminal result and validated evidence. Only sufficient success can produce browser-verified resolution.
9. Retrieve the sanitized demonstration record. Retain private evidence under the existing access policy.

For the numerical secondary scenario, start with the original persisted 40% synthetic citation verification, generate a proposal from its validated contradiction, apply the contextual 20% claim correction, and re-test the same source/policy. Prebuilt fixed fixtures alone are not proof of remediation; the above workflow records a new approved change informed by the failed observation.

A failed correction produces new evidence and manual/adaptive review under the configured iteration bound. Do not manufacture a failed correction or repeat a paid request automatically.

## Validation and implementation report

Automated tests use explicitly simulated browser/provider and LLM results. The remediation integration tests execute actual controlled HTTP fixtures, private ZIP validation, real PostgreSQL RLS/constraints, immutable corrections and Savoir Meter settlement. Separate shared regression tests exercise the actual Kane adapter with a simulated CLI and Redis. They do not launch Chrome, call a live model or qualify live Kane execution.

Final commands, results and exact file inventory are recorded below after validation. The pre-existing memory-identity Response.clone() failure remains outside this feature; the entire integration suite is not claimed to pass.

## Remaining limits and next phase

Customer execution, renderer/agent network isolation, vendor privacy/commercial rights, live title qualification, genuine failed FAQ browser evidence, a live AI proposal and an independently successful approved re-test remain acceptance gates. There is no automatic customer website modification or action resolution. The model's scope is intentionally limited to selecting constrained synthetic operations; arbitrary generated code is unsupported.

The next phase is the separately approved live demonstration in a qualified environment, followed by reviewed AXO/Content Studio adapters with their own target authority, provenance and acceptance policy. Existing platform functionality must be attributed separately from these verification and remediation enhancements.

Git metadata remains unavailable. No replacement repository, commit or push was created.

### Exact phase inventory

Created:

- `server/src/services/verification/fixture-revision.ts`
- `server/src/services/action-center/remediation-contract.ts`
- `server/src/services/action-center/remediation-agent.ts`
- `server/src/services/action-center/remediation.service.ts`
- `server/drizzle/0067_action_remediation.sql`
- `server/drizzle/rollback/0067_action_remediation.sql`
- `server/tests/action-remediation.test.ts`
- `server/tests/integration/action-remediation.test.ts`
- `client/components/action-remediation.tsx`
- `client/tests/action-remediation.test.ts`
- `server/docs/action-center-remediation.md`

Modified:

- `server/src/application.ts`
- `server/src/app.ts`
- `server/src/routes/action-center.routes.ts`
- `server/src/config/action-center-openapi.ts`
- `server/src/services/verification/contract.ts`
- `server/src/services/verification/fixture.ts`
- `server/src/services/verification/kane.ts`
- `server/src/services/verification/processor.ts`
- `server/src/services/verification/service.ts`
- `server/src/services/action-center/action-center.service.ts`
- `server/src/services/action-center/action-harvester.ts`
- `server/src/services/reporting/executive-dashboard.service.ts`
- `server/drizzle/meta/_journal.json`
- `server/tests/integration/meter-catalog.test.ts`
- `client/components/action-center.tsx`
- `server/.env.example`
- `server/docs/verification.md`

No dependencies or real credential/environment files were changed. Generated server/client build output is excluded from this source inventory. Prior-phase files in this list were extended rather than newly implemented. Git metadata is unavailable, so this records the actual edits made during this phase rather than a Git diff.

### Validation commands and observed results

- `npm.cmd test -- --maxWorkers=2` in server: **547 tests passed in 77 files**.
- `npm.cmd test` in client: **54 tests passed in 12 files**.
- Focused Action Center, remediation, verification, Technical and Citation unit regression: **44 tests passed in five files**.
- New PostgreSQL remediation tests cover actual typed handoffs, exact approval, stale approval rejection, unapproved correction denial, immutable revisions, no source/policy substitution, model admission and receipt idempotency, malformed model output, source-text injection resistance, evidence expiry, original action reuse, cancellation, failed correction feedback, bounded iterations, mismatched revisions, rollback and guarded rollback refusal.
- Server production build, source/test type checks, Cloudflare type check, frontend standalone type check and Next.js production build passed during validation. The frontend build generated 36 pages. Final source reruns are recorded below.
- Scoped ESLint and Prettier checks passed for the new and modified server verification/remediation files and new frontend component/tests. Existing Action Center layout was extended in place.

PostgreSQL used task-owned `savoir-action-remediation-test-db` on loopback port 62676. The existing application database was not used. Shared queue regression used task-owned Redis on loopback port 62677. Tests made no real Kane or LLM call. The optional original private-S3 round-trip test was skipped because no `S3_TEST_BUCKET` was configured for this phase; evidence-storage code is unchanged and is not claimed to have been newly qualified against a live bucket.

An initial linked re-verification test caught missing synthetic-action RLS visibility in the shared submission transaction; that was corrected. One regression command omitted the local Redis URL and failed before its queue test could run. A subsequent resource-interrupted run timed out and its queue test consumed an extra remaining fixture job. The isolated shared verification rerun passed **two tests, with the optional S3 test skipped**, using the local Redis URL and a 120-second test harness timeout. Product execution limits and evidence validation were unchanged. No automatic paid retry occurred.

The complete integration suite was not run, and the existing unrelated memory-identity Response.clone() failure is not claimed to pass. No real application screenshots, successful live browser verification or genuine live AI-agent remediation were captured during this phase.

### Final validation results

The final selected PostgreSQL regression command passed **28 tests across six files**:

```text
npm.cmd run test:integration -- tests/integration/action-remediation.test.ts tests/integration/technical-verification.test.ts tests/integration/technical-access.test.ts tests/integration/citation-verification.test.ts tests/integration/meter-catalog.test.ts tests/integration/citation.test.ts --hookTimeout 120000 --testTimeout 60000
```

The isolated shared queue command passed **two tests, with one optional private-S3 test skipped**:

```text
npm.cmd run test:integration -- tests/integration/verification.test.ts --hookTimeout 120000 --testTimeout 120000
```

The additional cancellation-during-dispatch regression passed in a final isolated remediation rerun: **11 remediation tests passed**. Combining the final remediation coverage with the Technical/Citation/Meter regressions and shared queue checks gives **31 passing integration tests across the selected runs, with one optional skip**. The larger entire integration suite was not run. Source/test type checking (`npm.cmd run typecheck`), server production compilation, `npm.cmd run typecheck:cloudflare`, frontend standalone TypeScript checking and the Next.js production build passed. New remediation file ESLint and scoped Prettier checks passed. Actual browser execution, screenshots and live model requests remain unperformed.

The final cancellation test ensures that cancellation arriving after shared submission but before Action Center linkage remains cancelled and cancels the new queued browser attempt. The final source/test type checks, server build, Cloudflare type check and frontend production build were rerun after that change. Both task-owned test containers were stopped and removed after integration testing. No existing application container or database was modified.

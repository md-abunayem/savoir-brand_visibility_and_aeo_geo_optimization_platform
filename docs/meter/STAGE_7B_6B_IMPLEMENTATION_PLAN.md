# Proposed implementation sequence after design review

**Status.** Engineering handoff only. Stage 7B.6B requires separate authorization. Suggested IDs below assume 0063 is still the journal tip at implementation time. Recheck the working tree, journal and installed procedure definitions in a new disposable DB before assigning migration numbers.

## Proposed additive schema and migration order

| Sequence | Proposed change | Rollback and gate |
|---|---|---|
| 0064 policy and enrollment | Add immutable policies/routes, signed approval records, subscription period bindings and enrollment history/control. Link existing meter_plan_versions and tenants with composite FKs. Default all activation controls closed; install zero enrollments. | Empty objects may be reversed in a disposable DB. Prove legacy procedure signatures, customer views and balances identical before and after. |
| 0065 funding provenance | Add economic source/alias keys, lots, movements and reversal cases. Existing Stripe authority gains a gated pending/posted branch for original denomination and period. Preserve legacy receipt/grant PKs and all legacy product mappings. | Run full legacy webhook/sandbox tests. Verify alternate ingress and adjustment SQL cannot mint weighted units. Refuse down migration after any source/lot/receipt exists. |
| 0066 quotes, bookings and terminal contracts | Add quotes, operation receipts, child holds, hold-to-lot splits, settlements, budget/capacity windows/bookings and evidence receipts; extend the active enqueue/finish/claim functions, retaining legacy entry signatures and behavior. Use a new SQL command version for quote confirmation. Capture original procedure hashes before replacement. | Validate empty enrollment, all legacy terminal paths, pending holds, dual-runtime replay and partial-insert rollback. A reader or worker lacking the new schema must be fenced off weighted work. |
| 0067 statements and controls | Redacted per-denomination customer statement, weighted checkpoint/residual projector paired with 0063, pending webhook recovery, portfolio booking inspection and independent remedy receipts. Legacy 0063 projections need an explicit legacy-origin run filter in a mixed DB. | Shadow compare with separate fixture denominations. Stop activation if a projection sums across units, includes another client or treats a synthetic expense as actual. Preserve evidence when rolling back UI. |

All names are proposals. Build the future prototype as disposable fixture SQL first, outside the deployable migration journal. An approval for fixtures alone does not authorize installing these migrations. Later deployable work requires forward migration probes with restricted roles, guarded empty-fixture reversals and exact pre/post schema diffs. Create a transaction-bound baseline for new weighted origin tags before any weighted admissions. Enforce that every new weighted run references its hold at commit. Trust the known legacy writers and pre-cutoff origin markers only. Never tag historical unknowns with a new denomination.

## Proposed SQL contracts

| Interface | Preconditions and atomic result |
|---|---|
| meter_enroll(tenant,plan_version,policy_digest,expected_epoch,approval_bundle) | Restricted release role; verify independent signatures and applicability, creation-time eligibility and expected epoch. Append event and advance DB fence in one transaction. Replay returns same receipt; changed command conflicts. No funding. |
| meter_issue_quote(project,selection,occurrence) | Authenticated project principal, verified eligibility. Derive policy, private rate/evidence version and public unit maximum server-side. Return original currency-free unit offer, selection digest and expiry. Zero financial movements. |
| savoir_monitoring_command(project,weighted_confirm,payload) → private enqueue | Tenant/project authorization, business key, quote, occurrence and cap. Recompute all selections under lock. Return immutable admission receipt or reject whole operation. Unquoted legacy requests for a weighted tenant cannot bypass the gate. |
| savoir_monitoring_claim / savoir_monitoring_claim_run; savoir_monitoring_finish(run,lease,status,result,error,delay) | Check dispatch booking and route before send. Resolve H and each lot from the stored hold; terminal transition and movement share one commit. Keep retry/preflight/quota-stop and expiry paths consistent. |
| savoir_apply_billing_event(normalized_verified_evidence) | Existing ingress calls once. Resolve original offer, merchant and period, check event and economic receipt identities, persist pending or apply eligible lot once. No checkout redirect entry. |
| meter_apply_remedy(approved_command_id,expected_digest) | Independent execution role, signed amount, tenant, denomination, exact source and cap. Insert durable command receipt and post authorized correction atomically. Replay returns original result. |
| meter_statement(scope,cursor); scoped checkpoint | Member/client-safe statement with stable cursor and UTC cutoff. Finance checkpoint requires existing independent Finance scope. Sources and totals partitioned by denomination and original currency. Unknown opening or cost remains null. |

## Services, routes and UI

1. Extend server/src/services/meter/customer.ts, server/src/routes/billing.routes.ts and server/src/validations/monitoring.validation.ts for canonical versioned quotes and decimal strings. Extend server/src/services/monitoring/monitoring.service.ts and server/src/routes/monitoring.routes.ts for the one confirmation receipt. Keep server/src/services/meter/calculator.ts responsible for simulation assumptions; production exposure needs an approved account-specific bound.
2. Wire server/src/jobs/monitoring-dispatch.ts, server/src/workers/monitoring.worker.ts, server/cloudflare/jobs.ts and server/src/services/monitoring/processor.ts to the same claim/finish contract. Extend evidence.ts and observation.ts in their existing service directories for verified evidence receipt and one attempt permit. Preserve durable dispatch IDs. Stage 7A's patch-by-substitution fixture cannot ship as a migration.
3. Extend billing-event.ts, billing.service.ts and stripe.adapter.ts inside server/src/services/billing for verified compact original object/line evidence and pending lifecycle. Keep stripe-sandbox.ts and 0060 test ledger isolated. Alter operator.service.ts and operator.routes.ts only for independent, scoped commands and audit. No second payment handler or wallet debit.
4. Gate every quota producer in the [feature inventory](STAGE_7B_6A_ARCHITECTURE_REVIEW.md). Add typed schema bindings in server/src/db/schema.ts for new tables in a later authorized stage. Prevent legacy onboarding starter units or the billing overview's lazy initialization from creating mixed entitlements. Explicitly route old clients to legacy-only or QUOTE_REQUIRED.
5. Extend client/components/meter-quote.tsx and monitoring-controls.tsx. UI transitions: editing → quoting → review exact children/maximum → confirming → accepted receipt → queued/processing → settled/partial/released. On expiry or change clear consent and show the new terms. On lost acknowledgement replay the same key. On funds/capacity denial keep selection, show no jobs created; no automatic purchase or retry. Display used, held, expired, corrected and available per denomination in authorized statements. Project admins cannot see sibling client allocations.
6. Extend client/components/meter-plans.tsx and meter-finance-checkpoint.tsx for signed readiness and distinct financial scopes. Authenticated admin view must distinguish draft, eligible-for-review, signed, enrolled, paused and superseded. Approval does not publish or enroll. Customer-pricing remains filtered through the existing published projection.
7. Use DB controls for enrollment, pay-in posting, admission and dispatch, recording scope and expected epoch. Application configuration may hide the UI or narrow operations further. It may never open a closed database gate or choose a denomination. Stop new work on route drift, unknown exposure, financial residuals, missing provenance or untrusted restore.

## Delivery order and handoff

**First approval:** fixture-only scope and provisional oracles from Product, Finance, Security, AI/Platform and Payments. **Then, if separately authorized:** implement inert schema/permissions in a disposable DB → implement and race source grants/lot splits → implement quote/admission/finish and reconciliation → exercise both runtimes and restart/restore → verify passive and scheduled entry points, browser consent and exclusions → independent review of redacted evidence. [Acceptance matrix](STAGE_7B_6A_TEST_BLUEPRINT.md).

Any later release first requires baseline backups, unique active writer, version-compatible binaries, empty-enrollment forward migration, negative capability probes, shadow statement comparison and rollback drill. A separately signed release could then enable one explicitly eligible new tenant within approved exposure, with enrollment paused for investigation on the first unexplained variance. Disable admission and paid dispatch on rollback; drain or release grandfathered holds using compatible workers, retain incoming payment evidence and immutable records. Never restore a database backward as a commercial rollback. [Decision and release owners](STAGE_7B_6A_APPROVAL_BLOCKERS.md).

## Exact source inventory

The review scanned 64 forward SQL migrations (0000–0063) and the journal, then traced the effective authorities and callers in the working tree. Migration-source fingerprint **88ae79a9ce1fdaca17c1138e69d1f78c6db43508680b0c360075e9a96267512c** is SHA-256 of sorted lines “filename, single space, SHA-256 of UTF-8 SQL with LF newlines, LF”. It identifies this checkout's sources, not an installed database. The following lists exact filenames grouped by their repository directory.

- `client/components/` — `customer-pricing.tsx`, `meter-finance-checkpoint.tsx`, `meter-plans.tsx`, `meter-quote.tsx`, `monitoring-controls.tsx`

- `server/cloudflare/` — `jobs.ts`, `runtime.ts`, `state.ts`, `worker.ts`

- `server/drizzle/` — `0000_numerous_the_stranger.sql`, `0001_sticky_sleeper.sql`, `0002_tenant_isolation.sql`, `0003_auth_sessions.sql`, `0004_email_outbox.sql`, `0005_wise_strong_guy.sql`, `0006_gigantic_night_thrasher.sql`, `0007_hesitant_blur.sql`, `0008_prompt_schedule_controls.sql`, `0009_project_discovery.sql`, `0010_auto_verify.sql`, `0011_onboarding_and_oauth.sql`, `0012_multi_engine_adapters.sql`, `0013_answer_pipeline.sql`, `0014_visibility_analytics.sql`, `0015_citation_intelligence.sql`, `0016_competitor_intelligence.sql`, `0017_public_grader.sql`, `0018_technical_aeo_auditing.sql`, `0019_agent_experience_optimization.sql`, `0020_content_intelligence.sql`, `0021_action_center.sql`, `0022_integrations_and_traffic.sql`, `0023_reporting_and_alerts.sql`, `0024_billing_and_admin.sql`, `0025_live_monitoring_pipeline.sql`, `0026_technical_audit_runtime.sql`, `0027_self_service_projects.sql`, `0028_technical_audit_evidence.sql`, `0029_crawl_provenance.sql`, `0030_connection_test_idempotency.sql`, `0031_workspace_runtime_access.sql`, `0032_prompt_creation_requests.sql`, `0033_schedule_creation_requests.sql`, `0034_stop_quota_retries.sql`, `0035_openrouter_engine.sql`, `0036_monitoring_request_queue.sql`, `0037_monitoring_failure_recovery.sql`, `0038_billing_runtime_access.sql`, `0039_billing_webhook_fulfillment.sql`, `0040_public_api_key_access.sql`, `0041_omniscient_molecule_man.sql`, `0042_prompt_library.sql`, `0043_technical_audit_workflow.sql`, `0044_brand_product_memory.sql`, `0045_customer_questions.sql`, `0046_content_publishing.sql`, `0047_performance_memory.sql`, `0048_competitor_answer_metrics.sql`, `0049_project_member_access.sql`, `0050_competitor_discovery_sources.sql`, `0051_project_analytics_snapshots.sql`, `0052_linkedin_publishing.sql`, `0053_operator_boundary.sql`, `0054_website_content.sql`, `0055_website_content_audit.sql`, `0056_meter_catalog.sql`, `0057_meter_simulator.sql`, `0058_meter_observations.sql`, `0059_customer_meter_reads.sql`, `0060_stripe_test_ledger.sql`, `0061_monitoring_settlement_evidence.sql`, `0062_memory_embedding_identity.sql`, `0063_meter_reconciliation.sql`

- `server/drizzle/meta/` — `_journal.json`

- `server/src/` — `app.ts`

- `server/src/config/` — `env.ts`

- `server/src/db/` — `schema.ts`

- `server/src/jobs/` — `cloudflare-queue.ts`, `monitoring-dispatch.ts`, `monitoring-queue.ts`

- `server/src/routes/` — `action-center.routes.ts`, `answer.routes.ts`, `auth.routes.ts`, `axo.routes.ts`, `billing.routes.ts`, `citation.routes.ts`, `competitor.routes.ts`, `content.routes.ts`, `grader.routes.ts`, `health.routes.ts`, `integrations.routes.ts`, `monitoring.routes.ts`, `onboarding.routes.ts`, `operator.routes.ts`, `project-management.routes.ts`, `project.routes.ts`, `public-api.routes.ts`, `qa.routes.ts`, `reporting.routes.ts`, `social-analytics.routes.ts`, `studio.routes.ts`, `technical.routes.ts`, `visibility.routes.ts`

- `server/src/scripts/` — `seed-meter-catalog.ts`

- `server/src/services/admin/` — `operator.service.ts`

- `server/src/services/billing/` — `billing-event.ts`, `billing.service.ts`, `credit-ledger.service.ts`, `stripe-sandbox.ts`, `stripe.adapter.ts`

- `server/src/services/content/` — `content-studio.service.ts`, `fact-checker.service.ts`

- `server/src/services/grader/` — `grader.service.ts`

- `server/src/services/intelligence/` — `qa-classifier.service.ts`

- `server/src/services/memory/` — `memory.service.ts`

- `server/src/services/meter/` — `calculator.ts`, `catalog.service.ts`, `customer.ts`, `model.ts`, `observation.ts`, `provider-usage.ts`, `shadow-admin.ts`

- `server/src/services/monitoring/` — `credential-preflight.ts`, `dataforseo.adapter.ts`, `evidence.ts`, `gemini-auth.ts`, `gemini.adapter.ts`, `monitoring.service.ts`, `multi-engine.provider.ts`, `notifications.ts`, `openai.adapter.ts`, `openrouter.adapter.ts`, `processor.ts`, `provider-errors.ts`, `serp.adapter.ts`, `types.ts`

- `server/src/services/` — `onboarding.service.ts`, `project-management.service.ts`

- `server/src/services/technical/` — `firecrawl-crawler.ts`, `technical-audit.service.ts`

- `server/src/validations/` — `monitoring.validation.ts`

- `server/src/workers/` — `foundation.worker.ts`, `monitoring.worker.ts`, `technical-audit.worker.ts`

- `server/tests/integration/` — `database-fixture.ts`, `financial-reconciliation.test.ts`, `weighted-cutover.test.ts`

- `server/tests/integration/fixtures/` — `operator-command.sql`, `weighted-cutover.sql`

- `server/` — `wrangler.jsonc`

**Design inputs.** Under docs/meter: STAGE_7B_6_IMPLEMENTATION_READINESS.md, STAGE_7B_5_IMPLEMENTATION_REPORT.md, STAGE_7B_5_REMAINING_GAPS.md, STAGE_7B_5_TEST_RESULTS.md, STAGE_6_CREDIT_CUTOVER_DESIGN.md, STAGE_7A_CREDIT_SIMULATION.md, STAGE_7B_3_COMMERCIAL_DECISION_REGISTER.md, STAGE_7B_3_CREDIT_POLICY.md, STAGE_7B_3_SUBSCRIPTION_POLICY.md, STAGE_7B_3_FEATURE_ENTITLEMENTS.md, STAGE_7B_3_APPROVAL_CHECKLIST.md, STAGE_7B_4_PROVIDER_ROUTE_AUDIT.md and STAGE_7B_4_CAPACITY_ASSESSMENT.md. Under docs/pricing: 11_OPEN_DECISIONS.md and 13_R1_FINANCIAL_EVIDENCE_GAPS.md. Under Savoir_Meter_Codex_Implementation_Kit: SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md and V4_ALL_24_PRICING_CANDIDATES.csv.

**Stage boundary.** Only the eight review documents were authored in 7B.6A. No implementation test was executed for the proposed contracts. The next decision is authorization to build and evaluate synthetic fixtures.

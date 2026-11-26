# Stage 7B.5 implementation

**Development scope.** Finance can import redacted expense evidence through the existing shadow workspace and capture a scoped checkpoint across provider, payment, ledger and monitoring sources. Evidence creation and access logging are the only new writes. Source financial records remain under their existing authorities. Verified production revenue, fully reconciled actual expense and historical opening balances remain unknown.

## Entry points and controls

Platform Admin → Meter → Observed costs and invoice reconciliation → Financial checkpoints requires the existing operator session, Finance capability and isolated operator database connection. Enter an enrolled synthetic tenant UUID, provider account alias and wallet category. Accounts are explicit security scopes because account-residual totals span the account. No scope is created automatically. A Finance user without a matching enrollment receives a scope error. The operator router applies CSRF to POST and no-store to sensitive responses.

POST /v1/operator/meter/observations/checkpoint accepts tenant, category, account and action. Capture persists the redacted projection, source hash, timestamp and PostgreSQL snapshot ID in one transaction. Export additionally requires the expectedId and expectedHash from the displayed checkpoint. If a contributing fact has changed, export fails with 409 and the transaction rolls back. Serialization failures have bounded retries. Both successful actions log the authenticated actor. Endpoint and UTC-month filters select observations for display; totals retain their declared full scope. Export includes immutable IDs/hashes and signed numeric amounts in original currencies. No raw prompts, provider secrets, private notes, invoice documents or evidence storage keys belong in the checkpoint.

**Example synthetic import** (through the existing invoice preview, then commit):

```json
{"dryRun":true,"lines":[{"vendor":"storage","account_scope":"fixture","bill_ref":"sample-bill","line_ref":"sample-line","category":"storage","amount":"12.50","currency":"EUR","incurred_at":"2026-11-01T00:00:00Z","evidence_ref":"sample-reference","evidence_class":"synthetic","attempt_id":null}]}
```

The EUR 12.50 remains unallocated until evidence supports attribution. Shared allocations should be supplied on the original line or as separately traceable correction deltas. Never duplicate a charge to make a residual disappear.

## Exact Stage 7B.5 changes

| Path | Purpose |
|---|---|
| server/drizzle/0063_meter_reconciliation.sql | Private scope enrollments and immutable checkpoints; Finance-only narrow function, audit, source projection, invoice provenance/allocation constraints. |
| server/drizzle/rollback/0063_meter_reconciliation.sql | Guarded disposable rollback of an unused reconciliation schema. |
| server/drizzle/meta/_journal.json | Register 0063 after 0062. |
| server/src/services/meter/shadow-admin.ts | Add immutable invoice fields, replay validation, allocation handling, transaction isolation, scope errors and stale export checks. |
| server/src/routes/operator.routes.ts | Mount the checkpoint under existing Finance and CSRF middleware. |
| server/src/config/operator-openapi.ts | Document checkpoint operation. |
| client/components/meter-finance-checkpoint.tsx | Scoped capture, exception/expense/payment tables and audited JSON export. |
| client/components/meter-observations.tsx | Integrate checkpoint and extend invoice import guidance and allocation labels. |
| server/tests/integration/financial-reconciliation.test.ts | Synthetic scoped checkpoint, authorization, discrepancy, corrections and currency cases. |
| server/tests/integration/meter-catalog.test.ts | Reverse 0063 first in both catalog rollback rehearsals. |
| server/tests/integration/stripe-sandbox.test.ts | Exercise a signed multi-line invoice for one payment and verify that incomplete line identity prevents a match. |
| client/tests/browser/meter-plans.spec.ts | Exercise scoped capture, missing wallet display and export in existing Finance browser fixture. |
| docs/meter/STAGE_7B_5_IMPLEMENTATION_REPORT.md | Scope and manifest. |
| docs/meter/STAGE_7B_5_PROVIDER_RECONCILIATION.md | Invoice, allocation and attempt methodology. |
| docs/meter/STAGE_7B_5_CREDIT_BALANCE_RECONCILIATION.md | Payment, hold, ledger and wallet authorities and residuals. |
| docs/meter/STAGE_7B_5_EVIDENCE_REQUIREMENTS.md | Future authorized collection procedure. |
| docs/meter/STAGE_7B_5_TEST_RESULTS.md | Validation counts and limits. |
| docs/meter/STAGE_7B_5_REMAINING_GAPS.md | Production gates, responsible owners and rollback. |
| docs/meter/STAGE_7B_6_IMPLEMENTATION_READINESS.md | Conditional next-stage handoff. |

No new fulfillment, adjustment, background collection or wallet procedure was introduced. Synthetic test arrangements inject missing or inconsistent source rows only inside disposable PostgreSQL. See the [test results](STAGE_7B_5_TEST_RESULTS.md) and [remaining gaps](STAGE_7B_5_REMAINING_GAPS.md).

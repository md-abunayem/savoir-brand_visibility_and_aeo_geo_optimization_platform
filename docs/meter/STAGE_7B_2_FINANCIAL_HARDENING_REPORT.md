# Stage 7B.2 financial settlement hardening

**Local verification passed.** Server units passed 509/509, client units 48/48, the 11 selected PostgreSQL suites 83/83 and the three browser suites 21/21. Node, Cloudflare and client typechecks and both ESLint runs passed. Two initial catalog rollback failures and their resolution are recorded in the test matrix. Stage 7B.3 commercial review can begin separately. The live operator adjustment endpoint still needs an approved replay contract before any automated compensation.

Migration 0061 replaces only the six-argument `public.savoir_monitoring_finish` definition. In 0037, a present key and absent or JSON-null hash made the rejection predicate evaluate to SQL UNKNOWN. PL/pgSQL skipped the exception. Empty keys and keys for other runs also passed with a well-formed hash.

The replacement requires JSON strings for both fields, matches the key to the locked row's tenant, project, run and active lease, and requires a lowercase 64-digit hexadecimal SHA-256 under C collation. These are the exact path and hash emitted by the shared processor after the storage write. The guard applies to success and refusal. A stale lease still returns false before validation. Failed, uncertain and retry paths keep their existing rules.

The SQL signature, owner, grants, SECURITY DEFINER setting and fixed search path survive CREATE OR REPLACE. Dependencies include the active worker, queue recovery and preflight functions. The migration contains no table writes, history replay or changes to holds. For a deployment incident, pause admissions, preserve pending holds and verify the running worker's evidence format. Prefer a corrected follow-up migration. Reinstalling the original 0037 function would reopen the evidence defect.

## Authority and replay audit

| Operation | Serialization and financial consequence |
| --- | --- |
| Admission | The owner command scopes the project, and enqueue checks the batch key and locks the tenant wallet. Accepted children each reserve one unit. Insufficient balance and insertion errors abort the transaction. Reuse the original client operation key on retry. |
| Worker claim and finish | Queue delivery identifies the run and engine. Claim issues a fresh lease. Finish locks the processing row by run and lease. Only its first terminal transition consumes or releases the hold and inserts a terminal monitoring event with the run ID. Requeue retains the hold. DB nonnegative checks protect the wallet. |
| Legacy credit history | The monitoring event links to the run. Customer usage reads terminal runs and the physical wallet. The separate CreditLedgerService.deductMonitoringRun method has no production caller in the source search. Attaching it to finish would deduct twice. No historical ledger rows were synthesized. |
| Stripe | BillingService passes normalized signed events to savoir_apply_billing_event. The event ID protects delivery replay and the reference/category unique grant protects the financial object across IDs. Pending invoices, late cancellation and proration use the existing handling. Sandbox reconciliation has a separate ledger. |
| Operator | The existing operator-only function validates and locks the target, and writes balance, credit history and audit atomically. Two authorized identical calls can legitimately represent two distinct commands. It has no retry identity. A disposable prototype delegates to this existing writer and saves a replay receipt in the same transaction. |

## Workspace manifest

Base is `main` at `8c4d2604b8d2febb351f09d6c8166090106fde84`. Entry status had 219 modified or untracked paths. Reconstruct the entry manifest from the 218 pre-edit fingerprints and four replacement fingerprints in [the stabilization report](STAGE_7B_1_STABILIZATION_REPORT.md), plus that report itself. Prior Meter migrations 0056–0060, earlier application work, pricing research and unrelated edits retain their prior ownership. Unstaged Git metadata cannot identify individual authors.

| Exact changed path | Stage 7B.2 content |
| --- | --- |
| server/drizzle/0061_monitoring_settlement_evidence.sql | Additive finish replacement |
| server/drizzle/rollback/0061_monitoring_settlement_evidence.sql | Disposable-only reverse migration guarded by database name and journal order |
| server/drizzle/meta/_journal.json | Register 0061 after 0060 |
| server/tests/integration/monitoring.test.ts | Legacy hold, evidence, rollback, retry and concurrent finish assertions |
| server/tests/integration/multi-engine-monitoring.test.ts | Use the actual worker key format for the model-change fixture |
| server/tests/integration/meter-catalog.test.ts | Reverse 0061 first in both catalog rollback rehearsals |
| server/tests/integration/weighted-cutover.test.ts | Use the actual worker key format for simulated settlement and restored checkpoints |
| server/tests/integration/fixtures/operator-command.sql | Disposable operator command receipt and restricted wrapper |
| server/tests/integration/operator-boundary.test.ts | Authorized replay, conflict, rollback and runtime denial |
| docs/meter/STAGE_7B_2_FINANCIAL_HARDENING_REPORT.md | Change and authority manifest |
| docs/meter/STAGE_7B_2_FINANCIAL_TEST_MATRIX.md | Validation results and executable case references |
| docs/meter/STAGE_7B_2_REMAINING_RISKS.md | Review and release gates |

Reproduce the path inventory with `git status --porcelain=v1 -uall` and compute byte fingerprints using `Get-FileHash -Algorithm SHA256 -LiteralPath <path>`. Compare mixed files against the Stage 7B.1 baseline before staging individual hunks. [Test matrix](STAGE_7B_2_FINANCIAL_TEST_MATRIX.md) · [Remaining risks](STAGE_7B_2_REMAINING_RISKS.md)

## Verification fingerprints

Stage 7B.1 report SHA-256 is `046f2c422f4f12d43053c55c0e439122cf9889f3a8e65ccafb6352b4f863877c`. The following are the final source, journal and test file SHA-256 values.

```text
cf226cdd92a23bdf7e7f3d3f09e06fe6ff7aeb5e66411ac0bb19e7929e03f4da  server/drizzle/0061_monitoring_settlement_evidence.sql
34449c0b913a6b3f21db7eefb99027f43c2d1b2d118852a793c1f2f2e3017b18  server/drizzle/rollback/0061_monitoring_settlement_evidence.sql
03b924074534d15c5ef033bc7c841688fff4c7c9011e3a3f176cb0a568da77cd  server/drizzle/meta/_journal.json
78a8137c58cb34a193ad11f4f2f78a63d5ae80404a7d96b36e4f1d659b95f6bb  server/tests/integration/monitoring.test.ts
e0f8fad3929c54bcd68c3418aa9809dcebe7a3f239a8a337ec357db958482308  server/tests/integration/multi-engine-monitoring.test.ts
fe24279398be556a00bab97f108740c6771bfbe13bf0231ba1ba31a3fd0d3f81  server/tests/integration/meter-catalog.test.ts
fac024082a8b92989c9a9ddddf23a5ebb624c205c04edc26be72dc3b5fbfbaee  server/tests/integration/weighted-cutover.test.ts
31981facf7ee697d4830beff2d223951091a74f2762f717867d707597aa389b5  server/tests/integration/fixtures/operator-command.sql
08a0aea39f3aafa820d3c02134d65393746edfe5ca07d5f8cbb5c4c900357b04  server/tests/integration/operator-boundary.test.ts
```

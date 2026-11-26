# Stage 7B.5 synthetic validation

All amounts, tenants, accounts and payment events in these tests are fixtures. PostgreSQL 16 with pgvector runs on loopback in disposable containers. The database fixture creates a separate database and a restricted runtime login. Checkpoint calls use the operator role and an explicitly enrolled Finance actor. Browser tests intercept the API. No production invoice, payment, observed account balance or provider request was used to establish a passing result.

## Test runs

| Validation | Result |
|---|---|
| Client unit tests | 48 passed across 9 files. |
| Stage 7B.5 restricted PostgreSQL fixtures | 5 of 5 passed on the final migration, including category denial, restore-to-prior-hash, null billable-unit evidence and redacted exports. A separate three-file run of checkpoint, Stripe sandbox and catalog rollback passed 11 of 11. An earlier run with Meter observations and catalog rollback passed 10 of 10. These counts overlap. |
| Server unit tests | 513 passed and the bcrypt compatibility case timed out in the full run of 514 across 73 files. The isolated bcrypt rerun passed with a 30-second test budget. All 514 have a passing result across the two runs. |
| PostgreSQL regression selection | 87 passed and one timed out across 12 files. The development provisioning case exceeded its own 60-second limit. The same case passed on its targeted rerun with the original limit. Vitest excluded 41 other tests by name on the rerun. A superseded run had been interrupted after 34 of 35 monitoring cases passed. |
| Browser selection | Initially 14 of 21 passed. Seven monitoring controls cases timed out. All seven passed in a single-worker rerun without altering the cases. A further Finance capture/export rerun passed with checkpoint ID and digest assertions. There were no skipped browser cases. |
| Static checks | Server, Cloudflare and client typechecks and server/client ESLint completed successfully during validation. |

## Evidence for the 25 requested cases

To reproduce the database selection, set DATABASE_URL and DATABASE_APP_URL to a disposable local PostgreSQL 16 server with pgvector installed. Point REDIS_URL and DASHBOARD_CACHE_REDIS_URL at a disposable local Redis instance. In the server directory run the following. The runner applies the current migration journal to randomly named test databases.

```text
npm run test:integration -- --hookTimeout 180000 --testTimeout 120000 financial-reconciliation meter-observations meter-catalog meter-simulator billing-fulfillment stripe-sandbox weighted-cutover monitoring.test.ts request-queue customer-meter operator-boundary isolation
```

The provisioning case sets its own 60-second limit. For browser tests use the project's local Next server, its mocked browser fixtures, one Playwright worker and PLAYWRIGHT_BASE_URL pointing to loopback. The focused Finance test lives in client/tests/browser/meter-plans.spec.ts. The full Node and client unit commands are npm test in their respective directories.

| Cases | Test and assertion |
|---|---|
| 1–3. Duplicate invoice, conflicting replay, late correction | Financial reconciliation and Meter observations replay an identical source line, reject altered content under the same key, and net a separately referenced negative correction. An incompatible correction aborts. |
| 4. Multiple lines | Invoice import sums separately identified lines within a bill. The signed Stripe sandbox fixture presents a paid invoice with two lines for one payment. The current single-line normalizer marks the evidence incomplete and withholds a match. A single provider bill reference alone cannot link its lines to a Stripe payment. |
| 5–7. Missing rate, invalid effective period, unknown returned model | Meter observations retain null totals and partial subtotals. Financial reconciliation rejects an empty rate period and checks that the overview exposes only the tariff evidence digest. Provider usage and rate matching distinguish requested and returned identities. |
| 8–10. Account mismatch, shared allowance, billed retry | Explicit account/endpoint mismatch rejects. Allocations of 3 and 4 out of 10 leave 3 unallocated. Replay preserves that remainder, and over-allocation fails. Separate failed dispatch IDs can have separate costs under the same root. Only the sourced attempt matches. |
| 11–13. Missing reservation, incomplete settlement, stale lease | Synthetic rows with absent batch evidence, a terminal state missing its event and evidence, and an expired processing lease increment distinct exceptions. |
| 14–16. Delivery replay, object replay, missing link | Signed sandbox fixtures and legacy fulfillment exercise repeated events, multiple event IDs, invoice-before-link, cancellation, refunds and dispute handling. A local grant with missing ledger evidence remains an exception. |
| 17–19. Absent wallet, unexplained change, unkeyed adjustments | An absent row stays null. An injected change in total inventory appears as an unexplained delta. Two unkeyed adjustments remain two rows requiring investigation. Neither equal values nor audit proximity establish duplicate command identity. |
| 20–21. Scope and currency | An unauthorized actor, foreign tenant and restricted runtime role cannot capture. Exports exclude raw references, private notes and foreign allocation keys. Mixed currencies yield review with no arithmetic difference. |
| 22–23. Stale export and job replay | Unchanged consecutive captures reuse a checkpoint. Changed evidence invalidates export. Returning to an older source hash preserves the intervening checkpoint and its inventory delta. |
| 24–25. Uncertain expense and prior settlement | Missing rates, failed calls, lost receipts, dispatch uncertainty and incomplete valuations remain explicit. Legacy monitoring and the Stage 7A simulation exercise settled/replayed operations. Capturing source records has no settlement or grant side effect. |

Read the [implementation manifest](STAGE_7B_5_IMPLEMENTATION_REPORT.md) for the changed paths and migration 0063. The [evidence procedure](STAGE_7B_5_EVIDENCE_REQUIREMENTS.md) specifies what Finance and Security must authorize before any actual-account comparison. Synthetic tests cannot establish an opening liability, real expense, signed commercial approval or a cleared payment.

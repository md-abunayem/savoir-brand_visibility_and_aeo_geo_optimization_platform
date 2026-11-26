# Stage 7A credit simulation

**Result: eight integration cases passed against disposable PostgreSQL 16 with pgvector.** A new synthetic wallet starting at 100 finished at (available 96, reserved 0, used 4) under the shipped procedures. A separate wallet finished at (64, 0, 36) under the draft weighted procedures. Four terminal history entries summed to 36. Deducting another 36 from the legacy wallet would consume 40.

The final TypeScript checks for server, tests and Cloudflare passed, as did ESLint on the final simulation suite. On Windows, the first local workerd launch stopped at a sandbox permission error writing Miniflare’s dev registry. The authorized rerun passed all eight cases.

## How the exercise runs

From `server/`, set `DATABASE_URL` to a disposable local pgvector instance whose test administrator can create and drop databases and roles. Run:

```sh
npm run test:integration -- tests/integration/weighted-cutover.test.ts
```

The existing fixture creates a random `savoir_test_…` database and restricted runtime login, applies the repository migrations, and creates verified synthetic owners. It executes the four-engine legacy comparison and creates a pending legacy hold **before** installing the test SQL. An additional guard checks the generated database name. The SQL file lives outside the Drizzle migration journal. It copies the installed function bodies, checks expected patch points, and substitutes admission/settlement logic only in the disposable database. Normal application imports and deployed migrations do not reference the fixture. The final fixture container was removed.

The experiment uses direct OpenAI 12, grounded Gemini 20, Serper Overview 2 and a synthetic DataForSEO Standard route 2. For illustration it commits refusal and successful no-overview results, releases failed and uncertain work, and keeps gross used unchanged after service-credit compensation. These choices need Product and Finance approval before carrying customer meaning.

## Assertions and limits

| Exercise | Observed outcome |
| --- | --- |
| Admission and replay | One parent key returns the original child IDs across concurrent requests. Reusing it with changed config conflicts. An atomic four-engine parent moves 36 from available to reserved once. Two terminal submissions for each child produce one effective transition. |
| Insufficient balance and partial insert rollback | 35 cannot fund 36. Earlier engine holds and inserted rows roll back when a later child fails. An unknown route and repeated observation key also reject the parent. Two simultaneous Gemini requests against 35 admit exactly one and leave (15,20,0). |
| Tenant fence and state | The restricted owner session cannot act as another tenant or submit its project. Foreign balance stays (100,0,0). Inactive enrollment and expired fixture quotes reject admission. Epoch change rejects a stale quote. A real pre-overlay one-unit hold and a later 20-unit hold both settle at their original amounts. The synthetic legacy Stripe subscription ID survives. |
| Retry, refusal, no-overview and expiry | One 12-unit refusal and one 2-unit accepted no-overview produce 14 used. A Gemini retry keeps its hold; the old lease cannot settle it. Failure and a timed-out lease release 22 in total. The real dispatch recovery function invalidates the expired lease. Final wallet is (86,0,14). A fourth attempted requeue ends in release. |
| Funding, service credit and reversal | Two distinct signed mock deliveries for one paid Checkout object race a legacy-unit admission. The real fulfillment authority creates one 1,000-unit grant. Duplicate refund commands restore one unit once. Excess compensation rejects. Replay of the compensating reversal changes the balance once. Final wallet is (1000,0,1). Missing crawl wallet stays absent. |
| Failure atomicity | Missing physical monitoring wallet rejects admission. An artificially maxed integer used counter causes settlement overflow. The statement rolls back all terminal effects and retains the hold; subsequent failed settlement releases it. Runtime cannot execute the fixture's administrative refund function. |
| Restore | A cold PostgreSQL database-template copy preserves an outstanding lease, a synthetic paid grant and its receipts. Both original and clone accept one terminal delivery, reject its replay and finish at (88,0,12). Replaying the grant under identical and different delivery IDs leaves 1,000 funded units in each database. |
| Runtime parity | Node and local workerd each dispatched a 12-unit request with the shared `executeMonitoringRequest`. Both reached the real processor, mocked provider and fixture SQL. A repeated workerd job caused no third provider call. Final wallet is (76,0,24). The workerd side uses a loopback RPC bridge for the processor/DB leg. Hosted infrastructure and native edge DB connectivity remain unmeasured. |

For a hold H and committed units C, admission changes available by −H and reserved by +H. Terminal settlement changes reserved by −H, used by +C and available by +(H−C). Both mutations are transactional. Grants, service-credit compensation and its reversal have separate references. The test never applies a weighted debit after legacy finish.

The restore is a local cold-clone replay, not a point-in-time disaster-recovery exercise across Stripe, object storage and queues. Fixture SQL does not implement a signed commercial policy registry, lot accounting, customer terms, production admission limits, or a migration plan for mixed-denomination balances. No historical customer evidence was accessed.

[Executable suite](../../server/tests/integration/weighted-cutover.test.ts) · [Test-only SQL overlay](../../server/tests/integration/fixtures/weighted-cutover.sql) · [Original acceptance matrix](STAGE_6_CREDIT_CUTOVER_DESIGN.md)

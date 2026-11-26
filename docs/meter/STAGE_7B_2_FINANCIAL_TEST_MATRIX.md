# Stage 7B.2 financial test matrix

| Validation | Final result |
| --- | --- |
| Server units | 509/509 across 73 files |
| Client units | 48/48 across nine files |
| Selected PostgreSQL integrations, including weighted simulation | 83/83 across 11 files in one run |
| Playwright monitoring, customer Meter and operator plans | 21/21 in local Edge |
| TypeScript and ESLint | Server source/test, Cloudflare and client typechecks passed. Server and client ESLint passed. |

Two earlier combined runs each passed 82/83. The catalog suite rehearses rollback twice. Both paths needed to reverse 0061 before 0060. The final run exercised both paths, including forward reapplication. A targeted fourth-attempt test also passed independently. Initial fixture-template setup used the wrong database login and succeeded after correcting the local connection. Browser output included the Node console-color warning. The database and Redis test containers were removed after validation.

Balances below are physical monitoring units in the order available, reserved, used. Tests use generated tenants, restricted runtime or operator logins and local PostgreSQL databases. The application settlement cases use the deployed legacy unit of one.

| Condition | Executable evidence and expected effect |
| --- | --- |
| Success and refusal with missing, null, empty or malformed evidence | The parameterized legacy test in `monitoring.test.ts` claims a run through the runtime role. It tests SQL null, absent fields, nulls, malformed or uppercase digests, non-string fields, empty keys and wrong tenant or lease paths. Each rejection retains (99,1,0), the original processing lease and zero terminal events. The other tenant stays at (100,0,0). |
| Valid evidence, stale lease, parallel finish and lost acknowledgement | The same test starts at (100,0,0). A stale token returns false. Two concurrent valid finishes return one true and one false. Replaying after commit returns false. Final state is (99,0,1), terminal run with cleared lease and exactly one event referencing that run with one unit committed. |
| Crash before settlement commit | A valid finish inside a restricted transaction returns true. Rolling back the transaction simulates loss before commit. The lease, hold and event count return to their pre-finish values. This exercises database atomicity without terminating a production process. |
| Crash after provider success and ambiguous evidence | `meter-observations.test.ts` injects parser, storage and settlement failures. Its receipt survives and the mock dispatch count stays one. `monitoring.test.ts` verifies uncertain releases, and `request-queue.test.ts` expires a claimed lease and recovers it without another generation. |
| Failed call, requeue, four-attempt exhaustion | The rate-limit test in `monitoring.test.ts` retains (99,1,0) after each of three internal retries. The fourth attempt leaves (100,0,0), a failed run and one terminal event with one released and zero committed. |
| Refusal and no overview | Refusal with valid evidence consumes one legacy credit. A successful no-overview result follows the success branch. The mixed-engine weighted fixture also exercises an accepted no-overview observation under the simulated policy. |
| Insufficient funds, duplicate delivery, tenant authority | Monitoring and request-queue suites exercise admission failure, rollback on insertion error, owner/project mismatch, denied direct wallet writes, Redis redelivery, stale jobs and repeated command keys. The wallet lock and request fingerprint distinguish replay from conflicting inputs. |
| Payments | `billing-fulfillment.test.ts` delivers the same signed paid invoice concurrently and a distinct event for the same financial object. The result is one grant per category, 8,000 monitoring and 2,000 crawl units and two ledger entries. Checkout creation alone confers no credits. Sandbox segregation is covered by `stripe-sandbox.test.ts`. |
| Repeated operator adjustment | The test-only command wrapper rejects runtime access. An excessive debit rolls back the receipt. Concurrent authorized retries then both return seven with one balance increase, one ledger entry and one operator audit. A changed amount or tenant for the same command conflicts. Distinct legitimate adjustments still use the existing operator tests. |
| Runtime and recovery parity | `weighted-cutover.test.ts` exercises Node and local workerd dispatch, settlement after checkpoint restore, stale leases and grant races. Its weights and overlay exist only inside random test databases. Customer Meter, multi-engine, simulation, catalog and observation suites verify adjacent read and shadow paths. |

## Reproduction

Use a new loopback pgvector PostgreSQL 16 container and Redis 7. In the empty disposable cluster, migrate the template database with the server's Drizzle migrator. Point DATABASE_URL and DATABASE_APP_URL at that cluster, and REDIS_URL and DASHBOARD_CACHE_REDIS_URL at the disposable Redis instance. Run from the server directory:

```text
npm run test:integration -- --hookTimeout 180000 --testTimeout 120000 monitoring.test.ts multi-engine-monitoring meter-observations request-queue billing-fulfillment operator-boundary weighted-cutover stripe-sandbox customer-meter meter-catalog meter-simulator
```

From each package run its unit, typecheck and lint scripts. Run the server Cloudflare typecheck separately. Start the client on a dedicated local port, set PLAYWRIGHT_BASE_URL and run `npm run test:e2e -- customer-meter meter-plans monitoring-controls`. The browser suites use fixture API routes.

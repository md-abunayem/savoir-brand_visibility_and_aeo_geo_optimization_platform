# Stage 1 · Private draft plan catalog

**23 November 2026.** The development seed created 24 immutable first versions in disposable PostgreSQL. A second CLI invocation verified all 24 and inserted zero. The 13 Individual Brand versions comprise one Free acquisition offer, one $5 one-time pass and 11 monthly candidates. All 11 Agency/Company candidates are monthly.

## Migration and access

Migration 0056 adds two global operator tables. A family has a segment-qualified slug. Each version owns its quota columns, original CSV fields, CSV hash, and illustrative base/stress assumptions, including the commercial PDF hash. Storing entitlements in the version row makes the price and quotas immutable together. A successor has a distinct ID, a unique family/version pair and a restrictive predecessor foreign key. The database enforces draft status, private visibility, a null Stripe price and disabled charging.

Both tables use forced RLS. The existing operator role can insert, read and delete eligible drafts. The ordinary application role has no catalog privileges. Insertions and deletions write snapshots and the authenticated database principal to the existing operator audit log in the same transaction. Updates are rejected. The development seed takes a transaction lock and checks existing snapshots before committing. A conflicting first version aborts the entire import.

The existing operator router serves these session-protected, no-store reads:

- `GET /v1/operator/meter/plans` lists draft versions.
- `GET /v1/operator/meter/plans/:id` retrieves one immutable version by UUID.

The route uses the same restricted operator pool as existing operator operations. A runtime without that pool does not mount the operator router. There is no customer route or HTTP write endpoint in this stage.

## Development use and rollback

For an explicitly local development database already migrated through 0056, set `METER_DEV_DATABASE_URL` to its operator connection and run `npm run meter:seed:dev` from `server/`. The command reads the original kit CSV and verifies its manifest checksum. It accepts LF or CRLF checkouts. It rejects a production environment or a non-loopback URL. The migration itself never seeds data.

The down script runs as the migration owner. It checks the Drizzle journal, refuses independent drafts or successor history, deletes eligible seed rows with audit, and drops only Stage 1 objects. Restrictive foreign keys and transactional DDL protect external references. A successful rollback retains the audit records and removes the 0056 journal entry so the standard migrator can reapply it.

## Changed paths

| Area | Files |
| --- | --- |
| Migration and schema | [Forward SQL](../../server/drizzle/0056_meter_catalog.sql), [rollback SQL](../../server/drizzle/rollback/0056_meter_catalog.sql), [Drizzle journal](../../server/drizzle/meta/_journal.json), [table declarations](../../server/src/db/schema.ts) |
| Development seed | [Seed and source validation](../../server/src/scripts/seed-meter-catalog.ts), [npm command](../../server/package.json), [shared CSV reader](../../server/src/utils/csv.ts), [existing QA CSV caller](../../server/src/validations/qa.validation.ts) |
| Operator reads | [Service](../../server/src/services/admin/operator.service.ts), [routes](../../server/src/routes/operator.routes.ts), [OpenAPI](../../server/src/config/operator-openapi.ts) |
| Verification | [PostgreSQL migration and seed fixtures](../../server/tests/integration/meter-catalog.test.ts), [operator HTTP tests](../../server/tests/operator-http.test.ts), this report |

## Verification and limits

| Check | Result |
| --- | --- |
| Development CLI against a fresh PostgreSQL 16 fixture | First run inserted 24 and verified 24. Second run inserted 0 and verified 24. |
| Concurrent import and source integrity | Two concurrent imports inserted 24 in total. A changed CSV checksum was rejected. A conflicting stored snapshot rolled back a partial import. |
| Snapshot fidelity | Distinct Brand and Agency $49 IDs by family, exact quota and source snapshots, null Free margin, correct cadences, draft-only defaults. Brand $49 preserves base cost $12.04585 and base contribution $34.89015 as draft inputs. |
| Billing isolation and reversibility | The fixture compared eight legacy tables across seed, rollback and reapplication. It rejected mutation, deletion of a referenced version, and rollback with an independent draft. Successful rollback retained deletion audit and allowed re-migration. |
| Automated tests | 40 unit/HTTP tests across five suites and 17 PostgreSQL tests across four suites passed. Integration suites covered the catalog, existing Stripe fulfillment, operator access and multi-engine monitoring. The final integration run used a 120-second setup allowance after an earlier billing fixture setup timeout. |
| Static checks | Server and Cloudflare typechecks passed. ESLint passed on the changed TypeScript paths. |

The test database and container were removed. Persistent development and production databases were untouched. No paid provider or Stripe calls, deployments, subscription updates or balance conversions were performed. Actual costs, production capacity, merchant mappings and weighted charging remain subject to the [readiness gates](IMPLEMENTATION_READINESS.md). Stage 2 requires separate approval.

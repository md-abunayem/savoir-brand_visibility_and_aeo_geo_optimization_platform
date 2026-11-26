# Stage 4 customer pricing and usage

The public selector at `/pricing` shows the latest eligible release per plan family. Eligibility requires a published version, public visibility, a recorded approval and no archive decision for that version. The existing catalog holds 13 Brand and 11 Agency draft candidates. With the current publication lock, both customer tabs show an empty state. The admin catalog retains the drafts. The mobile screenshot uses a fixture to exercise what a future release would look like.

## Customer reads

The billing screen reads the existing subscription, monitoring and crawl wallets, seat count and project usage in the owner-authorized tenant context. Agency projects share the workspace balance. Reserved credits and queued or processing jobs are separate measurements. The export uses the same owner authorization and customer projection. Invoice access uses the existing Stripe portal on request.

The forecast divides available monitoring credits by average daily consumption over the previous 30 days. It flags exhaustion or seven days of supply at that pace. Insufficient history yields an unknown estimate. A missing wallet is displayed separately from an exhausted one. Legacy subscriptions have no effective Meter version mapping. Their feature allowances remain unconfirmed where the subscription carries no evidence.

Monitoring quotes use the shared server observation calculation, explicit country/language pairs and configured engine information. Two prompts across three engines, two market pairs and three samples preview 36 legacy monitoring credits. Quotes expire after five minutes. Feature quantities use the simulator's unit definitions. Customer feature tariffs await approval, so the monetary quote is unknown. Reading the quote does not reserve credits or start collection. Customer monitoring responses and shared grader reports omit private cost fields. Original provider evidence remains available to the private accounting path.

## Changed paths

| Area | Paths relative to the repository root |
| --- | --- |
| PostgreSQL | `server/drizzle/0059_customer_meter_reads.sql`, `server/drizzle/rollback/0059_customer_meter_reads.sql`, `server/drizzle/meta/_journal.json` |
| Customer API | `server/src/services/meter/customer.ts`, `server/src/services/meter/model.ts`, `server/src/services/meter/calculator.ts`, `server/src/services/billing/billing.service.ts`, `server/src/routes/billing.routes.ts`, `server/src/config/billing-openapi.ts`, `server/src/app.ts` |
| Evidence and shared reports | `server/src/services/monitoring/monitoring.service.ts`, `server/src/services/grader/grader.service.ts`, `client/lib/types.ts` |
| Pricing and usage | `client/app/pricing/page.tsx`, `client/components/customer-pricing.tsx`, `client/components/customer-meter.module.css`, `client/components/customer-usage.tsx`, `client/components/billing-dashboard.tsx`, `client/components/landing.tsx` |
| Quotes at run entry points | `client/components/meter-quote.tsx`, `client/components/monitoring-controls.tsx`, `client/components/project-portal.tsx`, `client/components/technical-audit.tsx`, `client/app/content/studio/studio.tsx`, `client/app/grader/page.tsx` |
| Server QA | `server/tests/customer-meter.test.ts`, `server/tests/billing-http.test.ts`, `server/tests/grader.test.ts`, `server/tests/integration/customer-meter.test.ts`, `server/tests/integration/meter-catalog.test.ts`, `server/tests/integration/monitoring.test.ts`, `server/tests/integration/grader.test.ts` |
| Browser QA | `client/tests/browser/customer-meter.spec.ts`, `client/tests/browser/monitoring-controls.spec.ts`, `output/stage4-pricing-mobile-fixture.png`, `output/stage4-usage-fixture.png` |
| Report | `docs/meter/STAGE_4_CUSTOMER_PORTAL.md` |

## Verification and rollback

- Server unit suite passed 508 tests. Client unit suite passed 48. TypeScript checks passed for the client, Node server and Cloudflare server.
- Four Playwright scenarios passed against local Next.js with fixture responses. They covered mobile width, keyboard tab movement, accessible names and roles, currency and cadence, readiness, empty catalogs, pending jobs, exhaustion, export, and quote changes without submitting a job. Accessibility coverage used browser semantics and keyboard interaction. A human screen-reader session was outside this run.
- Disposable PostgreSQL tests exercised cross-tenant denial, owner-only seat totals, pooled usage, absence of wallet initialization, filtering approved/archived/deleted versions, protected monitoring evidence, and catalog rollback. A rolled-back fixture transaction exercised future publication while keeping the checked-in draft constraints intact.
- Migration 0059 adds two read functions and a scoped membership read policy. Revert application readers first, then apply its matching rollback SQL. The migration contains no customer balance, subscription, or plan updates. Only local fixture databases were migrated.

[Mobile price selector fixture](../../output/stage4-pricing-mobile-fixture.png) · [Billing and usage fixture](../../output/stage4-usage-fixture.png)

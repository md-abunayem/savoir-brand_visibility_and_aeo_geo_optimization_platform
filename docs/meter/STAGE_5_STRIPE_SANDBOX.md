# Stage 5 Stripe sandbox

Admin → Meter → Plans includes a Stripe sandbox panel for operators with the explicit `sandbox_merchant` capability. Stage 5 grants this capability to zero users by default. An operator can map an existing active test Price to a specific private draft version. Finance approval is required for a subscription or evaluation pass to reconcile. The existing 1,000-credit top-up has a separate test mapping.

## Operating the test workflow

1. After merchant authorization, configure the intended Stripe **connected test account** as `STRIPE_TEST_ACCOUNT_ID` and a dedicated `STRIPE_TEST_ENDPOINT_SECRET`. Use the test account event destination for `POST /v1/billing/test-webhook`. The signed envelope must carry its account ID and explicit test mode. Standalone deliveries lacking account identity are rejected. The existing live endpoint requires a signed, explicitly live event.
2. Deliver a signed `price.created` or `price.updated` event for an existing test Product and Price. The Price lookup key is the plan family slug or `topup_1000`. Its `metadata.savoir_version` is the decimal plan version or `1` for the existing top-up. Checks cover active per-unit pricing, the Product ID, USD minor units, quantity basis, and one-time or monthly cadence. Free acquisition and archived versions are ineligible. No Stripe Product or Price creation command is installed.
3. Select the SKU/version and submit its Price ID in the merchant panel. `POST /v1/operator/meter/stripe-test/mappings` records the immutable mapping and operator. Both the HTTP route and the database command check the merchant capability. The existing catalog price ID and customer subscriptions are outside this command.
4. Inspect receipts through `GET /v1/operator/meter/stripe-test`. Repeated deliveries retain one receipt per account/event. A reused event ID with different evidence fails. Eligible payments show a **test credit preview**. Invoice ID, Checkout Session ID and PaymentIntent deduplication prevent repeated previews. Linkage requires a consistent customer and subscription. A conflicting replacement or canceled subscription goes to review.
5. An unexpanded Checkout Session can be completed with a merchant-initiated test read. With separately authorized `STRIPE_TEST_READ_KEY`, the panel can call `POST /v1/operator/meter/stripe-test/lines`. This uses GET to confirm the account and retrieve the existing test session and line items. The command verifies account, session identity, test mode, currency, product, price and quantity, then appends limited evidence to the signed receipt. The original webhook remains immutable. Missing or ambiguous invoice payment, line or period evidence remains under review.
6. Partial refunds, disputes and charge refunds retain their object IDs, references, amounts and currency when supplied. Reversal links are evaluated from the available signed events, including late original payments. Settlement, cash return, automatic credit reversal, cancellation effects, proration, rollover and expiry remain pending. Amounts shown are Stripe object amounts in original minor units. The list is event history and includes multiple status events for one object.

## Database boundary

Migration 0060 creates three private, RLS-protected tables for test receipts, mappings and supplemental Checkout lines. A read function reconciles one account. Runtime has only the restricted test receipt write command. Operator routes use the existing operator pool and CSRF controls. The legacy signed ingress, `savoir_apply_billing_event` and its existing receipt/grant keys retain responsibility for live fulfillment. Test reconciliation writes no live receipt, grant, balance or subscription. Rollback requires an empty test ledger and no sandbox merchant assignments and checks migration order.

## Changed paths

| Area | Paths relative to repository root |
| --- | --- |
| Migration and schema | `server/drizzle/0060_stripe_test_ledger.sql`, `server/drizzle/rollback/0060_stripe_test_ledger.sql`, `server/drizzle/meta/_journal.json`, `server/src/db/schema.ts` |
| Stripe and billing | `server/src/services/billing/stripe-sandbox.ts`, `server/src/services/billing/billing-event.ts`, `server/src/services/billing/billing.service.ts`, `server/src/routes/billing.routes.ts`, `server/src/config/billing-openapi.ts` |
| Configuration and merchant authorization | `server/src/application.ts`, `server/src/config/env.ts`, `server/src/services/admin/operator.service.ts`, `server/src/services/meter/catalog.service.ts`, `server/src/routes/operator.routes.ts`, `server/src/config/operator-openapi.ts` |
| Merchant UI | `client/components/meter-stripe-test.tsx`, `client/components/meter-plans.tsx` |
| QA | `server/tests/integration/stripe-sandbox.test.ts`, `server/tests/integration/billing-fulfillment.test.ts`, `server/tests/integration/meter-catalog.test.ts`, `server/tests/billing-and-admin.test.ts`, `server/tests/billing-http.test.ts`, `client/tests/browser/meter-plans.spec.ts` |
| Report | `docs/meter/STAGE_5_STRIPE_SANDBOX.md` |

## Verification scope

The server unit suite passed 509 tests. All 12 PostgreSQL integration tests across sandbox reconciliation, legacy fulfillment and catalog rollback passed. The Edge browser merchant-workflow test passed. Client, Node and Cloudflare TypeScript checks and targeted ESLint checks passed.

PostgreSQL fixtures use disposable local databases, restricted runtime and operator roles, signed synthetic deliveries, and mocked Stripe GET responses. The browser fixture exercises a disconnected merchant, then submits a mapping against a mocked connection. The fixtures do not establish merchant authorization, account ownership, processor fees, settlement timing or live payment readiness.

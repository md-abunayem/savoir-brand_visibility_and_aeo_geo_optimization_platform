You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: Stage 1 — additive draft plan catalog, preserving current billing.

1. Reuse existing tables/services whenever possible; use reversible additive Drizzle/PostgreSQL migrations only. Define immutable plan versions and feature entitlement snapshots. Choose safe distinct slugs keyed by segment and tier (Brand $49 != Agency $49).
2. Implement idempotent development seed from `V4_ALL_24_PRICING_CANDIDATES.csv`. Exactly 13 Brand and 11 Agency variants; Free $0 acquisition; Brand $5 one-time evaluation pass; all others monthly. Seed all `draft`, `not_public`, `stripe_price_id=null`, `charging_disabled` and include exact CSV quotas and v4 cost **snapshot assumptions** (not verified actual costs).
3. Enforce referential integrity, unique version/slug constraints, admin-only write access, audited change events, server validation, and migration rollback fixtures. Do not touch legacy plan Stripe mapping or live balances.
4. Create read APIs returning draft versioned catalog for admin only. Production customer-facing catalog must continue existing behavior.
5. Tests: imported counts, repeat seed idempotency, distinct same-price plans, no live entitlement changes, unsafe hard delete blocked for referenced plans.
STOP after migration/code/test report. No paid calls or production migration.

You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: Stage 5 — Stripe TEST-MODE workflow expansion only, not live customer billing.

1. Inspect existing Stripe webhook normalization, receipt IDs, `savoir_apply_billing_event` and credit grant uniqueness. Extend, do not replace. Keep old live plan mapping untouched.
2. Add draft plan-to-Stripe Product/Price mapping admin workflow with sandbox-only commands and validation of SKU, amount, currency, billing interval, stripe test mode, price version and merchant role. Do not create products until test authorization and correct Stripe connection is confirmed.
3. Implement signed webhook reconciliation for approved test subscriptions and top-ups, immutable payment ledger, refunds/disputes/late invoices/idempotency, and safe incomplete evidence handling. Do not grant credits from checkout creation or URL redirect alone.
4. Preserve cancellation, proration, rollover and expiry as pending policy decisions unless approved. Show explicit not-ready reasons in UI.
5. Extensive fixtures for duplicated/late/webhook reversals, invoice-before-link, unpaid checkout, mismatched SKU/currency, canceled membership and test/live mode segregation. Verify no double grants or subscription replacement.
STOP before live Stripe API use or new charging.

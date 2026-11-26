You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: Stage 4 — customer-facing pricing, entitlements and usage UX, READ-ONLY/SHADOW.

1. Build responsive price selector with tabs Individual Brands / Agencies & Companies; public plans are only explicitly approved/published subset. Admin sees all 24 drafts. Customer sees exact monthly/one-time cadence, quotas, coverage examples and feature actual readiness states; no fake unlimited claims.
2. Implement customer plan summary, usage by engine/project, credit balance available/reserved/used according to existing auth, quota forecast, pending job status, subscription state, invoices via existing Stripe portal, low balance alerts, effective plan version and audit-safe exports.
3. Show pre-run quote for each selected engine/locale/sample and feature. It must be tied to canonical server cost calculation and may only display a model where available. Do not enable new weighted debits or customer recharge until explicitly approved.
4. Keep account/tenant isolation, agency client workspace pooling and seats; a customer cannot access another tenant's balances or internal provider cost.
5. Tests: mobile, keyboard/screen reader, currencies, uncertainty text, deleted/archive plan, exhaustion and pending job, cross-tenant data leakage.
STOP; provide screenshots or QA evidence, no live payment changes.

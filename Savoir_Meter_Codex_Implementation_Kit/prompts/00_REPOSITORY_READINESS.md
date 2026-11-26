You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: READ-ONLY reconciliation and implementation readiness. Do not change code, DB or config.

1. Locate actual source files, current payment/credit authority, runtime(s), existing billing admin/product pages, and all model routes. Confirm embedding lifecycle and GPT-4o replacement requirements.
2. Verify v4 CSV contains exactly 24 pricing candidates (13/11); map every proposed feature entitlement to code: IMPLEMENTED / GATED / MISSING. Note DataForSEO AI Mode is not already implemented unless source proves otherwise.
3. Identify schema conflicts between proposed `plan_versions`, current Stripe `tenant_subscriptions`, and monitoring credit reservations. Show how to seed drafts without touching active customer plans.
4. Enumerate unknown policy decisions D01–D24; identify which block draft admin editor versus charge activation.
5. Create `docs/meter/IMPLEMENTATION_READINESS.md` with module plan, exact files/tables to touch, reversible migration design, step-by-step release gates, and a test checklist.
STOP. Do not implement. Ask for approval to begin Stage 1 only after showing findings.

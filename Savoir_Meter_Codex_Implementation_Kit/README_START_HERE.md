# Savoir Meter — Codex Implementation Kit

**Use this as an engineering starting package, not a live billing deployment authorization.**

## Attach / place in your Savoir repository

**Primary:** `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md` + `V4_ALL_24_PRICING_CANDIDATES.csv`.

**Also provide:** the existing `docs/pricing/` documents, especially `10_METER_ARCHITECTURE_INPUTS.md`, `05_METERING_CATALOG.md`, `07_COST_RISKS_AND_GAPS.md`, `11_OPEN_DECISIONS.md`, `12_IMPLEMENTATION_ROADMAP.md`, and `13_R1_FINANCIAL_EVIDENCE_GAPS.md`. If absent from the repo, use the included `source_snapshot/` references. Include `Savoir_Competitive_Pricing_and_Business_Model_v4.pdf` as the commercial source, and the US-planned Master Compliance document as the legal-policy draft.

**Read these in this precedence:** actual source/SQL and deployment evidence → existing architecture and current-state audit → v4 candidate plan CSV → new implementation contract → open policy decisions → previous public rate estimates. For unresolved conflicts, STOP and report.

## Run prompts in order, one at a time

1. `prompts/00_REPOSITORY_READINESS.md` (read-only validation)
2. `prompts/01_SEED_24_PLAN_CATALOG.md` (safe additive draft catalog)
3. `prompts/02_COST_ENGINE_ADMIN.md` (cost simulation + admin CRUD)
4. `prompts/03_SHADOW_METERING.md` (actual usage/cost observation, no charging)
5. `prompts/04_CUSTOMER_PORTAL.md` (pricing and usage UI)
6. `prompts/05_STRIPE_SANDBOX.md` (sandbox checkout/fulfillment only)
7. `prompts/06_CREDIT_CUTOVER_DESIGN.md` (separate design and dry-run, not live weighted deductions)

Do not give all implementation prompts simultaneously. Review each stage output before the next. Production payment and charging activation requires a separately approved gate.

## Source and safeguards

- 13 Individual Brand candidates (including Free and a $5 one-time pass), 11 Agency/Company monthly candidates.
- Source costs/margins are illustrative: never claim guaranteed no-loss pricing.
- Existing monitoring credits and Stripe webhook financial authority remain unchanged.
- All candidate plans begin draft/unpublished, with hard-delete only for unused drafts.
- New admin cost preview must be canonical server-side decimal calculations with unknown-cost warnings.

You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: Stage 6 — approval-dependent weighted credit cutover DESIGN + disposable-DB simulation ONLY.

1. Compare proposed weights 12/20/2/2 (36 per four-engine cycle) with current 1-run=1 monitoring credit legacy SQL; prove why direct post-finish wallet deduction would double-charge.
2. Propose a single fenced transactional reservation/settlement path compatible with `savoir_monitoring_enqueue`, `savoir_monitoring_finish`, credit history and Stripe grants. Include insufficient balance, parallel runs, batch fanout, refunds, no-overview/refusal, partial results, retry, canceled account, backup/restore and deterministic cutover.
3. Reconcile historical balances and credit grants using only consented read-only evidence, never infer monetary liability from displayed credits or virtual crawl 500.
4. Define explicit Finance/Product decisions D01–D24, signed approvals, immutable effective versions, migration dry-run diffs, dual-read shadow testing, roll-back and incident response.
5. Implement only disposable DB tests after explicit approval; no production migration, no credit conversion, no actual money movement.
STOP with migration options, acceptance matrix and unresolved blockers for live activation.

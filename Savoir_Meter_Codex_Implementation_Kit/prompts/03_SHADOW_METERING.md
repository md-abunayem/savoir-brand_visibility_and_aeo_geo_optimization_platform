You are implementing Savoir Meter inside the existing repository. Read `SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md`, `V4_ALL_24_PRICING_CANDIDATES.csv`, all existing `docs/pricing/` audit/architecture/decisions, and actual relevant SQL/TypeScript source before working. Treat user-provided source prices as DRAFT hypotheses. Do not invent unknown vendor costs. Never introduce a second monitoring debit or duplicate Stripe fulfillment. Respect Node/Cloudflare runtime parity, tenant RLS, and immutable financial evidence. Return changed paths, tests, and blockers at the end. Do not deploy or use paid APIs.

TASK: Stage 3 — observation-only provider cost instrumentation and usage accounting.

1. Instrument existing OpenAI/Gemini/Serper/Firecrawl and any real DataForSEO provider integration only when confirmed. Record actual returned model, token partitions, reasoning included once, per-tool search action and official billable units; attempt/result, failure/uncertain metadata before parsing can discard it. Preserve private provider evidence with minimal metadata in audit tables.
2. Propagate root/parent/attempt/tenant IDs across existing PostgreSQL, BullMQ/Cloudflare queues and S3 evidence. Use transactional outbox and duplicate-safe event processing. Never mistake a queue retry for another paid provider attempt.
3. Build effective-dated rate registry with source evidence and original currency. Track known subtotal, unknown components and reconciled invoice differences, including payment and storage allocations separately; no false zero expenses.
4. Dashboard reads/cache hits must not trigger new paid monitoring. Collected AI answer from one model must not be relabeled as another engine or consumer UI.
5. Add admin actual-cost observations and reconcile import interface (read-only where possible) in shadow mode. No customer wallet changes, backfills or new monitoring charge codes.
6. Tests: provider success but schema/DB/evidence fail, ambiguity and duplicate delivery, exact usage partitions, cache behavior, cross-runtime parity.
STOP. Report remaining unknown costs, missing access and capacity requirements.

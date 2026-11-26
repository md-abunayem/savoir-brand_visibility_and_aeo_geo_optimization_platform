# Stage 7B.4 validation results

**One prospective migration gate failed.** A mock returned modelVersion=different-encoder and 768 finite nonzero values to MemoryService.saveBrandMemory. The method accepted the write and returned the synthetic row ID. The expected version-mismatch rejection did not occur. Dimensions alone therefore cannot support a safe encoder cutover. This probe used the mocks from tests/memory.test.ts with a successful mocked insert; the temporary test file was removed. It did not write customer data.

| Validation | Result | Evidence and limits |
|---|---|---|
| Mocked adapter, simulator, memory and worker units | 116/116 in 15 files | OpenAI action counts versus query strings, inclusive output and reasoning, OpenRouter routing, DataForSEO Live path and uncertain transport, Serper absence, missing rates, dated card and shared allocations, malformed vectors, classifier, grader and worker behavior. |
| Local PostgreSQL and workerd | 13/13 in two suites | meter-observations tests exercise schema/storage/settlement failure after provider response, effective account/model valuation and duplicate receipt/import. weighted-cutover tests cover synthetic per-tenant admission, atomic limits, stale leases, retries, restore and Node/workerd parity. These controls operate in a disposable overlay; a live weighted cohort has no budget certification. |
| Proposed returned-encoder gate | 0/1 | Wrong version with valid dimensions accepted. This is an open release blocker. |
| Mock capacity workloads | 96/96 | 24 CSV plans x four cohorts, synthetic round-robin servicing up to 100 attempt-equivalents per day for 30 days on each symmetric engine. Verified admitted=min(demand,3000) and remainder=max(0,demand-3000). Fractional work represents expected retry load. This does not benchmark network latency, DB throughput or worker fairness in deployment. |

Run from server: `npm test -- openai-adapter openrouter dataforseo serp-adapter meter-observations meter-simulator memory grader monitoring provider-reliability cloudflare-queue fact-checker qa-classifier`. For integrations set DATABASE_URL and DATABASE_APP_URL to a fresh loopback pgvector PostgreSQL 16 fixture and run `npm run test:integration -- --hookTimeout 180000 --testTimeout 120000 meter-observations.test.ts weighted-cutover.test.ts`. The disposable instance was removed. No paid transport or production database was used.

**Identity limits.** The receipt parser records the actual returned model when present. That assertion is weaker than enforcing a customer-approved exact model at admission and settlement. Likewise passing Live adapter tests does not validate Standard submission, billing or asynchronous recovery. Capture both as future negative acceptance cases. Wrong model or unpriced account must never silently acquire another SKU's rate.

**Source and deliverable manifest.** Reviewed config/env.ts, db/index.ts, wrangler.jsonc, workers/monitoring.worker.ts, monitoring adapters and processor, memory, technical crawler, content, classifier, grader, meter/provider-usage.ts, observation.ts, calculator.ts, model.ts, migrations 0036/0037/0044/0058/0061, mocked tests and the existing pricing, AI evaluation and Meter policy documents. This stage adds only these eight reports:

- [Provider routes](STAGE_7B_4_PROVIDER_ROUTE_AUDIT.md)
- [Model compatibility](STAGE_7B_4_MODEL_COMPATIBILITY.md)
- [Embedding migration](STAGE_7B_4_EMBEDDING_MIGRATION_PLAN.md)
- [Cost evidence](STAGE_7B_4_COST_EVIDENCE_MATRIX.md)
- [Capacity](STAGE_7B_4_CAPACITY_ASSESSMENT.md)
- [Plan readiness](STAGE_7B_4_PLAN_READINESS.md)
- This test report
- [Reconciliation handoff](STAGE_7B_5_RECONCILIATION_PLAN.md)

**Decision.** AI Engineering owns the high-severity version fence and pinned model tests. FinOps owns missing account rates and invoice evidence; Platform owns actual supply, reserves and latency. First close identity and evidence permissions, then validate limits, then reassess margin. Stage 7B.5 preparation can proceed on separate authorization. Production charging, model substitution and re-embedding remain unapproved.

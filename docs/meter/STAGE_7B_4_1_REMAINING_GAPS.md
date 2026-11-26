# Remaining embedding and rollout gaps

**Eligible next work.** Stage 7B.5 reconciliation preparation can proceed separately. The identity fix closes the same-dimension mismatch found in 7B.4. Provider eligibility, cost evidence, migration approval and commercial release remain open.

| Boundary | Consequence and required action |
|---|---|
| Retired encoder | The requested text-embedding-004 remains pinned. An unavailable provider fails the operation. Select and evaluate a replacement independently using the Stage 7B.4 migration plan. No production generation or re-embedding was attempted. |
| Missing provider identity | A tagged row with a null returned model records a request to the pinned encoder. It cannot independently prove how a provider served an opaque alias. Require stronger attestation or a pinned supported snapshot before promoting a future model. |
| Historical retrieval | Pre-0062 rows have unknown provenance and are excluded from semantic results. Approved facts remain available through nonsemantic reads. Assess the ensuing coverage reduction with Product before any rollout. Never backfill a tag by guessing from vector length. |
| Mixed binaries | Apply additive schema before new callers. Coordinate rollout of every semantic reader; an older binary still runs its old unfiltered query. Keep the single-encoder database constraint until all writers/readers support isolated spaces. Use a separate version and quality gate for the successor. |
| Concurrency and duplicates | Sequential updates to the same target and revision reuse the completed embedding. Concurrent in-flight requests can both reach the provider; optimistic locking prevents the stale write. A fresh create without a target ID is a distinct create. A future distributed job queue requires a durable unique job identity and attempt receipts before enabling retries. |
| Rebuild and rollback | Inventory rows, sizes, independent query encoder availability, retention and restore policy with owner authorization. Compare same-version query/document ranks, recall, tenant isolation and cost before selecting any new read pointer. The supplied reverse migration is for disposable fixtures and refuses loss of recorded lineage. |
| Financial controls | No cost inference from 768 values or the acceptance/rejection of a memory write. Only authorized account rates, usage evidence and invoices can reconcile embedding spend. No new wallet or Stripe operation belongs to this migration. |

Stop at Stage 7B.4.1. Production rollout, cross-version migration and reconciliation imports each require separate authorization.

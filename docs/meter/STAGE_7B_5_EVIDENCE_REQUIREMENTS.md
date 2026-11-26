# Procedure for a separately authorized production evidence collection

**Current authorization covers synthetic fixtures only.** 0063 installs no scopes. Every checkpoint request requires an authenticated operator, Finance capability and database-owner enrollment for that actor, tenant, wallet category and provider account. Account residual totals are sensitive even when no tenant identifiers appear. Approve the account scope independently from tenant access.

1. Security and Finance sign the specific read-only collection purpose, tenant/category, merchant/provider account, original currencies, period, permitted source fields, retention, reviewers and deletion/legal-hold owner. Do not reuse synthetic enrollment or labels for production.
2. Platform confirms the role and database target from nonsecret identifiers, source schema versions, backups, snapshot availability, query cost and retention coverage. Set read-only credentials and a bounded statement timeout. Historical snapshots require contemporaneous backups or retained immutable checkpoints.
3. Under one consistent PostgreSQL cutoff capture physical balances, pending reservations/leases, terminal events, receipts/grants and ledger references. Record schema version and source digests. Log access separately from reads. Never infer a grant from a displayed balance.
4. Payments supplies separately approved signed event, account/mode, invoice, line, intent, SKU, payment state, periods, fees and reversals. Retain references and hashes; verify ownership before joining. Quarantine foreign, ambiguous or unmatched evidence.
5. FinOps obtains authorized vendor statement, original amount/currency, covered quantity, tariff version, unit and resource allocation evidence. Track late corrections as immutable deltas. Export minimum fields; exclude raw payloads, prompts, credentials, storage paths and freeform notes.
6. Finance reviews per-currency known subtotals, null totals, unexplained units and reconciliation status. Record rejected matches and open discrepancies. No correcting financial entry is implied by a checkpoint. Approve retention, chain of custody and period close separately.

The [manifest](STAGE_7B_5_IMPLEMENTATION_REPORT.md) lists the changed paths and 0063 rollback. [Tests](STAGE_7B_5_TEST_RESULTS.md) cover synthetic behavior only.

# Defect register

| ID | Case | Finding | Status |
| --- | --- | --- | --- |
| SAV-DEF-001 | SAV-PUB-001 | The default Individual Brands view advertises prices while its catalog says no plans are published. | Display cause identified in upstream main. Local correction prepared. Deployment and independent hosted verification pending. |

**Expected.** Visitors can identify available pricing options and distinguish an available offer from an illustrative or forthcoming price.

**Observed.** After clicking Pricing, the same viewport advertises a free preview, paid plans and a one-time pass, then displays an empty-state message. This is a presentation inconsistency. Availability for Agencies & Companies, checkout availability and the intended commercial state were outside this run.

**Phase 1 assessment.** The visible price summary and empty catalog are displayed together. The checkout’s [pricing component](../../client/components/customer-pricing.tsx) filters the public catalog by segment and explicitly renders the empty state when the filtered list is empty. Its [billing route](../../server/src/routes/billing.routes.ts) returns the published catalog. The captured requests returned 200 without retained response bodies. The deployed price-summary markup differs from this checkout. The evidence does not resolve whether the segment has no published plans, the deployed front end filtered them incorrectly, or the summary is intentionally illustrative.

**Phase 1 proposal.** Match the deployed revision to its source and confirm the intended public catalog. If the segment has no available offers, suppress or qualify the advertised prices for that segment. If offers should exist, trace the catalog and segment mapping and fix the confirmed discrepancy through the normal release process. Publishing or changing commercial plans requires separate authorization.

**Triage of Kane’s broken-link diagnosis.** The click ledger records success at `/#pricing`, and the final screenshot shows the pricing section. The external DNS error cannot establish a broken header link. The screenshot timeout is a runner failure. No navigation defect was filed for it. [Execution evidence](execution-report.md)

**Phase 2 disposition.** Upstream main supplies static prices even when the selected segment is empty. Its client also substitutes sample plans after certain API failures and calculates an annual discount absent from the Meter contract. The local patch uses the published catalog exclusively. The reason the production segment was empty remains unknown. See the [root-cause analysis](root-cause-analysis.md).

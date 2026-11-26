# Pricing correction summary

SAV-DEF-001 is a mismatch between literal public offer claims and the published catalog for the selected segment. Matching source also supplied sample offers after some API failures and calculated annual discounts without annual pricing in the catalog contract.

The [sanitized patch](pricing-correction.patch) changes exactly four frontend paths:

- `client/components/customer-pricing.tsx`: use published amounts/cadences; remove invented annual pricing and fallback offers; expose loading, error/retry and empty states.
- `client/components/landing-chrome.tsx`: replace fixed-price menu claims with category links.
- `client/tests/browser/customer-meter.spec.ts`: extend existing synthetic interaction scenarios.
- `client/tests/published-pricing.test.ts`: focused render regression checks.

Only the first two paths affect runtime components. The base is upstream `406f94cdeba61700f11ec09263f847f658d15957`. Four render checks failed before and passed after; they are included in the earlier 52 frontend unit tests. Four pricing browser scenarios also passed. Production build and type checks passed in the prior validation phase.

No plan prices, publication status, Stripe configuration, backend code, Worker configuration or database records are changed. The patch includes no credentials, Git history or customer fixtures. It remains a local correction; hosted verification is pending deployment. No public commit or release is included in this submission preparation.

# Pricing defect before and after comparison

## Before on the hosted application

![Original pricing inconsistency](screenshots/pricing-before.jpg)

Original execution `19d8f910-8416-4b32-8441-1f362d5c9b31` reached the pricing section. Its screenshot displays free, monthly starting and one-time price claims together with "No Meter plans are published for Individual Brands." Monthly and Annual discount controls are visible. The run remains FAILED / native BROKEN because screenshot capture timed out. The screenshot supports a display inconsistency; it does not establish why the catalog was empty or whether the other category had plans.

## After in the corrected local source

| Behavior | Original matching source | Corrected local implementation |
| --- | --- | --- |
| Offer claims | Literal prices in summary and navigation, independent of catalog | Generic category links; amounts come from published records |
| Billing cadence | Client calculates annual discounts without annual catalog contract | Displays the actual supported cadence; no invented annual price |
| API failure | Sample offers can replace a failed request | Explicit error/retry state; no fabricated availability |
| Empty/loading state | Fixed claims can remain alongside empty/loading content | Honest distinct loading, error and category-empty states |
| Local validation | Four focused render checks failed | Same four checks passed; four browser pricing scenarios passed |

The correction is based on upstream `406f94cdeba61700f11ec09263f847f658d15957`. The active deployed revision was not established. No corrected hosted screenshot exists. This comparison deliberately pairs genuine hosted before evidence with source and local-test after evidence; it does not imply a deployed visual comparison. Hosted re-verification remains pending deployment.

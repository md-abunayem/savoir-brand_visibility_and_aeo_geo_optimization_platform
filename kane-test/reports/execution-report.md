# SAV-PUB-001 execution report

**26 November 2026 · Public navigation and pricing · One authorized execution**

**Kane returned FAILED; the native pack classifies the test as BROKEN and the process exited 3.** Navigation to the pricing section succeeded. The final capture shows pricing options and an empty plan list for Individual Brands. The runner stopped on a screenshot timeout before completing its assertions.

| Run detail | Recorded value |
| --- | --- |
| Execution ID | `19d8f910-8416-4b32-8441-1f362d5c9b31` |
| Environment | Kane 0.10.9, existing Savoir/prod OAuth, Windows desktop Chrome 158, headless, 1920 × 1080 |
| Bounds | Eight maximum steps, 180-second CLI timeout, one run |
| Start | `https://savoir-client.sabbirhossainnde.workers.dev/` |
| Click destination | `https://savoir-client.sabbirhossainnde.workers.dev/#pricing`, recorded in the click step’s post-action state. The generic failure snapshot records the homepage URL without the fragment. |
| Steps | Three recorded outcomes. Navigation and click passed. The third outcome records the screenshot failure. |
| Duration | 131.4 seconds in the terminal result. The sealed test result records 187.029 seconds. |
| Credits | Kane reported 12.265925. Available balance went from 11,097.8129 to 11,082.8075. The balance fell by 15.0054, leaving 2.739475 unexplained by this receipt. |
| Evidence | Private native pack `.testmuai/evidence/19d8f910-8416-4b32-8441-1f362d5c9b31.evidence` under `tmp/savoir-pricing-44b8a3aa11/`. SHA-256 `96c13c2645877afecea656cdcefc8ff7550db8f777e323f0d03dbf0981248e87`. |

## Complete recorded objective

> From the Savoir homepage click the Pricing link in the main navigation. Verify that the resulting destination is the pricing page or pricing section and that named pricing plans or pricing options are visibly displayed. Report the final URL and the visible option names. Stop without selecting any plan or starting any transaction. Do not retry.

The complete supplied objective matches the recorded test body. The run accepted a pricing section as a possible destination because the earlier production capture identified a homepage anchor. This run did not establish a visit to the checkout’s standalone `/pricing` route.

## What happened after the click

| Requirement | Native observation |
| --- | --- |
| Use the main navigation | The click landed on the desktop Pricing link. Its recorded post-action URL ends in `/#pricing`. |
| Recognize the destination | The final captured viewport shows “Plans & Pricing” and “Choose a plan that fits your team.” |
| See pricing options | The screenshot shows Individual Brands, Agencies & Companies, Monthly, Annual, a free preview at $0, paid plans from USD 9.00/month and a one-time pass at USD 5.00. Individual Brands was selected. Its catalog reports “No Meter plans are published for Individual Brands.” No named purchasable plan card is visible. The other segment was untested. |
| Stop before transacting | The only recorded successful actions were opening the homepage and clicking Pricing. |

The failed step reports a **60,000 ms screenshot timeout**. Its saved screenshot nevertheless shows the destination. The HAR records a DNS failure for a request to `savoir.luxury`. Kane inferred that the header link pointed there. The click’s own post-action state and the screenshot contradict that inference. Two same-origin catalog requests returned HTTP 200; the HAR omits their response bodies. The deployment’s catalog contents and the purpose of the external request remain unverified.

### Native evidence references

Within the pack, the test directory is `tests/sav-pub-001-d56f094c/`. The homepage image is `steps/1-0-1/screenshot.jpg`; the click image and target are `steps/2-0-2/screenshot.jpg` and `steps/2-0-2/annotated.png`; the final pricing image and diagnostic are `steps/3-0-4/screenshot.jpg` and `steps/3-0-4/failure.yaml`. The click destination is in `logs/0-stability-ledger.ndjson`. The network observations come from `logs/0-network.har`.

### Demo summary

Kane clicked Pricing on the live Savoir site. Its final screenshot shows the pricing section, advertised prices and an empty Individual Brands catalog. Reviewing that screenshot and the click trace prevented a false broken-link report and identified a visible pricing inconsistency. The automated run timed out. [Defect disposition](defect-register.md)

Phase 2 verified the original archive checksum, screenshots, click ledger and step records. Two actions succeeded. No functional assertion step completed. The third recorded outcome was the screenshot timeout. The original FAILED/BROKEN verdict stands. [Root-cause analysis](root-cause-analysis.md)

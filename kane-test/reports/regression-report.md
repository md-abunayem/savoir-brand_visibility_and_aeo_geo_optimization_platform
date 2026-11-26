# Regression report

| Case | Baseline | Change | Independent execution | Result |
| --- | --- | --- | --- | --- |
| SAV-PUB-001 | Pricing section reached; catalog display discrepancy SAV-DEF-001; native run broken | No approved correction or deployment | None | NOT RUN |

After a correction and deployment are approved, use a fresh browser session, the same homepage, complete objective, segment and bounds. Obtain authorization for the additional Kane credits. Compare the click destination, offer labels, catalog state, screenshots and terminal verdict with the [baseline](execution-report.md). Preserve both execution IDs.

## Prepared hosted objectives
       
All three are NOT RUN. Obtain confirmation of exposure containment, an approved deployment and credit authorization before executing. Preserve the original target, browser and objective for the regression. An approved empty catalog can be correct; if the original objective requires visible named offers, record its actual verdict and the catalog state separately.

| Case | Start URL | Objective |
| --- | --- | --- |
| SAV-REG-001 | https://savoir-client.sabbirhossainnde.workers.dev/ | From the Savoir homepage click the Pricing link in the main navigation. Verify that the resulting destination is the pricing page or pricing section and that named pricing plans or pricing options are visibly displayed. Report the final URL and the visible option names. Stop without selecting any plan or starting any transaction. Do not retry. |
| SAV-PUB-002 | https://savoir-client.sabbirhossainnde.workers.dev/pricing | Verify the standalone pricing section opens. Record its final URL, selected category, and one published offer or the visible empty or error message. Stop before signup or checkout. |
| SAV-PUB-003 | https://savoir-client.sabbirhossainnde.workers.dev/pricing | Switch between Individual Brands and Agencies & Companies. Record published billing cadences and whether Monthly or Annual is selectable. Inspect an interval only if offered. Verify empty categories advertise no offers. Stop before signup or checkout. |

The installed 0.10.9 run help and skill expose `--timeout <seconds>` for the entire run. Neither documents a per-screenshot timeout switch. The 60-second native capture failure is a separate observation. A longer run timeout has no established effect on that capture. [Official CLI reference](https://www.testmuai.com/docs/kane-cli-cli-reference)

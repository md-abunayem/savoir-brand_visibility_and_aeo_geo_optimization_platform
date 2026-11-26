# Savoir verification submission package

Prepared for owner review. Nothing in this package has been submitted or uploaded by the agent.

Savoir is an existing AEO/GEO platform. The new event work is its Kane-Codex verification workflow, evidence-driven pricing correction and regression coverage. The application predates the hackathon. Eligibility is unconfirmed: obtain written organizer approval before submitting this workflow as an eligible entry. Do not describe the older platform as newly built.

## Confirmed results

- Hosted signup verification PASSED all 11 steps, including an explicit password mismatch assertion. No account was created and the captured HAR contained no POST requests.
- Signed-out dashboard access redirected to login. That run remains FAILED / native BROKEN because screenshot capture timed out; successful login and session persistence were not tested.
- 199 unique local functional checks completed across 28 selected suites. An earlier bcrypt check timed out in a combined batch, then passed in isolation in 7.61 seconds. Count that check once.
- SAV-DEF-001 pricing correction is prepared locally. Four pricing browser regression scenarios passed. Hosted correction verification remains pending deployment.

## Package contents

| File | Purpose |
| --- | --- |
| [Project description](01-project-description.md) | Purpose and transparent development history |
| [Verification workflow](02-verification-workflow.md) | Actual Kane-Codex communication and evidence review |
| [Technical report](03-technical-testing-report.md) | Final results, scope and limitations |
| [Pricing comparison](04-pricing-comparison.md) | Genuine hosted before evidence versus corrected local behavior |
| [Correction summary](05-correction-summary.md) | Root cause, four-file patch and validation |
| [Sanitized patch](pricing-correction.patch) | Two components and synthetic regression tests |
| [Demonstration script](06-demonstration-script.md) | 4 minutes 30 seconds |
| [Social drafts](07-social-post-drafts.md) | Two unpublished descriptions |
| [Evidence manifest](evidence-manifest.json) | File hashes, native execution identities and screenshot captions |
| [Signup screenshot](screenshots/signup-mismatch.jpg) | Genuine passing mismatch image |
| [Protected route screenshot](screenshots/protected-route-login.jpg) | Genuine login image; overall verdict BROKEN |
| [Pricing screenshot](screenshots/pricing-before.jpg) | Genuine unresolved pricing inconsistency |

## Publication boundary

Only the files listed by this package are candidates for publication. Native packs, HARs, cookies, credentials, raw logs, private owner reports, account identifiers, credit receipts, internal financial models and Git history are excluded. Screenshots use public interface content and synthetic inputs; password fields are masked. The public price claims are necessary defect evidence. No corrected hosted screenshot exists, and none is simulated.

This package is not approval to publish the surrounding repository. Historic sensitive-data exposure and repository containment require separate owner review. Scoped scanning does not certify external history, clones or caches.

## Owner actions

1. Review this exact package and obtain written eligibility confirmation under the [official rules](https://www.kaneclihack.sh/), disclosing the pre-existing codebase.
2. Complete repository containment and approve a sanitized publication scope. Do not upload the full workspace or native evidence.
3. Record and review the demonstration, upload it to YouTube, and replace the placeholder links in the two social drafts.
4. Publish the approved repository/package and two posts, then complete the [submission form](https://www.kaneclihack.sh/o/submit) with the approved URLs. These actions are manual and unperformed.
5. Supply the approved QA account and fixture manifest for later authenticated testing. Hosted corrected pricing remains pending an independently approved deployment and regression.

The previously reviewed official deadline is 26 November 11:59 p.m. IST, equivalent to 27 November 12:29 a.m. Asia/Dhaka. Fieldnote remains a separate candidate; no Fieldnote work is included here.

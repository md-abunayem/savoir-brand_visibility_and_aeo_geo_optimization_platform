# Final technical testing report

## Verified browser results

| Case | Execution ID | Verdict and established behavior |
| --- | --- | --- |
| SAV-FUNC-PUB-002 | `18de5c5c-ded3-4dd6-ae43-347b1b8d5672` | PASSED, exit 0; 11 completed steps including mismatch assertion. Empty submission stayed on signup. No account creation; captured HAR contained zero POST requests. |
| SAV-FUNC-PUB-001 | `b9cba434-db55-4093-a2f5-a9a749669c7e` | FAILED / native BROKEN, exit 3; protected dashboard redirected to login and sign-in form rendered. Screenshot capture timed out at 60 seconds. Signup validation was not reached. |
| SAV-PUB-001 | `19d8f910-8416-4b32-8441-1f362d5c9b31` | FAILED / native BROKEN, exit 3; homepage Pricing click reached the pricing section. Image showed fixed amount claims beside an empty Individual Brands catalog. No functional assertion completed. |
| SAV-P3-PUB-001 | `68e20c9a-7284-406c-984b-7f241434aad3` | FAILED / native BROKEN, exit 3; direct standalone pricing image showed the same unresolved inconsistency before deployment. Screenshot timeout; no correction pass. |

Signup terminal duration was 107.9 seconds; the native test scope was 274.863 seconds. Protected-route terminal duration was 279.4 seconds; native scope was 361.430 seconds. These measurements have different scopes and are preserved separately. The exact browser required-field invalidity was not separately asserted; only the empty-submit page state and explicit mismatch assertion are claimed.

## Local checks without double counting

The three existing backend functional batches yielded 142 passes, then 42 passes with one timeout, then 14 passes. This is 198 initial passes and one incomplete check across 28 selected suites. The owner-requested bcrypt follow-up ran the same compatibility check alone with one worker and a 60-second diagnostic limit; it passed in 7.61 seconds. Both hash directions and wrong-password rejection succeeded. Application code and persistent timeout settings were unchanged. Resource contention is plausible, not a proven cause of the original 10-second timeout.

Final coverage is **199 unique local checks completed across the same 28 suites**, retaining the original timeout receipt. The follow-up is not counted as another test. The suites exercise auth/HTTP validation, onboarding and visibility calculations, technical audit projections/rules, monitoring, citations, answers, competitors, content/Studio, Action Center, reporting and AXO with synthetic or mocked dependencies. These are not hosted module passes.

The earlier pricing frontend suite passed 52 unit tests, type checks and a production build. Its four focused render checks are included in those 52. Four separate pricing browser scenarios passed locally in 3.2 minutes. The earlier 22 backend billing checks are a separate baseline. No grand total combines overlapping phases.

## Limits and disposition

The dedicated QA account and populated fixture manifest remain unavailable. Successful customer login, session persistence, project selection and authenticated module journeys are NOT RUN. No real customer data or paid AI operations were used. No new high-priority product defect was established by the functional checks. SAV-DEF-001 is corrected locally; hosted correction verification is PENDING DEPLOYMENT.

Native packs remain private. The manifest identifies their genuine executions and SHA-256 values without exposing raw account, network or financial records. No further tests were run to prepare this package.

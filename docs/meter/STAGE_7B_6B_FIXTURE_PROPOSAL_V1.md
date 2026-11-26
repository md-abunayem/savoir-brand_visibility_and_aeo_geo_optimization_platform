# Stage 7B.6B fixture authorization request

**Decision pending · implementation blocked · 25 November 2026.** No authenticated fixture-only authorization was located in the repository records reviewed. The 6A approval register records unsigned proposals, and the implementation plan calls for a separate decision. The request to check this gate supplies neither signer identities nor approval references. This document records the scope on which the owners are asked to decide. [Approval gate](STAGE_7B_6A_APPROVAL_BLOCKERS.md) · [Implementation plan](STAGE_7B_6B_IMPLEMENTATION_PLAN.md)

## Baseline for the decision

| Item | Reviewed value |
|---|---|
| Checkout | Branch `meter-stage-7b-5`, revision `b0128b86a5f71fc0e9159fa3d89ce026c7f92672` |
| Migration journal | Index 63, `0063_meter_reconciliation`, timestamp 1794807771715. SHA-256 of the checked-out journal bytes: `97cf2586db94335c5e69487615bc549ee772e6c82851fba2d82c201fe98fc5e0`. |
| Acceptance criteria | Cases 1–30 in the [6A test blueprint](STAGE_7B_6A_TEST_BLUEPRINT.md). SHA-256 of the checked-out blueprint bytes: `805452f839cb56e4e1c0ea1948f37a4b9d7d9e68f5a59c79226dfe67af41b6d4`. |
| Scope version | 6B fixture proposal 1. Record the reviewed Git blob or immutable attachment digest for this scope with every decision. The blueprint hash identifies test expectations. A synthetic runtime policy digest has not been issued. |

## Proposed scope for signature

| Boundary | Proposed authorization |
|---|---|
| Data and principals | Generated tenants, one agency with two projects, an unrelated tenant, synthetic users, prompts, payments and lots. Use separate fixture owner/installer, restricted customer, worker, payment-ingress and finance/operator principals. Exercise cross-tenant denial, direct-write denial and independent approval using the restricted roles. |
| Environment | Local PostgreSQL 16 with pgvector and Redis in disposable instances bound to loopback, Node/BullMQ, local workerd/Queues, in-memory or local synthetic S3 evidence and a deterministic UTC clock. Use generated fixture-only credentials and synthetic signing keys. External provider and Stripe transports stay mocked. |
| Target verification | Require test mode, a dedicated loopback connection, a database created by this run named `savoir_test_<32 random hex digits>`, and a matching run/owner marker before installing fixture SQL. Reject inherited application DSNs, shared databases, remote endpoints and restore targets outside that run. Destroy only verified disposable resources. |
| Allowed SQL and files | Apply the existing journal through 0063 to the disposable database. Put proposed SQL in test fixtures outside the Drizzle journal. Within that database only, permit test-schema objects, restricted grants and guarded extensions of the existing admission, lease, finish and grant authorities. Test helpers, runtime adapters and assertions may live under the test tree. Preserve one terminal writer and one Stripe fulfillment authority. |
| Units and routes | Keep `LEGACY_MONITORING`, `LEGACY_CRAWL` and `WEIGHTED_MONITORING_V1` separate. Mock direct OpenAI Luna at 12, grounded Gemini at 20, Serper Overview at 2 and DataForSEO Standard at 2. Reject unknown routes and substitutions. One complete fixture cycle reserves 36. |
| Bounds for review | Proposed ordinary tenant cap of 200 synthetic weighted units, default opening 100, maximum 72 per operation for the two-market case. Use the smaller project and capacity limits specified in individual cases. Separate legacy fixtures use only their stated balances/grants. Isolate the BIGINT boundary case with a maximum opening of 9,223,372,036,854,775,807 and an attempted increment of one that must fail. Up to four counted mock sends per child. Maximum external spend is zero in every case. |
| Funding and expiry | Synthetic monthly allowance expires at its UTC period end, evaluation after seven days, purchased pack has no fixture expiry, promotion has an explicit fixture window and a correction inherits approved source restrictions. Spend earliest-expiring eligible lots first with deterministic tie-breaks. Pin the splits at reservation. A released hold on an expired lot moves to expired. Payment replay, freeze, revocation and capped compensation retain the original source and denomination. |
| Provisional outcomes | Valid evidence commits the pinned hold once. An explicitly authorized, documented Serper absence commits two units. Weighted refusal and unusable output release the hold. Legacy refusal commits one legacy monitoring unit. A safe retry keeps its hold. Unknown outcomes release through fenced recovery with no redispatch to resolve a discrepancy. A 35-unit wallet rejects a 36-unit offer before dispatch. Confirm the numerical and replay expectations for all 30 cases or identify disputed case numbers. |
| Prohibited operations | Production or shared DB access, migrations 0064–0067 in the deployable journal, weakened application RLS, changes to deployable charging paths, real enrollment or balance conversion, financial evidence collection, real provider or Stripe requests, live prices, grants or refunds, plan publication, embedding migration and deployment. D01–D24 retain their proposed commercial status. |

## Owner decision record

Each owner or reviewer should supply their authenticated identity and role, approve/request changes/decline disposition, scope version and digest, immutable decision reference, UTC decision time and validity window, exceptions or disputed cases, and any revocation reference. Record references to the authenticated decisions here. Blank fields and role names alone carry no authorization.

| Responsible role | Decision requested | Identity / UTC time / evidence reference | Status |
|---|---|---|---|
| Product | Confirm billable outcomes, grandfathering and customer consent examples | — | Pending |
| Finance | Confirm denominations, funding classes, caps, expiry and remedy examples | — | Pending |
| Security | Confirm environment, role separation, data boundaries and isolation checks | — | Pending |
| Engineering | Confirm baseline, permitted SQL, guardrails, recovery and test oracles | — | Pending |
| Payments reviewer | Review signed synthetic events, grant identity, reversals and test/live separation | — | Pending |
| AI/Platform reviewer | Review mocked route identities, permit ceilings and zero external spend | — | Pending |

**Gate result.** Stage 7B.6B has 30 blocked acceptance cases, zero executed, zero retries and no observed outcomes. No executable financial fixture was written or installed. Re-evaluate the gate when authenticated decisions covering the same scope are recorded. Disputed cases remain blocked until their expected behavior is resolved.

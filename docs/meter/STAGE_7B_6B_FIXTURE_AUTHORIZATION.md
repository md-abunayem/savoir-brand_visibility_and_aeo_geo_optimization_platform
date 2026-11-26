# Stage 7B.6B delegated fixture authorization

**Business decision communicated by the platform owner: APPROVED FOR SYNTHETIC FIXTURES ONLY.** The owner authorizes Stage 7B.6B Fixture Proposal v1 under the restrictions in the preserved artifact. **Production authorization: NOT GRANTED.** The implementation gate is pending authenticated evidence of this decision and the technical reviews below.

## Accountable-owner decision

| Field | Record |
|---|---|
| Authority | Delegated by Savoir’s three owners, according to the requester. The requester states that they are one of the three and that the other two delegated platform decision-making authority to them. No separate delegation instrument or signatures from the other owners were supplied. |
| Principal for confirmation | The authenticated GitHub connector returned **Md. Abu Nayem**, account **md-abunayem**, numeric ID **211202517**. The requester supplied the owner/delegate capacity. The local Git author setting alone cannot establish who approved this record. |
| Scope artifact | [Stage 7B.6B Fixture Proposal v1](STAGE_7B_6B_FIXTURE_PROPOSAL_V1.md). This is a byte-for-byte snapshot of the proposal the owner referenced. Its original pending fields describe the proposal before this decision. |
| Scope digest | SHA-256 `362293b8afe831c4ceac0fea26142e956dcefa75d9e66f3e9d68571d11a0957b`. Git blob ID calculated from those bytes: `049ff4417fab0a311b2312aa14bf150e65b44286`. Verify the blob in the eventual signed commit or reviewed PR. |
| Reviewed baseline | Branch `meter-stage-7b-5`, commit `b0128b86a5f71fc0e9159fa3d89ce026c7f92672`. Drizzle journal tip `0063_meter_reconciliation`, index 63. The [30-case blueprint](STAGE_7B_6A_TEST_BLUEPRINT.md) at that commit has Git blob `42310faf728a81157b4dd0472a69b98bc2d1a34c`. |
| Decision evidence | The owner’s instruction records the business decision in this session. **Authenticated Git decision reference pending.** No scope-specific signed decision was found locally. The GitHub connector could identify the account but could not search PRs for this repository. |
| Decision time (UTC) | **Pending authenticated confirmation.** Record the verified signed commit’s decision time or the owner’s PR review submission time in UTC. The session provides no independently verifiable timestamp for the earlier instruction. |
| Expiry and revocation | For owner confirmation with the scope: authority ends on completion of the 7B.6B fixture work or earlier owner revocation. A change to the approved scope, caps, baseline assumptions or test outcomes requires renewed review before the changed work runs. Revocation stops new executions and allows teardown of the identified disposable resources. Authority does not carry into 7B.7, a release or a commercial decision. |

## Scope verification

The proposal and its pinned blueprint cover generated tenants and projects, disposable local PostgreSQL 16/pgvector and Redis, Node/BullMQ and local workerd, mock evidence storage, mock provider transports and synthetic signed Stripe events. The three denominations remain separate. The four mock route weights are 12, 20, 2 and 2. Weighted refusal releases the reservation, documented and explicitly purchased Serper absence commits two units, and legacy refusal commits one legacy unit.

Confirmation reserves the entire batch atomically. Cases 1–4 include a 36-unit admission, rejection at 35 before dispatch, concurrent contention and rollback on a partial insert. The ordinary tenant cap is 200 weighted units, the operation cap is 72, each child allows at most four mock sends, and individual cases impose smaller project and capacity limits. The isolated BIGINT boundary case is the sole maximum-balance exception. The external spending cap is zero. All 30 numerical cases, lot-expiry rules, restricted-role tests and production exclusions in Proposal v1 are in scope. A real Stripe action, live provider call, customer enrollment, legacy conversion or deployable migration is outside this decision.

## Gate assessment

The delegated decision covers the **business scope**, including the provisional Product and Finance choices about synthetic outcomes, caps and funding. It records one accountable owner. No individual functional reviewer is credited with a personal sign-off.

| Requirement in the 6A gate | Current disposition |
|---|---|
| Product and Finance authorize fixture scope and expected financial outcomes | The delegate expressly approved the business scope in this session. The Git attestation must bind that delegation and decision to the exact digest. |
| Security and Engineering authorize role boundaries, migration baseline and disposable-environment safeguards | Technical authorization outstanding. Record who reviewed restricted credentials, target guards, teardown, one financial writer, recovery and the numerical acceptance criteria. |
| Payments reviews synthetic grant identities | Outstanding. Review economic-object/period deduplication, mode separation, and reversal and compensation identities. |
| AI/Platform reviews route fixtures and exposure bounds | Outstanding. Review route identity, absence/refusal evidence, mock-only dispatch, permit ceilings and zero external spend. |

The [approval blockers](STAGE_7B_6A_APPROVAL_BLOCKERS.md) require these functional authorizations and reviews before fixture implementation. They do not specify six distinct human signers for the fixture charter. A person covering multiple functions should explicitly attest the capacity and the review actually performed. Independent maker/checker controls and self-approval denial remain required **inside the financial prototype**. The delegated business decision alone supplies no evidence that the technical reviews occurred.

## Owner confirmation

From the owner’s own authenticated account, either sign a Git commit containing this record and the preserved proposal, or submit an approving review on a PR containing both files. A review can identify the immutable PR head and the decision without a commit having to reference its own hash. Suggested attestation for the owner to inspect and sign:

> Acting under platform authority delegated by Savoir’s three owners, I approve Stage 7B.6B Fixture Proposal v1, SHA-256 362293b8afe831c4ceac0fea26142e956dcefa75d9e66f3e9d68571d11a0957b, for disposable synthetic fixtures only, with the limits, expiry and revocation terms in this record. Production authorization is not granted.

Attach the signed commit SHA or PR review permalink and reviewed head SHA, verify the signer or reviewer against the account above, and record the actual UTC timestamp from that evidence. Supply the outstanding functional review references, identifying the reviewer, scope digest, disposition and any exception. No assistant-generated signature is part of this record.

**Execution status:** 0 of 30 Stage 7B.6B acceptance cases executed. All 30 await gate completion. Implementation, acceptance results and 7B.7 readiness cannot be reported as completed from this authorization record.

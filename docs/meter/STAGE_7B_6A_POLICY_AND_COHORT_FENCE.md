# Credit policy and enrollment fence

**Disposition.** Candidate for review. Product and Finance must sign the denomination, outcomes and exact cohort before a weighted entitlement can exist. The example below supplies deterministic inputs for future synthetic tests.

## Unit of account

| Field | Proposed immutable contract |
|---|---|
| Denomination | Legacy monitoring, legacy crawl and prospective weighted monitoring are three distinct service-unit types. No exchange rate. Each posting and statement carries tenant, category and denomination. |
| Scale and arithmetic | Whole units, scale zero. New stored amounts are PostgreSQL BIGINT from 0 through 9,223,372,036,854,775,807. Positive quantities for holds, funding and compensation. Signed movement deltas may be negative but resulting buckets cannot. Widen products and sums to NUMERIC before range checks. Transmit decimal strings, reject fractional, NaN, negative quantities and oversized strings before expansion. Apply separate, much smaller signed operational caps. Legacy INT limits still apply to legacy rows. |
| Weighted route key | Provider account alias + endpoint family + collection method + approved model snapshot or service SKU + tool configuration digest + market allowlist. Store binding revision, returned-model verification rule, acceptance rubric, worst-case provider spend in original currency and capacity calendar. A human-readable engine name cannot satisfy this key. |
| Proposed prices | Verified direct OpenAI Luna with approved search 12, Gemini with required grounding 20, Serper AI Overview presence check 2, DataForSEO AI Mode Standard task 2. One useful observation of each costs 36. Locally configured Direct OpenAI defaults to GPT-4o. Luna on OpenRouter is a distinct route. DataForSEO Live is a distinct product. Neither is an eligible substitute. |
| Time | Paid subscription period comes from the verified line, UTC half-open [start,end). Acquisition and paid evaluation have distinct one-time references and proposed seven-day validity. Bind occurrences to UTC instants. Boundary comparisons use database time after locks. |
| Budget | Tenant pool owns lots. Each project additionally has an allocation and period limit. Sum of committed client allocations must fit the pool. Match global and provider-account capacity, private spend envelopes and period headroom before any dispatch. Unresolved exposure closes admission. |
| Acceptance | Authorize the displayed maximum for an exact set of children. Commit an accepted child's pinned weight, release the rest. Product proposes a documented absence check as an accepted Serper observation and releases a refusal. Detailed outcomes and examples appear in the [settlement contract](STAGE_7B_6A_ADMISSION_AND_SETTLEMENT.md). |

## Immutable records and keys

Proposed names below are design identifiers. Reuse meter_plan_versions, its feature snapshot and approval history. Draft simulator rates and mutable deployment configuration cannot authorize a debit.

| Proposed relation | Required fields and constraints |
|---|---|
| meter_credit_policies | policy_id UUID PK, denomination, version, processable canonicalization version, rules JSON, SHA-256 digest unique, effective window, UTC creation, author. Immutable after insertion. Unique (denomination,version). Rules include lot classes/order, settlement/expiry rules, spend/quota limits, routes and review thresholds. |
| meter_policy_routes | (policy_id,route_id) PK. Bind exact endpoint/account/model or service identity, request/tool limits, eligible markets, positive weight and outcome rules. Digest covers sorted routes and rules. Incompatible updates insert a successor. |
| meter_policy_approvals | Signed append-only attestations over policy, plan-version digest, route subset, cohort criteria, environment, spend/capacity limits, term and decision IDs. Separate proposal author, approvers and release executor. Store signer subject, authority, signature/key version, evidence refs, signed UTC interval and revocation/supersession events. |
| meter_enrollment_events | (tenant_id,epoch) PK; cohort_id, policy_id/digest, denomination, plan_version_id, period-binding ID, effective UTC instant, action, approval bundle and prior epoch. Tenant control row serializes enrollment, admission, cancellation and stop. Monotonically increasing epochs, one effective binding at a time. Reject overlapping scheduled activations for a tenant. |
| meter_subscription_periods | Immutable tenant/merchant/mode/customer/subscription/line/period/price-to-plan binding; unique period entitlement business key with amendment linkage. Reference the established tenant subscription. Preserve old bindings for late webhooks and disputes. |

**Who can enroll.** Candidate cohort comprises newly created, explicitly contracted tenants on a specific future approved plan. Capture eligibility from onboarding and a signed offer before creating any legacy entitlement, trial grant or subscription. Verify absence of prior legacy financial activity, pending holds and existing membership in a legacy contract under the same tenant lock. Zero visible balance does not prove eligibility. If history is ambiguous, keep the legacy contract or quarantine the new enrollment for review. Pre-existing customers remain grandfathered. No historical scan assigns cohorts.

**Lookup inside every financial transaction.** Resolve authenticated tenant and project through membership. Lock the tenant control record (or serialize initial creation on the tenant row). Resolve the effective enrollment and signed period under database time. No enrollment ever recorded selects legacy. A prospective record pending, suspended, revoked or missing a valid required approval blocks new weighted work and old unquoted entry points. Revocation never converts a weighted wallet to legacy. A customer who has already been admitted settles from the reservation's pinned identity. A payment resolves from its original financial object and period binding. Neither settlement nor grant uses today's policy to reinterpret a past event.

**Version changes.** A new policy in the same denomination may consume an older lot only if its grant terms explicitly permit the successor; otherwise keep that lot in its own eligibility partition. A change of unit meaning requires a new denomination. Future cohort enrollment never converts a balance. Corrections require the original denomination and separate command authority. Expired quotes require new customer confirmation; admissions that already committed can replay their original receipt.

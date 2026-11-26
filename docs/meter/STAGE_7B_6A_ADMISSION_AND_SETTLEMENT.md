# Quote, atomic admission and terminal settlement

## Customer and SQL contracts for review

Today POST /v1/billing/meter/quote accepts counts and market pairs, reports legacy observation counts and a five-minute preview. It neither attests prompt revisions nor reserves funding. Existing manual runs and schedules use the SQL command/enqueue path. The active enqueue implementation descends from 0012 and its subsequent engine changes. It calculates a product of independent geo and language arrays per engine. A loop over four HTTP requests can admit only part of what the customer confirmed.

**Proposed quote API.** A separate authenticated POST under /v1/billing/meter/quotes takes projectId, an array of unique {promptId,revision}, approved route IDs, unique [{country,language}], samples and occurrence ID/time. Derive tenant, authorized principal and subscription server-side. Persist a short-lived immutable offer or an equivalent authenticated server-side quote record. Return quoteId, policyVersion/digest, enrollment epoch, planVersion, denomination, selection digest, redacted child breakdown, exact maximum units as a decimal string, UTC expiry, applicability of refusal/absence rules and availability uncertainty. A quote books zero units and zero supplier capacity. An exact future schedule needs a separately signed bounded schedule authorization specifying cadence, term, per-occurrence maximum and period ceiling. Each due occurrence still revalidates; missing mandate pauses the schedule.

**Confirmation.** Extend the existing project monitoring runs command to accept {quoteId,selectionDigest,maxUnits,occurrenceId} with Idempotency-Key. Proposed success 201/200 returns {operationId,runIds,denomination,reservedUnits,policyVersion,state}; authorized retry returns the prior receipt. A stale revision, changed epoch, conflicting key, expired unused quote, or incompatible funding returns 409 with a redacted reason. Budget insufficiency returns 402, forbidden project 403 or existing concealment response, exhausted capacity 429 with an honest retry window if known. No partial acceptance. An enrolled tenant submitting the old unquoted payload receives QUOTE_REQUIRED. Legacy household or project requests continue through their established authorization and legacy branch.

**Canonical inputs.** Sort stable UUIDs, normalize market codes against a pinned registry, use explicit pair objects, reject duplicates, bind prompt content hash, UTC occurrence, policy, term and quote maximum. Define a versioned canonical UTF-8 serialization for SHA-256 with decimal-string quantities, sorted object keys and canonical timestamps. Store canonical bytes plus digest, compare both for conflicting business keys. Ignore UI ordering. Row identity is (tenant,project,operation,prompt,revision,route,market-pair,sample-index,occurrence). An occurrence ID issued by the server and unique per authorized manual intent or schedule instant prevents a second operation key replaying the same quote. A deliberate fresh collection requires a fresh occurrence and confirmation.

| Proposed record | Key, references and lifetime |
|---|---|
| meter_quotes | quote UUID, principal, tenant/project, selection and canonical children or manifest digest, approved route snapshot, policy/plan/epoch, hard cap, issued/expires UTC. Immutable offer, unique accepted quote_id in operations. |
| meter_operations | Unique (tenant,project,command_key), (tenant,project,occurrence_id), quote_id. Store input bytes/digest, acceptance receipt and stable ordered child IDs. |
| meter_holds | One per monitoring_runs.id with explicit provenance, operation, tenant/project, denomination, policy/route/rubric, maximum and held units; closed by one settlement. Composite FKs enforce hierarchy. Separate immutable settlement row unique by run and hold. |
| meter_capacity_bookings | Per operation/child, resource/account/bucket/UTC window and bounded attempts, tokens, tools, money by currency, concurrency or deadline. Unique owner/resource/window. Used, unused and uncertain supplier capacity remain distinct. Tenant/project quota bookings use the same transaction. |

## Transaction pseudocode

    authenticate actor and establish original tenant/project scope
    begin; acquire locks in the order defined in the recovery report
    read accepted operation by key and occurrence, including after lock waits
    if same authorized key and canonical request: return original receipt
    if key or consumed quote conflicts: reject
    resolve DB cohort, entitlement period, allowed routes and stop switches
    verify unconsumed offer, clock, revisions, terms, authority and consent cap
    expand prompts × routes × explicit pairs × sample indices for this occurrence
    check distinct children, widened counts and per-request ceiling before allocation
    sum held units in NUMERIC; require sum = quote maximum <= consent cap
    book all tenant/project limits, compatible lot splits and capacity envelopes
    insert parent, run/hold/splits and durable queue intent for each child
    assert hold sum = splits = reserved delta; persist original receipt; commit
    dispatch committed run IDs from the database outbox

A failure rolls back even an earlier child's insertion or capacity booking. A missing wallet blocks admission. For a single prompt in US/en, one sample per route at 12+20+2+2 requires 36. With 35 funded units, reject before any queue intent or vendor request. With US/en and CA/fr there are eight children and 72 units; no US/fr or CA/en children. The bound for a proposed initial policy can be at most the legacy 500-child per-request limit and may be signed lower. A synthetic stress fixture can allow two pairs independently of a one-pair pilot.

## One terminal writer

Evolve savoir_monitoring_enqueue and savoir_monitoring_finish behind their current command and worker interfaces. The private enqueue helper must implement weighted admission as one parent transaction. Never call legacy enqueue once per weighted child and then add an adjustment. For one successful legacy child enqueue already reserves 1 and finish commits that 1. Another post-finish debit of 12 for the same work would consume 13 and a second writer could outlive a rolled-back acknowledgement.

Finish resolves the run and authoritative hold, reacquires locks in the global order, and verifies status=processing, exact current lease_id, tenant/project and stored denomination. Recheck after acquiring the row. Identify a grandfathered child by trusted legacy origin and its original admitted run identity. A missing weighted hold is corruption, never evidence of a one-unit legacy run. No web request, queue payload or current policy may supply the settlement weight. For successful evidence, require the 0061 canonical key monitoring/{tenant}/{project}/{run}/{lease}.json, its lowercase 64-hex SHA-256, and a trusted immutable evidence-write receipt verifying bytes and run/route/lease. SQL format checking alone cannot prove storage contents.

| Event under proposed weighted rules | Terminal effect and next state |
|---|---|
| Accepted complete, pinned route/tool/market with supported evidence | Commit H from reserved to gross used. One terminal row including route and evidence digest. |
| Explicit documented absence on Serper presence check | Commit 2 only if quote authorized presence/absence, correct surface responded, and absence was parsed and evidenced. Missing/invalid payload releases. |
| Refusal, unsupported route/model return, missing required grounding or bad schema | Release H once. Preserve result classification and private expense. Legacy refusal still commits 1. |
| Some children succeed | Run-level resolutions are independent after atomic admission. Parent reports partial and sum of committed children. Parent incurs zero additional debit. |
| Known retryable, safe to retry | Keep hold and splits. Bound retries by existing four attempts and the booked provider envelope. No additional customer charge. At exhaustion release once. |
| Permanent failure, unknown dispatch, timeout, expired lease after dispatch, evidence loss | Fail/uncertain. Reconcile stored attempt/immutable object first. If accepted proof cannot be established within the signed recovery window, fenced recovery releases once. Late evidence cannot retrocharge. |
| Duplicate delivery or finish acknowledgement lost | Read original operation, lease and settlement. If committed, return original outcome. A stale lease cannot mutate or launch a paid retry. |
| Customer cancels | Before dispatch, serialize cancellation against claim and release. After dispatch, stop further attempts; honor the already authorized in-flight outcome under its signed rule. Subscription cancellation blocks later admissions at its effective boundary. |
| Accepted settlement found erroneous | Separate approved, capped compensating movement linked to settlement. Keep original statement and gross used. |

In one transaction mark run terminal, consume/release exact hold splits, update capacity/quota bookings, append one settlement and customer statement reference, preserve failure metadata and schedule pause semantics. An expired or frozen lot receives its release into expired or restricted balance. Supplier attempts can still have positive cost on a released customer hold. [Funding rules](STAGE_7B_6A_CREDIT_LOTS_AND_GRANTS.md) · [Recovery and locks](STAGE_7B_6A_SECURITY_AND_RECOVERY.md).

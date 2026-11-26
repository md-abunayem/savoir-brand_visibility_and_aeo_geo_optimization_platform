# Stage 7B.6A prospective weighted-credit architecture review

**Review disposition.** Recommend a separate, prospective monitoring denomination with PostgreSQL selecting the contract at admission, each reservation pinning the settlement rules, and existing Stripe fulfillment issuing eligible funding. No commercial decision or cohort enrollment has owner approval. This review covers repository behavior at revision 8c4d260 plus the working-tree changes through migration 0063. Repository presence does not establish deployment state.

## Financial authority and source discrepancies

| Actual source | Consequence for design |
|---|---|
| 0007/0008, 0012, 0035–0037 and 0061 monitoring SQL | Manual and scheduled work end in a tenant wallet reservation and a run-specific lease. Accepted/refused legacy finish commits one; failed/uncertain releases one. Claim recovery, quota-stop and preflight exits also reach finish. Preserve all paths and pin disposition at admission. |
| MonitoringService, customer.ts and monitoring-dispatch.ts | Existing quote counts prompts and explicit pairs; SQL enqueue uses geo × language and one engine per call, with an existing batch fingerprint. The current preview and key alone cannot authorize a weighted multi-engine operation. |
| 0025 onboarding, 0038 runtime access, 0039 billing and 0053 operator SQL | Onboarding and legacy initialization can create entitlements outside a new paid-invoice flow. Fence these writers too. CreditLedgerService defines a separate generic monitoring deduction, with no current call site found under server/src. Invoking it after finish would double-charge. |
| 0056–0060 catalog, simulator, observations, customer projection and test ledger | Approval/visibility, a simulator margin, a returned vendor amount, an invoice import and a Stripe test match mean different things. None enrolls a tenant. Public projection filters published, visible, approved, unarchived versions. Retain this boundary. |
| 0062 and 0063 | Versioned embedding identity limits incompatible memory comparisons. Scoped checkpoints can show missing wallets and unexplained deltas. Opening balances, actual supplier invoices and cleared revenue remain unknown. Weighted statements require a new denomination-aware checkpoint projection; the existing monitoring residual counts one per run. |
| Stage 7A fixture vs commercial proposal | Fixture patches installed definitions inside a disposable DB, reuses the simulated funding balance and commits refusals. It tests arithmetic and replay. The proposed release of refusals, separate lot inventory, signed admission and production restore require new tests. The fixture's fake Standard route supplies no provider capability. |

## All 24 draft plan candidates

Quotas below are source hypotheses. A cycle is a comparison at equal engine weights; the customer authorizes units and explicit observations. Brand Free is acquisition, Brand $5 is a one-time pass, all remaining rows monthly. Free's seeded slug is brand-free; the Stage 7B.4 capacity worksheet labels the same zero-price row brand-0.

| Candidate | Cadence | Weighted units | Cycles | Equal-mix responses | Pages | Studio | Grader | Reviews | Brands | Seats |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| brand-free | free_acquisition | 72 | 2 | 8 | 10 | 0 | 0 | 0 | 1 | 1 |
| brand-5 | one_time | 288 | 8 | 32 | 10 | 0 | 0 | 0 | 1 | 1 |
| brand-9 | monthly | 936 | 26 | 104 | 25 | 0 | 0 | 0 | 1 | 1 |
| brand-19 | monthly | 2592 | 72 | 288 | 60 | 1 | 0 | 0 | 1 | 1 |
| brand-29 | monthly | 4500 | 125 | 500 | 100 | 2 | 0 | 1 | 1 | 1 |
| brand-39 | monthly | 6300 | 175 | 700 | 200 | 3 | 0 | 2 | 1 | 1 |
| brand-49 | monthly | 7020 | 195 | 780 | 300 | 5 | 1 | 3 | 1 | 1 |
| brand-69 | monthly | 10440 | 290 | 1160 | 500 | 7 | 1 | 5 | 1 | 2 |
| brand-99 | monthly | 15660 | 435 | 1740 | 800 | 10 | 2 | 8 | 2 | 3 |
| brand-149 | monthly | 23580 | 655 | 2620 | 1300 | 18 | 3 | 12 | 3 | 4 |
| brand-199 | monthly | 30240 | 840 | 3360 | 2000 | 27 | 4 | 18 | 4 | 5 |
| brand-249 | monthly | 36000 | 1000 | 4000 | 3000 | 40 | 6 | 25 | 5 | 6 |
| brand-349 | monthly | 49680 | 1380 | 5520 | 4500 | 65 | 8 | 40 | 6 | 8 |
| agency-49 | monthly | 5400 | 150 | 600 | 100 | 1 | 2 | 0 | 2 | 2 |
| agency-99 | monthly | 10800 | 300 | 1200 | 300 | 3 | 3 | 2 | 3 | 3 |
| agency-149 | monthly | 19080 | 530 | 2120 | 500 | 6 | 4 | 4 | 5 | 4 |
| agency-199 | monthly | 26640 | 740 | 2960 | 750 | 9 | 6 | 6 | 7 | 5 |
| agency-299 | monthly | 41040 | 1140 | 4560 | 1200 | 15 | 8 | 10 | 10 | 7 |
| agency-399 | monthly | 54000 | 1500 | 6000 | 1800 | 22 | 12 | 15 | 15 | 8 |
| agency-499 | monthly | 66600 | 1850 | 7400 | 2500 | 30 | 16 | 22 | 20 | 10 |
| agency-599 | monthly | 78840 | 2190 | 8760 | 3300 | 40 | 20 | 30 | 25 | 12 |
| agency-799 | monthly | 102960 | 2860 | 11440 | 5000 | 60 | 30 | 45 | 40 | 20 |
| agency-999 | monthly | 124200 | 3450 | 13800 | 7000 | 85 | 40 | 60 | 60 | 25 |
| agency-1499 | monthly | 190800 | 5300 | 21200 | 10000 | 125 | 60 | 90 | 100 | 40 |

**Capacity interpretation.** Under the prior synthetic 30-day assumption of 100 attempted requests per engine per day and 1.20 attempts per useful result, Brand $49 requires 234 attempts per engine per tenant and Agency $49 needs 180. The former includes 195 cycles for one brand and seat; the latter offers 150 pooled cycles for two brands and seats. Ten of each together require 4,140 attempts on each engine against 3,000 hypothetical slots, a deficit of 1,140. Agency $599 requires 2,628 attempts per engine for one tenant before competing workloads. Agency $799/$999/$1,499 require 3,432/4,140/6,360, exceeding that entire pool even alone. These figures are planning expectations. Admission must separately bound the actual maximum retries, tools, time windows, budgets and headroom. Keep capacity-heavy offers private until contracted supply and burst tests support the cohort.

## Entitlement enforcement inventory

Paths are relative to server/src/routes unless indicated. Handlers under project or tenant mounts inherit the route's authentication semantics. Apply the same constraint in the authoritative service/SQL command for every producer. A frontend counter is insufficient.

| Capability and entry points | Existing behavior | Prospective enforcement or exclusion |
|---|---|---|
| Monitoring units/routes/markets/samples. monitoring.routes.ts /runs, /canary, schedules and status changes. project-management.routes.ts /:id/launch; onboarding.routes.ts /activate; SQL tick and worker dispatch/claim | Legacy wallet reserve, input bounds, configured engines and provider spacing. Canary is a diagnostic. | Quote/occurrence + full-batch admission; separate capped diagnostic budget. Exclude unauthorized route, locale or tool. Schedule/resume/launch must revalidate at actual occurrence. |
| Prompts. monitoring.routes.ts create, patch, bulk, import, prompt schedule status; onboarding seeds, project launch | Existing prompt revisions, validation and request replay; plan snapshot does not enforce all active prompt counts. | Lock tenant/project quota on imports, creation and reactivation. Bind revision and reject stale quotes. Proposed active cap min(cycles,100), pilot US/en, one sample, manual only for Free/pass and at most daily otherwise. |
| Crawl and storage. technical.routes.ts audit create/schedule/update, Node technical-audit worker, Cloudflare technical-tick/job; onboarding analyze-domain, AXO scan, content inventory sync | Real crawl/scrape, bounded job options, scheduling and artifact storage. | Reserve unique accepted pages and concurrent audit at submit/tick, release failed/duplicate pages; draw from a single period page allowance. Count uploads, derivatives and retention per project with byte limits. Bound or disable other scrape entry points. |
| Grader. grader.routes.ts /submit, conversion, email and pdf reads; background grader-report | Public acquisition and cached report flow already exist. | Attribute anonymous use to an abuse-limited acquisition budget; tenant use to separately accepted scan allowance. Cache hits, conversions and report views cannot create a second scan. |
| Studio/review. studio.routes.ts /generate, /drafts, draft review/approve/schedule, media and content.routes.ts briefs. QA ingest and memory embeddings | Generation, semantic review, editing, publishing and evidence reuse exist. | One accepted document per explicit generation; internal checks have private expense only. Explicit review consumes its own quota keyed by draft revision. Exclude embedding-dependent work until encoder lifecycle and expense are approved. Gate costly retry, bulk and scheduled producers too. |
| Projects, seats and agency pooling. project-management.routes.ts create/status/launch; onboarding activation, grader conversion, membership writers, project.routes.ts and 0059 seat count | Membership/owner access and project reads exist. Counting seats does not enforce a seat maximum or per-client budget. | Atomically reserve brand/project slots on create/reactivate and active seats on new membership/invitation acceptance. No commercial seat-management path verified. Unique paying tenant pool, client-project allocations and per-project read/export scope. |
| Reports, history and exports. reporting.routes.ts generate/schedules/dashboard, content brief export, technical audit export, citation/visibility/competitor exports, action-center CSV, grader PDF, billing meter export | Reports and exports exist. Published-plan-specific counters, retention and all agency disclosure controls remain incomplete. | Charge no monitoring for reads. Separately cap generation, scheduled jobs, export scope/count/bytes and evidence history; protect financial/legal retention. Continue authorized account statements. Defer commercial bulk exports until limits and tenant filtering pass. |
| Other spend and data egress. qa.routes.ts ingest, integrations.routes.ts connections/sync/keys/webhooks; social analytics sync, public-api.routes.ts; publishing jobs and operator diagnostics | Some can start external work or expose existing data independently of monitoring. | Require their own scoped quota and verifiable resource envelope or exclude. Zero commercial API/integration/export allowance by default. Missing white-label, enterprise SLA and priority support cannot appear as active benefits. |

A proposal for a capped feature with an unavailable enforcement path must exclude the feature from the signed offer and deny the operation server-side for that cohort. A limited pilot with fewer than four approved routes must show its actual coverage and recompute its plan capacity and economics. Never sell the 36-unit example as currently available.

## Review package

### HTTP and background paths to probe

Use the mounts in server/src/app.ts and the dependency wiring in server/src/application.ts. The monitoring prefix is /v1/tenants/:tenantId/projects/:projectId/monitoring. Exercise POST /runs, /schedules, /schedules/status, /prompts, /prompts/import, /prompts/bulk, /prompts/:id/schedules/status, /runs/stop-quota-retries and /canary, together with PATCH /prompts/:id and PATCH/DELETE /schedules/:id. Lists, health, evidence and the existing quote must have zero financial effects. Apply the fence to direct SQL commands, SQL tick, both claim variants and manual/onboarding activation as well.

| Other mounted surface | Paths that can create, resume or export scoped work |
|---|---|
| /v1/project-management and /v1/onboarding | Project create, status change and /:id/launch; /analyze-domain, /generate-seeds and /activate. Grader /reports/:shareToken/convert can also initiate a project. |
| Tenant/project technical, content and AXO | POST /audits, PUT /audits/schedule, audit export; inventory sync, gap identification, brief creation and export; AXO /scan and /drafts/generate. Cover scheduled SQL claims and direct worker execution. |
| /v1/projects/:projectId/studio and /qa | /generate, /drafts, draft review, approve and schedule, /media and /media/:id/complete; /qa/ingest. Keep bundled review, explicit review and publishing/reprocessing distinct. |
| /v1/grader and tenant/project reporting | /submit, share-token email/PDF/convert; report schedule creation and /reports/generate. A public share token cannot authorize use of a paying tenant's allowance. |
| Tenant/project evidence and API surfaces | Citation /export, competitor /export, visibility /export, actions /export/csv, content /briefs/:briefId/export and technical /audits/:auditId/export. Scope integration credentials, sync and test-webhook operations; apply scoped reads to /v1/public project endpoints. |
| /v1/billing and /v1/operator | /webhook and /test-webhook use separate verified handlers; tenant checkout, portal, overview, ledger, meter and meter/export. Cover /meter/quote, operator tenant /credits and /status, plan decisions, sandbox price mappings, invoice imports and checkpoints. SQL EXECUTE privilege requires its own negative test. |

The 0056 checks currently require draft status, private visibility and a null Stripe price ID. The 0059 published projection cannot by itself make a candidate purchasable. A future separately reviewed commercial release mechanism must bind signed terms to an eligible plan without modifying historical draft evidence. The proposed disposable fixtures can use synthetic release bindings without weakening any of those checks.

## Document index

- [Policy, denominations and enrollment](STAGE_7B_6A_POLICY_AND_COHORT_FENCE.md)
- [Funding, grants and reversals](STAGE_7B_6A_CREDIT_LOTS_AND_GRANTS.md)
- [Quote, admission and settlement](STAGE_7B_6A_ADMISSION_AND_SETTLEMENT.md)
- [Database assertions and recovery](STAGE_7B_6A_SECURITY_AND_RECOVERY.md)
- [Numerical acceptance blueprint](STAGE_7B_6A_TEST_BLUEPRINT.md)
- [Decision owners and stop conditions](STAGE_7B_6A_APPROVAL_BLOCKERS.md)
- [Proposed engineering sequence and source inventory](STAGE_7B_6B_IMPLEMENTATION_PLAN.md)

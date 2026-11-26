# R1 financial evidence gaps and release gate

Prepared: **2026-11-21, Asia/Dhaka**. Decision requested: approve the bounded evidence-collection packet below, **not** pricing, charging, migrations, balance repair or deployment.

**R1 baseline financial truth is NOT SIGNABLE from the available evidence.** Current source establishes accounting mechanisms and integration contracts. It does not establish merchant eligibility, actual configured currencies/Price objects, provider invoices, current deployed model viability, reconciled legacy balances or prepaid monetary liabilities. No live accounts, SQL, payments, provider generations, subscriptions or credit records were accessed or changed for this report.

This is a narrow R1 review of [01–12 and the existing README](README.md), especially [09](09_DOCUMENTATION_VALIDATION.md), [10 A02/A05](10_METER_ARCHITECTURE_INPUTS.md#a02-current-authorities-and-reconciliation-findings), [11](11_OPEN_DECISIONS.md) and [12 R1](12_IMPLEMENTATION_ROADMAP.md). It does not repeat the operation inventory. The named **reviewed Savoir Meter Master Pricing Rules, Commercial Policies & Compliance Specification** was **not found** in local document filenames or references. Its canonical local path, version, approval record and relationship to D01–D24 are required under E00; no reviewed commercial rule is inferred or superseded here.

## 1. Evidence status and permitted scope

| Status | Meaning in this report | Current result |
| --- | --- | --- |
| CODE | Local schema, service, configuration-key definition or documentation fact; not deployed state | Available, with references below |
| MEASURED | Authorized observed execution/resource/payment quantities with provenance and reconciliation | No new measurements or complete actual feature costs established |
| PUBLIC RATE | A public tariff/lifecycle statement recorded in the existing local audit, with its original URL/date | Historical reference only; not newly browsed, an account tariff or a measured expense |
| UNKNOWN | Missing source, scope, deployed value, quantity, financial/legal fact, model access or invoice match | Remains `NULL` / `UNVERIFIED`; not zero, a free tier, consent or approval |

Only local non-secret files were inspected. Environment files, key stores, credentials, actual Stripe Price/account/customer identifiers, bank/card data and private tenant evidence were not inspected. Source declares configuration keys and public defaults; those do not disclose their deployed values. No new provider lifecycle or legal claims are independently verified in this local-only pass. The report contains no actual private account or tenant identifiers. Existing 01–12 are unchanged by this task.

## 2. Narrow source findings

### 2.1 Model/search contracts and configuration keys

Shared wiring: `server/src/config/env.ts` and `server/src/application.ts`. All entries below are **CODE**, not proof of live deployment, entitlement or cost. Key names are safe to record; values of secret keys and private identifiers must never be exported into this document.

| Route/service | Exact endpoint and source | Configuration and unresolved billing evidence |
| --- | --- | --- |
| Direct OpenAI monitoring; grader/canary through same provider | `POST https://api.openai.com/v1/responses`; `server/src/services/monitoring/openai.adapter.ts`, `multi-engine.provider.ts`, grader service | `OPENAI_API_KEY`, `OPENAI_MODEL` default `gpt-4o`, `OPENAI_MAX_OUTPUT_TOKENS`, optional `OPENAI_INPUT_USD_PER_MILLION` / `OPENAI_OUTPUT_USD_PER_MILLION`. Adapter permits a baseUrl override; application wiring must establish actual origin. Sends non-preview `web_search`; token estimate omits tools. Need returned model/tier/cache/tool/content and actual invoice |
| Gemini monitoring | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`; `server/src/services/monitoring/gemini.adapter.ts` | `GEMINI_API_KEY`, `GEMINI_MODEL` default `gemini-3.8-flash`, `GEMINI_MAX_OUTPUT_TOKENS`, `GEMINI_SEARCH_GROUNDING`, optional input/output per-million rates. `google_search` unless disabled; normalized output candidates can omit thinking; raw usage may contain more |
| Gemini Studio, semantic review, QA classification | SDK `models.generateContent`, same Developer API endpoint family; `server/src/services/content/content-studio.service.ts`, `fact-checker.service.ts`, `server/src/services/intelligence/qa-classifier.service.ts` | Wired from `GEMINI_API_KEY` / `GEMINI_MODEL`. No live search tool supplied here. Generation includes memory retrieval and initial fact check; publishing can run further reviews. SDK usage not durably captured before parsing failures |
| Memory embedding | SDK `models.embedContent`, endpoint family `POST https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent`; `server/src/services/memory/memory.service.ts` | Hardcoded model and 768 dimensions, retrieval document/query tasks; shared Gemini key, no independent embedding model setting. Explicit source-audit lifecycle blocker; no success/entitlement assumed |
| OpenRouter | `POST https://openrouter.ai/api/v1/chat/completions`; `server/src/services/monitoring/openrouter.adapter.ts` | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` default `openai/gpt-6-luna`, `OPENROUTER_MAX_OUTPUT_TOKENS`. Native web plugin/max_results5, reasoning disabled, provider fallback disabled, token price-routing constraints. `estimatedCostUsd:null`. Exact route/tool/cache/credit-purchase fees UNKNOWN; never substitute direct OpenAI prices |
| Licensed Google AI Overview through Serper | `POST https://google.serper.dev/search`, configurable base; `server/src/services/monitoring/serp.adapter.ts` | `SERP_PROVIDER_API_KEY`, `SERP_PROVIDER_BASE_URL`, `SERP_COST_PER_CALL_USD`. q/gl/hl/num10. No overview still consumes a request. Google AI Mode configuration label is not implemented by this adapter |
| Firecrawl | `POST https://api.firecrawl.dev/v1/scrape`, configurable base; `server/src/services/technical/firecrawl-crawler.ts`, `server/src/services/onboarding.service.ts` | `FIRECRAWL_API_KEY`, `FIRECRAWL_API_URL`; basic HTML/rawHTML scrape with direct HTTP fallback. Provider credits, returned documents, add-ons, failed-result treatment and pack/overage UNKNOWN |

Metadata preflight uses OpenAI model metadata, Gemini models, OpenRouter `/api/v1/key` and `/api/v1/models`; it is not evidence of inference/search entitlement or free infrastructure. Canary uses real generation and may search. Configured call limits (`MONITORING_DAILY_CALL_LIMIT`, `MONITORING_CALL_SPACING_SECONDS`) do not price requests: the durable daily counter is **per engine across tenants**, while the Node request queue additionally has global concurrency/spacing controls.

The local audit [02 lifecycle record](02_PROVIDER_PRICING.md#lifecycle-and-tariff-revalidation) records **PUBLIC RATE / lifecycle evidence from the prior review**, not new R1 measurements: text-embedding-004 shutdown 2026-01-14; Gemini2.5 Flash replacement routing 2026-12-01; Gemini3.8 tariff change 2027-01-01; cited GPT-4o snapshots retirement 2027-01-14. Actual saved requests/returned models and approved replacements must be established. Do not silently replace a monitored target or assume a proposed migration has occurred. Memory-dependent Studio remains unproven viable from source alone.

### 2.2 Financial authority and duplicate-accounting hazards

| Finding / status | Authority and source evidence | Required R1 conclusion / hazard |
| --- | --- | --- |
| F01 Monitoring balances — CODE | `monitoring_credits.available/reserved/used`; `savoir_monitoring_enqueue` in `server/drizzle/0012_multi_engine_adapters.sql`, engine extension in `0035_openrouter_engine.sql` | Enqueue locks tenant balance, reserves entire accepted fan-out, fingerprints batch and creates runs. Existing reservation is the authority; never add a second generic deduction at run completion |
| F02 Monitoring settlement — CODE | `savoir_monitoring_finish` in `server/drizzle/0037_monitoring_failure_recovery.sql`; `server/src/services/monitoring/processor.ts` | Fenced processing+lease transition; success/refusal: reserved−1, used+1; failed/uncertain: reserved−1, available+1; queued retry retains hold. At most four durable attempts. Provider expense can remain after credit release; no provider refund is implied |
| F03 Monitoring journal coverage — CODE | Finish writes `monitoring_events` with runId/creditsCommitted/creditsReleased, not consumption rows in `credit_ledger_entries` | General journal sum is not a complete monitoring balance history. Missing ledger consumption must not be replayed as a new debit. Extraction/evidence recovery must not create fresh paid samples |
| F04 Crawl persisted versus virtual — CODE | `crawl_credits` in `server/drizzle/0024_billing_and_admin.sql`; `CreditLedgerService.getBalances` in `server/src/services/billing/credit-ledger.service.ts:45` | Missing row displays available500/used0 without persisting a grant. `deductCrawlPage` and operator adjustment can initialize500 when called, while Stripe grants initialize with the actual grant. These are different provenance paths; no presumed500 cash liability |
| F05 Missing crawl charging — CODE | `server/src/services/technical/technical-audit.service.ts` audit execution/persistence; direct helper declaration `credit-ledger.service.ts:138` | No runtime caller of `deductCrawlPage` found in `server/src/`; no crawl hold mechanism shown. Pages attempted/fetched/scored/excluded differ from provider credits. Do not debit historical pages to repair an unexplained balance |
| F06 Helper authority — CODE | `deductMonitoringRun`, `deductCrawlPage`, `grantCredits` declarations; runtime read policies `server/drizzle/0038_billing_runtime_access.sql` | No production callers discovered outside declarations. Transactional helper comments do not establish effective runtime use/permissions or idempotency. Do not activate alongside existing SQL settlement |
| F07 Payment uniqueness — CODE | `savoir_apply_billing_event`, `billing_webhook_events(event_id PK)`, `billing_credit_grants(reference_id,category PK)` in `server/drizzle/0039_billing_webhook_fulfillment.sql` | Event dedupe plus financial-object/category dedupe: invoice:{object} and checkout:{object}. Same invoice under different event IDs must still grant once. Existing general ledger references lack equivalent comprehensive uniqueness; receipt existence alone is not proof of settled cash |
| F08 Allowances/late invoices — CODE | Same SQL plus `server/src/services/billing/billing-event.ts` | Subscription Checkout links; paid create/cycle invoice grants full additive monitoring/crawl allowance. Proration/update reason does not allocate full allowance; status timestamps gate updates, but grant branch needs explicit treatment for stale paid/canceled history. Pending invoice-before-link rolls back receipt for retry. No current received-pending inbox or full event payload history |
| F09 Price/currency evidence — CODE / UNKNOWN | `StripeAdapter.planForPrice/createCheckoutSession` in `server/src/services/billing/stripe.adapter.ts`; `server/src/application.ts` wiring | Config keys `STRIPE_STARTER_PRICE_ID`, `STRIPE_GROWTH_PRICE_ID`, `STRIPE_ENTERPRISE_PRICE_ID` map to private merchant Price objects; no values read. Source fallback strings are placeholders, not validated merchant products. Subscription currency is UNKNOWN. Inline top-up request is `usd`, unit_amount5000, quantity1 for1,000 monitoring credits; this establishes request intent only, not live merchant/settlement currency |
| F10 Payment evidence absent — CODE / UNKNOWN | Normalizer supported-event set and first-item/line mapping in `billing-event.ts`; `BillingService.handleWebhook` | Does not preserve complete amount/currency/payment-intent/livemode/fee/refund/dispute evidence. Unmapped price can use stored allowance. Signed normalized event is not invoice settlement/merchant eligibility evidence. Current schema cannot reconstruct the missing fields |
| F11 Operator/grants/refunds — CODE | `savoir_operator_adjust_credits` in `server/drizzle/0053_operator_boundary.sql`; operator service/routes | Separate operator capability atomically records balance+journal+audit, but no request idempotency key. Repeated accepted adjustment can apply twice. `refund` journal type is not a cash refund workflow; no Stripe refunds API/refund-dispute normalization discovered |
| F12 Default subscription / liabilities — CODE / UNKNOWN | `BillingService.getBillingOverview`; `tenant_subscriptions` and category balances | Overview may create active Starter with no Stripe IDs; it does not grant credits or prove payment. No discovered lot expiry/reset job or purchased/promotional provenance for all balances. Monetary liability cannot be derived from credit count at list/top-up price |

`credit_ledger_entries` is an application credit journal, not a demonstrated complete double-entry financial ledger. Append-only wording in comments is not an immutable database enforcement proof. Onboarding allocations, operator changes, retained run/event history and payment grants require consistent-cutoff reconciliation; a diagnostic difference is not authority to change balances.

### 2.3 Runtime, storage and logging evidence

**CODE:** Node uses `server/src/index.ts`, `server/src/services/infrastructure.service.ts`, `server/src/workers/monitoring.worker.ts` and existing BullMQ/ioredis queue paths. Configuration keys include `DATABASE_APP_URL` / `DATABASE_URL`, `DATABASE_OPERATOR_URL`, `REDIS_URL`, optional `DASHBOARD_CACHE_REDIS_URL`, `S3_ENDPOINT`, `S3_REGION`, private/public bucket settings and enable flags. No configured URL/key/bucket values were read from environment files; private deployment identifiers are omitted from this report. Node S3 clients use maxAttempts1; monitoring provider retries are separate from S3/queue delivery.

**CODE:** Cloudflare alternatives in `server/cloudflare/runtime.ts`, `worker.ts`, `jobs.ts`, `state.ts` use queue bindings, Durable Objects as security-state facade, minute cron, API pool max3, S3-compatible storage and per-invocation cleanup. The facade does not establish a deployed Redis bill. Queue consumers, cron, readiness dependency checks and logs have resource costs. Node and Worker are alternative cost/execution paths; an invoice/export must prove which deployment(s) are active before either is included.

**CODE:** `server/src/observability/trace.ts`, `postgres.ts`, `bullmq.ts`, `external-client.ts` record counts/elapsed timings/cache outcomes. They are reusable but not an invoice ledger: wall-clock waiting is not CPU-ms, query time is not billed CU-hours, and generic external-call count does not identify every billable search action. Monitoring raw response evidence is private S3 data, normalized usage incomplete, and failed/uncertain requests may lose billable details. **UNKNOWN:** deployed topology/regions/flags, log volume/retention, actual model override values, storage vendor/class and all actual resource spend.

## 3. Redacted external-evidence checklist

All rows are **UNKNOWN / NOT RECEIVED** unless explicitly marked CODE above. Owners are responsible roles, not assignments to named people. No connected account access or export was performed. Each owner must supply an attested export for an agreed environment and time window; a screenshot of a price page or a successful metadata request is insufficient.

### Common safe export contract

- Finance approves environment, UTC cutoff, tenant/account scope, purpose, authorized operator and storage location **before** extraction. Record test/live mode from actual provider records; do not infer it from `NODE_ENV`, prefixes in an undisclosed key, IDE settings or sample data.
- Use provider dashboard read-only exports or an approved existing read-only reporting process, never a generation, payment, canary, replay or secret-copy operation. Obtain tax/legal documents through the responsible owner. An auditor should not need API secret keys.
- Raw invoices/statements and canonical IDs stay in restricted Finance storage. Share a minimized manifest: evidence ID, owner, export time, source system, period, environment/mode, currency/unit, row count, artifact checksum and completeness/known omissions. Join account/project/customer/invoice/payment/run IDs with consistent keyed pseudonyms; keep mapping/key separately under owner control. Unsalted identifier hashes are not adequate pseudonymization.
- Exclude names/emails, IP/device fingerprints, addresses, tax IDs, bank/card information, secrets, auth headers, prompts, answer text, source URLs and raw webhook/provider payloads. Country/tax-treatment facts and contract terms needed for review go to the authorized Finance/Legal channel. Aggregate country and usage data; suppress small cells for broader sharing under the approved privacy policy.
- Export all relevant successes, refusals, failures, ambiguous attempts, credits/discounts/refunds and late adjustments, not just successful examples. Separate billed original currency from any converted reporting currency; Finance must approve FX source/date and precision. Mark fields missing from a vendor export as NULL, never synthesize them.

| Evidence ID / owner | System of record | Required fields | Safe export method | Required validation |
| --- | --- | --- | --- | --- |
| E00 Product owner + Legal/Finance approver | Reviewed master commercial specification and approval record | Canonical local document/version/hash, approved sections, effective date, unresolved clauses, approvers and D01–D24 mapping | Redacted approved copy or local approved path; no credentials/identifiers in report | Confirm authentic reviewed baseline and resolve contradictions with existing OPEN decisions; without it no compliance/policy conformance claim |
| E01 Product owner + Legal | Legal registration/contracting entity records and approved sales-market policy | Legal selling entity, registered/incorporated country, merchant-of-record if any, B2B/B2C intent, customer/accepted payment markets, restrictions | Legal supplies attestation/needed country facts in restricted review packet; omit private registration/tax/address data from shared report | Registered entity versus selling entity versus payment merchant match; approved markets and applicable review scope established, not inferred from timezone/domain |
| E02 Payments owner + Legal | Actual Stripe/payment gateway merchant account and eligibility/activation records | Merchant pseudonym, registered country/entity match, onboarding/live activation/capability status, allowed payment methods/countries, customer-country basis/distribution, actual test/live mode, any gateway/MoR | Read-only account settings/capability export with keys/IDs/PII removed; country distribution aggregate; private proof retained by Payments | Validate eligibility and live activation for actual selling entity/markets, customer-country definition versus card-country, mode segregation and ownership. No legal conclusion from code |
| E03 Finance + Payments | Stripe settled invoices/receipts, balance transactions/payout reports, product/Price/merchant billing configuration | Stable pseudonym joins for payment/invoice/Price/product/subscription, all invoice lines/reason/period, gross/net/fee/tax/discount, original/settlement currency, paid/settled/available/refund/dispute statuses and timestamps, `livemode`, Billing/Tax/other fee SKU, top-up quantity/unit amount | Read-only existing dashboard/reporting exports, redacted locally by Payments; retain original receipts privately, export numeric lines and consistent aliases only | Reconcile invoice→payment→balance transaction→settlement; fee SKU sums/gross−fees/refunds and currency bases; validate mapped prices, top-upUSD intent vs actual record, prorations/zero-price/discounts, pending and late events. No secret Price values printed |
| E04 Finance + AI platform owner | OpenAI account/project Responses usage and invoice/billing exports | Account/project aliases, request/response alias, UTC execution, endpoint, requested/returned model, processing tier, input/cache-write/read partitions, output/reasoning inclusion, each search/action/content unit, charged amount/currency, failures/adjustments | Existing read-only billing/usage exports plus minimized execution metadata if already retained; no new Responses calls or evidence fetches by this agent | Exact model/tier/time rate mapping; search tool version/content inclusion; failed/uncertain cost and request matching; invoice totals reconcile without adding cached/reasoning/search content twice |
| E05 Finance + Google AI owner | Gemini Developer API project billing, usage, quota/grounding entitlement and historical embedding records | Project/account aliases, exact model version/effective time, invocation alias, prompt/cache/candidate/thinking/billed output, search queries/charge basis, allowance sharing scope/reset, embedding model/dimensions/units, entitlement, currency/adjustments | Read-only existing billing/quota exports and model-entitlement attestation; metadata archive only, no new generation/embedding checks | Distinguish Developer API vs Vertex, candidate vs total output, model-routing changes and shut-down embedding. Free quota applied once at verified provider scope; actual viability requires owner evidence, not assumed model migration |
| E06 Finance + OpenRouter owner | OpenRouter account activity/generation/billing and route/provider metadata | Generation alias/time, upstream/provider route, requested/returned model, token/cache/reasoning units, native tools/search/context, final billed amount/currency, purchase surcharge/discount/refund and route effective price | Read-only activity/statement export plus existing route metadata, pseudonymized locally; no model generation or key dump | Exact aggregator billing and native-search contract; compare reported full cost to components, include fees/failed attempts. Do not substitute direct OpenAI or Exa pricing, or interpret max_price as total ceiling |
| E07 Finance + Crawl owner | Firecrawl credit purchases, consumption/job records and invoice/contract | Purchase/pack/date/expiry/currency/unused credits, per-request alias/options/returned-document/error/credit units, add-ons, credits refunded, failed-result treatment, overage | Read-only account consumption/credit invoice export and redacted contract/explanation; URLs omitted | Credit opening+purchases−consumption±adjustments=closing; sampled failures reconcile; subscription allocation vs marginal extras separate, no pack expensed twice |
| E08 Finance + Search owner | Serper purchase/pack/usage records | Pack/credit balance/purchase/expiry, request counts/time/context/surface, billed units including no-overview, original currency and rate tier | Read-only usage/credit-purchase export; query text and customer locale detail minimized | Verify actual base provider, pack expiry/unit price/usage; request counts ≠ generated answer successes; shared pack charged once |
| E09 Finance + Database owner | Neon or actual Postgres host invoices and usage | Vendor/account/project aliases, regions/plan, CU-hours/active time/storage/branch/backup/transfer, credits/commitments and period/currency | Read-only billing/resource CSV and non-secret deployment attestation, no DB URL/credentials | Confirm actual hosting vendor and runtime relationship; reconcile CU/storage/egress invoice, quantify idle/unallocated pool; query spans only allocation proxies |
| E10 Finance + Cloud/Platform owner | Cloudflare billing/request/CPU/Queues/DO/log exports, or actual Node/Redis host bills | Active deployment/version and dates, Worker CPU-ms/requests, queue chunks/reads/writes/deletes/retries/DLQ, DO/storage/log units, allowances, Node/Redis usage if active, region/period/currency | Read-only existing usage/invoice export and flags/runtime attestation without account IDs/bindings' private values | Prove active alternative(s); include cron/no-work/recovery overhead and shared account allowance once; do not sum hypothetical Node and Worker bills or treat wall time as CPU |
| E11 Finance + Storage owner | Configured S3-compatible vendor billing/object inventory/lifecycle policy | Vendor/class/region aliases, retained version/object byte-days, PUT/GET/HEAD/COPY/DELETE counts, pending/final media duplication, egress route/bytes, retention/deletion, rate/currency | Existing read-only billing and aggregate inventory exports; object paths/URLs/bucket names redacted | Reconcile byte-days/operations/egress to invoice and source owner; no default AWS/R2 rate inferred from protocol; no deletion to force reconciliation |
| E12 Finance + Messaging/Publishing owner | Brevo/email and Buffer subscription/usage/delivery reports; customer CMS contract if applicable | Actual email plan/allowance/send/delivery/retry/refund counts; Buffer paid channels/plan/API limits/usage, currencies; ownership of WordPress hosting/media expense | Read-only invoices + minimized delivery/channel statistics with aliases; no recipient/content/token data | Distinguish subscription cost vs incremental sends/API cost; pending/reminder vs confirmed publication; verify who pays third-party CMS costs |
| E13 AI platform + Ops + Finance | Existing execution metadata, private evidence ownership and deployed configuration history | Request/run/attempt aliases, UTC dispatch/return, requested/returned model IDs, provider request ID aliases, endpoint/tier/tool/prompt/policy versions, override effective times, rollout/runtime revisions | Owner extracts allowlisted existing metadata locally; do not share raw S3/provider payload or environments. Missing fields recorded explicitly | Match execution to actual account/time/rate; identify alias/reroute/migration boundaries and ambiguous/failure costs. Provider IDs required privately for reconciliation, pseudonyms in shared exports |
| E14 Finance + Authorized DB operator | Consented consistent-cutoff legacy balances/runs/events/credit journal/financial grants and accounting liabilities | Scoped aggregate counts/sums, held/used category units, initial grant provenance, purchased/promotional allocation where proven, unallocated differences, void/refund/expiry/rollover obligations, opening cutoff | Read-only query packet in section4; original tenant mapping stays with operator; separate Finance liability reconciliation with E03/E00 | Holds↔pending runs, committed runs↔events↔used, grant receipt↔journal, duplicate references/defaults/missing history. Unproven monetary liability stays NULL; credit counts are not cash valuation |

## 4. Read-only SQL packet — prepared, NOT EXECUTED

These are parameterized PostgreSQL statements for a **Finance-authorized operator**, using a **consented environment**, through an already approved read-only reporting connection. They are not instructions for this agent to connect. No connection strings, credentials or private IDs belong in the report. For Q00–Q11, the operator binds `$1` to a deduplicated UUID array of consented tenant IDs, `$2` to inclusive UTC window start and `$3` to exclusive UTC end, **only where that individual statement uses them**. Statements using only `$1` receive one parameter; unparameterized statements receive none. Q12 has its own two timestamp binds and separate environment-wide consent. A client/driver with bind support is required; bare psql cannot execute `$1` without an appropriately prepared/bound wrapper. Do not interpolate a comma-separated tenant list into SQL. Empty array means no tenants, never all tenants.

Execute the scoped SELECTs inside the following transaction envelope, then roll back. Session-only settings do not change application data. Queries contain no application-function invocation, repair, replay, grant, mutation, locking SELECT or DDL. Built-in aggregate/catalog functions are read-only. No SQL here has been database-validated or executed; static source-column and read-only structure review is the available validation. If schema, privilege, RLS coverage or output privacy differs, stop and have DBA/Finance review; do not modify production to make the query run.

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SET LOCAL TIME ZONE 'UTC';
-- Run selected Q00-Q11 statements below with the declared binds.
-- Q12 requires separate consent for environment-wide receipt metadata.
ROLLBACK;
```

RLS still applies. Existing `savoir_operator` grants are intentionally narrow and may lack columns/tables needed below; an owner runtime sees only authorized tenant rows. A zero result under filtered access is **not** proof of no platform data. Attest scope and SELECT/RLS coverage with DBA before relying on any totals. Do not use superuser/BYPASSRLS, disable row_security, execute SET ROLE, or call the existing security-definer mutation functions as an audit shortcut. No privilege changes are included. The snapshot is consistent for database records, not simultaneous with a vendor export; record cutoffs and late-arrival handling.

### Q00 — transaction, scoped visibility and schema preflight

No PII/credentials/IDs returned. First SELECT takes no binds; parameter preflight uses `$1/$2/$3`; the scope SELECT uses `$1` only. Stop if read_only is not `on`, isolation is not repeatable read, unsafe_broad_role is true, parameters_valid is not true, or any consented tenant is not visible. The operator must verify actual approved visibility separately; these counts alone cannot prove cross-tenant completeness.

```sql
SELECT current_setting('transaction_read_only') AS read_only,
       current_setting('transaction_isolation') AS isolation,
       current_setting('TimeZone') AS time_zone,
       (SELECT rolsuper OR rolbypassrls
          FROM pg_catalog.pg_roles WHERE rolname = current_user)
         AS unsafe_broad_role;

SELECT ($1::uuid[] IS NOT NULL AND cardinality($1::uuid[]) > 0
        AND array_position($1::uuid[],NULL) IS NULL
        AND $2::timestamptz IS NOT NULL AND $3::timestamptz IS NOT NULL
        AND $3::timestamptz > $2::timestamptz) AS parameters_valid;

WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id)
SELECT (SELECT count(*) FROM scope) AS requested_tenants,
       count(t.id) AS visible_consented_tenants,
       (SELECT count(*) FROM scope) - count(t.id) AS not_visible_or_missing
FROM scope s LEFT JOIN public.tenants t ON t.id = s.tenant_id;

WITH required(table_name, column_name) AS (
 VALUES
 ('monitoring_credits','tenant_id'), ('monitoring_credits','available'),
 ('monitoring_credits','reserved'), ('monitoring_credits','used'),
 ('monitoring_runs','tenant_id'), ('monitoring_runs','status'),
 ('monitoring_runs','attempts'), ('monitoring_runs','lease_id'),
 ('monitoring_runs','locked_at'), ('monitoring_runs','created_at'),
 ('monitoring_runs','completed_at'), ('monitoring_runs','request'),
 ('monitoring_runs','result'), ('monitoring_events','kind'),
 ('monitoring_events','tenant_id'), ('monitoring_events','details'),
 ('monitoring_events','created_at'), ('crawl_credits','tenant_id'),
 ('crawl_credits','available'), ('crawl_credits','used'),
 ('credit_ledger_entries','reference_id'), ('credit_ledger_entries','category'),
 ('credit_ledger_entries','entry_type'), ('credit_ledger_entries','amount'),
 ('credit_ledger_entries','balance_after'), ('credit_ledger_entries','created_at'),
 ('billing_credit_grants','reference_id'), ('billing_credit_grants','category'),
 ('billing_credit_grants','tenant_id'), ('billing_webhook_events','event_type'),
 ('billing_webhook_events','processed_at'), ('tenant_subscriptions','stripe_event_created'),
 ('technical_audits','pages_crawled'), ('technical_audits','attempted_urls'),
 ('technical_audits','pages_scored'), ('technical_audits','fetched_pages')
)
SELECT r.table_name, r.column_name,
       a.attnum IS NOT NULL AS column_present,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM required r
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid
                              AND c.relname = r.table_name
LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
       AND a.attname = r.column_name AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY r.table_name, r.column_name;
```

False/missing required columns mean STOP, not an automatic migration. Table permissions and remaining referenced columns must also be reviewed against source. Function fingerprints below compare deployed definitions privately with approved source, without executing or printing bodies. Names/signatures are static application contracts, not customer identifiers.

```sql
SELECT p.proname AS function_name,
       pg_catalog.pg_get_function_identity_arguments(p.oid) AS signature,
       p.prosecdef AS security_definer,
       md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_fingerprint
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN (
 'savoir_monitoring_enqueue','savoir_monitoring_claim_run',
 'savoir_monitoring_finish','savoir_apply_billing_event',
 'savoir_operator_adjust_credits')
ORDER BY p.proname, signature;
```

### Q01 — persisted balances, virtual defaults and strict negative-state checks

All-time snapshot of consented tenants. NULL sums mean no persisted rows, not zero credit entitlement. `missing_crawl_rows` identifies the UI virtual500 risk; do not multiply it by500 and grant or value it.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id)
SELECT count(*) AS consented_scope_rows,
       count(m.tenant_id) AS persisted_monitoring_rows,
       count(*) FILTER (WHERE m.tenant_id IS NULL) AS missing_monitoring_rows,
       sum(m.available::numeric) AS monitoring_available_units,
       sum(m.reserved::numeric) AS monitoring_reserved_units,
       sum(m.used::numeric) AS monitoring_used_units,
       count(*) FILTER (WHERE m.available < 0 OR m.reserved < 0 OR m.used < 0)
         AS negative_monitoring_rows,
       count(c.tenant_id) AS persisted_crawl_rows,
       count(*) FILTER (WHERE c.tenant_id IS NULL) AS missing_crawl_rows,
       sum(c.available::numeric) AS persisted_crawl_available_units,
       sum(c.used::numeric) AS persisted_crawl_used_units,
       count(*) FILTER (WHERE c.available < 0 OR c.used < 0) AS negative_crawl_rows
FROM scope s
LEFT JOIN public.monitoring_credits m ON m.tenant_id = s.tenant_id
LEFT JOIN public.crawl_credits c ON c.tenant_id = s.tenant_id;
```

### Q02 — holds versus retained pending runs and committed history

All-time retained history, not just period-window runs, because balances are cumulative. Each queued/processing run should retain one credit under current semantics. A held-versus-pending mismatch needs source/version/visibility investigation. `used` versus retained committed-run difference is diagnostic, not proof of corruption or a debit instruction.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id),
r AS (
 SELECT x.tenant_id,
        count(*) FILTER (WHERE status IN ('queued','processing')) AS pending,
        count(*) FILTER (WHERE status IN ('succeeded','refused')) AS committed,
        count(*) FILTER (WHERE status = 'uncertain') AS uncertain,
        count(*) FILTER (WHERE status = 'processing'
                          AND (lease_id IS NULL OR locked_at IS NULL)) AS lease_missing
 FROM public.monitoring_runs x JOIN scope s ON s.tenant_id = x.tenant_id
 GROUP BY x.tenant_id
)
SELECT count(m.tenant_id) AS balance_rows,
       sum(m.reserved::numeric) AS held_units,
       sum(coalesce(r.pending,0)::numeric) AS retained_pending_runs,
       count(*) FILTER (WHERE m.reserved <> coalesce(r.pending,0)) AS hold_mismatch_rows,
       sum(m.used::numeric - coalesce(r.committed,0)::numeric)
         AS used_minus_retained_committed_runs,
       sum(coalesce(r.uncertain,0)::numeric) AS retained_uncertain_runs,
       sum(coalesce(r.lease_missing,0)::numeric) AS processing_missing_lease_fields,
       count(*) FILTER (WHERE m.tenant_id IS NULL AND coalesce(r.pending,0) > 0)
         AS pending_without_balance_row
FROM scope s
LEFT JOIN public.monitoring_credits m ON m.tenant_id = s.tenant_id
LEFT JOIN r ON r.tenant_id = s.tenant_id;
```

COALESCE of missing **count aggregates** here means zero retained rows under attested visibility, not zero provider expense or zero missing historical liability.

### Q03 — terminal run settlement events, duplicate markers and missing evidence

Window is `completed_at` in `[$2,$3)`. Safe integer conversion accepts only bounded digit strings; missing/malformed values stay NULL. Older event formats without credit fields are flagged as missing current-format evidence, not automatically double charging. Raw run/event/customer IDs are used only in joins and never emitted.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id),
r AS (
 SELECT x.id, x.tenant_id, x.status
 FROM public.monitoring_runs x JOIN scope s ON s.tenant_id = x.tenant_id
 WHERE x.status IN ('succeeded','refused','failed','uncertain')
   AND x.completed_at >= $2::timestamptz AND x.completed_at < $3::timestamptz
), e AS (
 SELECT x.tenant_id, x.details->>'runId' AS run_key, count(*) AS markers,
        sum(CASE WHEN x.details->>'creditsCommitted' ~ '^[0-9]{1,9}$'
                 THEN (x.details->>'creditsCommitted')::numeric END) AS committed,
        sum(CASE WHEN x.details->>'creditsReleased' ~ '^[0-9]{1,9}$'
                 THEN (x.details->>'creditsReleased')::numeric END) AS released,
        count(*) FILTER (WHERE
          (x.details->>'creditsCommitted' ~ '^[0-9]{1,9}$') IS NOT TRUE
          OR (x.details->>'creditsReleased' ~ '^[0-9]{1,9}$') IS NOT TRUE)
          AS malformed_markers
 FROM public.monitoring_events x JOIN scope s ON s.tenant_id = x.tenant_id
 WHERE x.kind IN ('run.completed','run.failed')
   AND (x.details ? 'creditsCommitted' OR x.details ? 'creditsReleased')
 GROUP BY x.tenant_id, x.details->>'runId'
)
SELECT count(*) AS terminal_runs,
       count(*) FILTER (WHERE e.markers IS NULL) AS missing_current_format_markers,
       count(*) FILTER (WHERE e.markers > 1) AS repeated_current_format_markers,
       count(*) FILTER (WHERE e.malformed_markers > 0) AS malformed_amounts,
       count(*) FILTER (WHERE e.committed IS NOT NULL AND e.released IS NOT NULL
         AND (e.committed <> CASE WHEN r.status IN ('succeeded','refused') THEN 1 ELSE 0 END
           OR e.released <> CASE WHEN r.status IN ('failed','uncertain') THEN 1 ELSE 0 END))
         AS settlement_marker_mismatches
FROM r LEFT JOIN e ON e.tenant_id = r.tenant_id AND e.run_key = r.id::text;
```

### Q04 — general journal composition and repeated consumption references

Period summary uses creation window; categories/types outside known source values are grouped as `other`, never printed verbatim. Counts and signed category-credit sums are not cash revenue or provider costs. A zero monitoring_run count is consistent with current unwired consumption journal; it does not mean no monitored usage.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id)
SELECT CASE WHEN l.category IN ('monitoring','crawl') THEN l.category ELSE 'other' END AS category,
       CASE WHEN l.entry_type IN ('plan_allocation','credit_topup','monitoring_run',
                   'crawl_page','operator_adjustment','refund')
            THEN l.entry_type ELSE 'other' END AS entry_type,
       count(*) AS entries, sum(l.amount::numeric) AS signed_credit_units,
       count(*) FILTER (WHERE l.reference_id IS NULL) AS missing_reference,
       count(*) FILTER (WHERE l.balance_after < 0) AS negative_recorded_balance
FROM public.credit_ledger_entries l JOIN scope s ON s.tenant_id = l.tenant_id
WHERE l.created_at >= $2::timestamptz AND l.created_at < $3::timestamptz
GROUP BY 1,2 ORDER BY 1,2;

WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), d AS (
 SELECT l.tenant_id,l.category,l.entry_type,l.reference_id,count(*) AS n
 FROM public.credit_ledger_entries l JOIN scope s ON s.tenant_id = l.tenant_id
 WHERE l.reference_id IS NOT NULL
   AND l.entry_type IN ('monitoring_run','crawl_page','plan_allocation','credit_topup')
 GROUP BY l.tenant_id,l.category,l.entry_type,l.reference_id HAVING count(*) > 1
)
SELECT count(*) FILTER (WHERE entry_type = 'monitoring_run') AS repeated_run_references,
       count(*) FILTER (WHERE entry_type IN ('plan_allocation','credit_topup')) AS repeated_grant_references,
       count(*) FILTER (WHERE entry_type = 'crawl_page') AS repeated_audit_references,
       sum(n - 1) FILTER (WHERE entry_type IN ('monitoring_run','plan_allocation','credit_topup'))
         AS extra_rows_requiring_review
FROM d;
```

Second statement is all-time. Several crawl_page rows can legitimately share one audit reference (one per page); this query cannot prove duplicate page charges without privately reviewed normalized page identities. Operator/refund commands lack reliable source keys, so duplicate command counts remain UNKNOWN rather than inferred from repeated amounts/descriptions.

### Q05 — audit pages versus actual linked crawl journal activity

Audit cohort is created in `[$2,$3)`; linked ledger activity is all-time to catch late postings. Aggregate each audit before totals to avoid page/journal join multiplication. Attempted/fetched/scored and charged units are different quantities; no expected debit is invented.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), a AS (
 SELECT x.id,x.tenant_id,x.pages_crawled,x.attempted_urls,x.fetched_pages,x.pages_scored
 FROM public.technical_audits x JOIN scope s ON s.tenant_id = x.tenant_id
 WHERE x.created_at >= $2::timestamptz AND x.created_at < $3::timestamptz
), j AS (
 SELECT l.tenant_id,l.reference_id,count(*) AS debit_rows,
        sum(-l.amount::numeric) FILTER (WHERE l.amount < 0) AS debit_units
 FROM public.credit_ledger_entries l JOIN scope s ON s.tenant_id = l.tenant_id
 WHERE l.category = 'crawl' AND l.entry_type = 'crawl_page'
 GROUP BY l.tenant_id,l.reference_id
)
SELECT count(*) AS audits, sum(a.attempted_urls::numeric) AS attempted_urls,
       sum(a.fetched_pages::numeric) AS fetched_pages,
       sum(a.pages_scored::numeric) AS scored_pages,
       count(*) FILTER (WHERE a.pages_crawled > 0 AND j.debit_rows IS NULL)
         AS crawled_audits_without_linked_debit,
       sum(j.debit_rows) AS linked_debit_rows,
       sum(j.debit_units) AS linked_debit_units,
       count(*) FILTER (WHERE a.attempted_urls IS NULL OR a.fetched_pages IS NULL
                          OR a.pages_scored IS NULL) AS incomplete_crawl_counts
FROM a LEFT JOIN j ON j.tenant_id = a.tenant_id AND j.reference_id = a.id::text;
```

Missing linked debit remains missing evidence, not permission to retroactively bill; provider credits require E07 independently.

### Q06 — grant receipts versus journal rows and unsupported reference namespaces

All-time scoped integrity: the financial grant key has a namespace, while journal reference is the raw object key. Match privately in SQL and emit only aggregate outcomes. A missing match can include historical/manual paths or the SQL's existing-journal check; investigate rather than re-grant.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), g AS (
 SELECT x.tenant_id,x.category,x.reference_id,
        CASE WHEN x.reference_id LIKE 'invoice:%' THEN 'plan_allocation'
             WHEN x.reference_id LIKE 'checkout:%' THEN 'credit_topup' END AS expected_type,
        substring(x.reference_id FROM position(':' IN x.reference_id) + 1) AS object_key
 FROM public.billing_credit_grants x JOIN scope s ON s.tenant_id = x.tenant_id
), matches AS (
 SELECT g.tenant_id,g.category,g.reference_id,g.expected_type,count(l.id) AS journal_rows,
        sum(l.amount::numeric) AS credited_units
 FROM g LEFT JOIN public.credit_ledger_entries l
   ON l.tenant_id = g.tenant_id AND l.category = g.category
  AND l.entry_type = g.expected_type AND l.reference_id = g.object_key
 GROUP BY g.tenant_id,g.category,g.reference_id,g.expected_type
)
SELECT count(*) AS financial_object_category_grants,
       count(*) FILTER (WHERE expected_type IS NULL) AS unknown_namespace,
       count(*) FILTER (WHERE expected_type IS NOT NULL AND journal_rows = 0) AS missing_journal_match,
       count(*) FILTER (WHERE journal_rows > 1) AS repeated_journal_match,
       count(*) FILTER (WHERE credited_units <= 0) AS nonpositive_matched_grant,
       count(*) FILTER (WHERE expected_type = 'credit_topup' AND category <> 'monitoring')
         AS unexpected_topup_category,
       count(*) FILTER (WHERE expected_type = 'credit_topup'
                          AND category = 'monitoring' AND credited_units <> 1000)
         AS topup_units_differ_from_current_pack
FROM matches;
```

### Q07 — journal grants without financial-object receipt

All-time scoped check. Not every historical/manual allocation is a Stripe event; unmatched rows need provenance and cannot be assumed fraudulent or automatically refundable.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), j AS (
 SELECT l.tenant_id,l.category,l.reference_id,l.entry_type
 FROM public.credit_ledger_entries l JOIN scope s ON s.tenant_id = l.tenant_id
 WHERE l.entry_type IN ('plan_allocation','credit_topup')
)
SELECT count(*) AS allocation_or_topup_entries,
       count(*) FILTER (WHERE j.reference_id IS NULL) AS missing_object_reference,
       count(*) FILTER (WHERE j.reference_id IS NOT NULL AND g.reference_id IS NULL)
         AS unlinked_financial_object_rows
FROM j LEFT JOIN public.billing_credit_grants g ON g.tenant_id = j.tenant_id
 AND g.category = j.category AND g.reference_id =
     CASE WHEN j.entry_type = 'plan_allocation' THEN 'invoice:' ELSE 'checkout:' END
     || j.reference_id;
```

### Q08 — subscription defaults, linkage duplication and late-source limitations

All-time consented scope. Do not print actual customer/subscription IDs, Price IDs, plan names from unexpected values or entity names. Nonpositive period is diagnostic; canceled status with credits is not automatically an error.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id)
SELECT count(*) AS subscription_rows,
       count(*) FILTER (WHERE x.stripe_customer_id IS NULL AND x.stripe_subscription_id IS NULL)
         AS no_stripe_link_rows,
       count(*) FILTER (WHERE x.status = 'active' AND x.stripe_subscription_id IS NULL)
         AS active_without_payment_subscription_proof,
       count(*) FILTER (WHERE x.stripe_subscription_id IS NOT NULL AND x.stripe_event_created = 0)
         AS linked_without_source_event_time,
       count(*) FILTER (WHERE x.current_period_end <= x.current_period_start)
         AS nonpositive_periods,
       count(*) FILTER (WHERE x.plan_tier NOT IN ('starter','growth','enterprise'))
         AS unrecognized_plan_rows,
       NULL::numeric AS verified_payment_or_settlement_usd
FROM public.tenant_subscriptions x JOIN scope s ON s.tenant_id = x.tenant_id;

WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), duplicates AS (
 SELECT x.stripe_subscription_id,count(*) AS n
 FROM public.tenant_subscriptions x JOIN scope s ON s.tenant_id = x.tenant_id
 WHERE x.stripe_subscription_id IS NOT NULL
 GROUP BY x.stripe_subscription_id HAVING count(*) > 1
)
SELECT count(*) AS repeated_subscription_link_groups, sum(n) AS linked_rows_in_groups
FROM duplicates;
```

Duplicate links outside consent/RLS visibility cannot be detected. Latest `stripe_event_created` does not retain per-event source creation times, payload/object identity, `livemode` or fee currency. SQL cannot calculate accurate webhook lateness, invoice-before-link backlog or ignored-refund counts from these tables; require E03/E13 source exports. Missing external events are not zero events.

### Q09 — monitoring usage completeness, requested/returned drift and late completions

Cohort created in `[$2,$3)` and retained through snapshot; no model names, response text, URLs or raw evidence keys returned. Engine allowlist prevents accidental output of unexpected customer-controlled strings. Usage-presence counts do not certify valid token values, complete billed output or complete expense.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), r AS (
 SELECT x.request,x.result,x.status,x.attempts,x.completed_at
 FROM public.monitoring_runs x JOIN scope s ON s.tenant_id = x.tenant_id
 WHERE x.created_at >= $2::timestamptz AND x.created_at < $3::timestamptz
)
SELECT CASE WHEN request->>'engine' IN ('openai','gemini','openrouter',
                       'google_ai_overviews','google_ai_mode')
            THEN request->>'engine' ELSE 'other' END AS engine,
       count(*) AS cohort_runs,
       count(*) FILTER (WHERE status IN ('succeeded','refused')) AS legacy_committed_samples,
       count(*) FILTER (WHERE status IN ('failed','uncertain')) AS failed_or_uncertain,
       sum(greatest(attempts - 1,0)::numeric) AS retained_retry_attempts,
       count(*) FILTER (WHERE result->'usage'->>'inputTokens' IS NULL) AS missing_input_usage,
       count(*) FILTER (WHERE result->'usage'->>'outputTokens' IS NULL) AS missing_output_usage,
       count(*) FILTER (WHERE result->>'modelVersion' IS NULL) AS missing_returned_model,
       count(*) FILTER (WHERE result->>'modelVersion' IS NOT NULL
                         AND request->>'model' IS DISTINCT FROM result->>'modelVersion')
         AS requested_returned_model_differences,
       count(*) FILTER (WHERE status IN ('succeeded','refused')
                         AND (result->>'evidenceKey' IS NULL OR result->>'evidenceHash' IS NULL))
         AS committed_without_evidence_markers,
       count(*) FILTER (WHERE completed_at >= $3::timestamptz) AS completed_after_cohort_window,
       NULL::numeric AS complete_provider_cost_usd
FROM r GROUP BY 1 ORDER BY 1;
```

Late completion is not webhook lateness or erroneous charging. One normalized result per run is not a durable per-attempt usage journal; even non-null token counts do not price earlier failures/tools. Serper tokens are legitimately not applicable, so missing token fields there are not an inference-meter defect. Alias/snapshot differences require exact returned-model/rate matching, not automatic failure labeling.

### Q10 — held/available liabilities in units, deliberately unvalued in money

All-time persisted balances only; separate categories, no currency conversion or virtual defaults. Used units are historical use, not spendable liability. The monetary liability requires purchased/promotional provenance, approved redemption/refund/expiry rules, actual settled consideration and Finance's accounting basis; list price is not a conversion rate.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id)
SELECT 'monitoring'::text AS category,count(*) AS persisted_wallet_rows,
       sum(x.available::numeric) AS available_units,
       sum(x.reserved::numeric) AS held_units,
       sum(x.available::numeric + x.reserved::numeric) AS unspent_claim_units,
       NULL::numeric AS recognized_prepaid_liability_usd,
       'UNVERIFIED'::text AS liability_valuation_status
FROM public.monitoring_credits x JOIN scope s ON s.tenant_id = x.tenant_id
UNION ALL
SELECT 'crawl',count(*),sum(x.available::numeric),NULL::numeric,
       sum(x.available::numeric),NULL::numeric,'UNVERIFIED'
FROM public.crawl_credits x JOIN scope s ON s.tenant_id = x.tenant_id;
```

Crawl held_units is NULL because a reservation mechanism/column is absent, not because an existing hold balance was measured as zero. Preserve unallocated liabilities/differences as separate Finance exceptions; no expiry, reset, cash redemption or negative-balance repair is authorized.

### Q11 — diagnostics of unproven opening entitlement provenance

All-time source grants/adjustments versus the cumulative available+reserved+used projection. Exclude consumption entries from the grant-side sum because used already captures gross consumption. This is **not a balanced-ledger proof**: history may be missing, used may have legacy semantics, refunds may vary, and initial allocations can be unjournaled. NULL journal sum is kept as NULL. No inferred difference is minted or written back.

```sql
WITH scope AS (SELECT DISTINCT unnest($1::uuid[]) AS tenant_id), j AS (
 SELECT l.tenant_id,l.category,
        sum(l.amount::numeric) FILTER (WHERE l.entry_type IN
           ('plan_allocation','credit_topup','operator_adjustment','refund')) AS recorded_grant_adjustment_units,
        count(*) FILTER (WHERE l.entry_type NOT IN
           ('plan_allocation','credit_topup','operator_adjustment','refund','monitoring_run','crawl_page'))
          AS unknown_entry_types
 FROM public.credit_ledger_entries l JOIN scope s ON s.tenant_id = l.tenant_id
 GROUP BY l.tenant_id,l.category
)
SELECT count(*) AS persisted_monitoring_wallets,
       count(*) FILTER (WHERE j.recorded_grant_adjustment_units IS NULL)
         AS missing_grant_adjustment_history,
       count(*) FILTER (WHERE j.recorded_grant_adjustment_units IS NOT NULL
         AND (m.available::numeric + m.reserved::numeric + m.used::numeric)
               <> j.recorded_grant_adjustment_units) AS unreconciled_projection_rows,
       sum((m.available::numeric + m.reserved::numeric + m.used::numeric)
               - j.recorded_grant_adjustment_units) AS unexplained_units_where_history_present,
       sum(j.unknown_entry_types) AS unknown_entry_types,
       NULL::numeric AS unexplained_monetary_liability_usd
FROM public.monitoring_credits m JOIN scope s ON s.tenant_id = m.tenant_id
LEFT JOIN j ON j.tenant_id = m.tenant_id AND j.category = 'monitoring';
```

### Q12 — receipt timing coverage, only with environment-wide metadata consent

**Optional and NOT tenant-scoped:** `billing_webhook_events` has no tenant/object linkage, so do not run under tenant-only consent. Requires Finance approval for this entire environment's receipt metadata. For this statement only bind `$1` to inclusive UTC processing-window start and `$2` to exclusive end; no tenant array is bound. No receipt/event/account ID returned. Processed receipts cannot expose pre-link retries whose transaction rolled back or unsupported events not stored. True provider-created-to-received lateness remains NULL.

```sql
SELECT CASE WHEN event_type IN ('checkout.session.completed',
            'checkout.session.async_payment_succeeded','invoice.paid',
            'invoice.payment_failed','customer.subscription.updated',
            'customer.subscription.deleted') THEN event_type ELSE 'other' END AS event_type,
       count(*) AS stored_receipts,
       min(processed_at) AS first_processed_at,max(processed_at) AS last_processed_at,
       NULL::interval AS provider_creation_to_receipt_lag,
       NULL::bigint AS ignored_refund_or_dispute_events
FROM public.billing_webhook_events
WHERE processed_at >= $1::timestamptz AND processed_at < $2::timestamptz
GROUP BY 1 ORDER BY 1;
```

The primary keys prevent duplicate stored receipt/grant keys by definition; SELECT counts cannot prove every external event arrived or that the live schema matches migrations. Use Q00 definitions plus E03 evidence. Do not replay or pre-insert a receipt: current apply logic would treat an existing event ID as already handled.

## 5. Price reconciliation by existing cost-bearing operation

This is an evidence map, not another inventory or selling-price plan. All complete request/feature costs below are **NULL / UNVERIFIED** until exact-rate usage and attribution are reconciled. Local code prices or legacy credit debits are not actual expense. Refer to OP IDs in01 and M01–M18 in09 for implementation seams.

For one actual request, price disjoint ordinary/cache-read/cache-write token partitions and billed output once, plus actual tool/search/grounding/retrieval/request fees, applicable account adjustments and original currency. Search-content cost is additional only when not already included. Use the actual aggregator contract for OpenRouter. A failed/ambiguous request without usage retains unknown expense; HTTP failure or refunded customer credit does not prove provider zero charge.

Root expense = unique attributable attempt/resource expenses, including failed retries and included children. Cost per accepted customer unit = **all cohort attempt/resource expense / approved accepted units** under one policy/period; denominator must not exclude failed expense, and zero accepted units makes the ratio undefined. If any material component is unknown, publish known subtotal separately and total/ratio NULL. Exact acceptance and commercial weights must come from E00/approved decisions, not this report.

| Existing boundary / OP coverage | Complete-request evidence | Accepted-unit reconciliation requirement / explicit gap |
| --- | --- | --- |
| Monitoring sample OP04; launch/activation children OP01 | E04/E05/E06/E08 + E13 for every actual attempt, including refusal/no-overview, plus evidence/storage/parser resources | Match unique run/attempt to legacy terminal settlement and parent launch; success/refusal is current credit behavior, not newly approved quality acceptance. No charge again for parsing, dashboard reuse or internal retries. Total=NULL |
| Grader OP17; canary OP22 | Same direct provider evidence tagged purpose, plus crawl/site checks/platform overhead | Grader report cache hit versus fresh scan; partial pipeline/failure expenses retained, synthetic .045/.01 defaults rejected as measurements. Canary is platform/connection cost, not an automatically billable sample. Total=NULL |
| Studio/explicit review/publishing recheck OP11/12/25 | E05/E13 for gen/review, E05 embedding for retrieval, approved fact/revision/prompt versions; E12/E11 for send/media | One document root includes initial embedding+review; later explicit action/target rechecks attributed once. Shut-down embedding must be resolved separately; failed schema/late fact-check cost retained. Acceptance/price unresolved; total=NULL |
| Question ingestion/classification OP13 | Gemini batch request metadata/usage for every ≤25-input batch, dedup/import/source hashes privately | Attribute all batches even when later batch fails/no import. Accepted unique source-question vs batch unit is policy decision; don't bill both. Total=NULL |
| Memory save/query OP14 | Exact embedding model/units/entitlement/time and approved migration record, vector-resource costs | Save/query failure can precede useful result. Legacy model viability and tariff UNKNOWN; no invented public endpoint or successful embedding cost. Total=NULL |
| Onboarding/crawl OP02/03; content reuses OP09 | E07 purchased/consumed credits/add-ons/failed-result treatment, direct fallback bytes/hops, exclusive CPU/DB/page evidence | Unique attempted/fetched/scored/excluded pages differ. Imported crawl content doesn't create a second provider page. No legacy debit caller doesn't mean cost-free pages. Acceptance/grant provenance unresolved; total=NULL |
| Direct comparisons/AXO/action checks OP10/15/16; setup/security/webhooks/sync OP01/20/21/24 | E09–E12 resource/HTTP/email evidence plus third-party quota/contract facts; Google OAuth/GSC/GA4 request pages/refreshes where invoked | Local templates/scoring aren't model calls; use actual HTTP/resource quantities, not fake token fees. No-LLM≠zero service cost. Acceptance/pricing unresolved; total=NULL |
| Stored analytics/content/briefs/dashboards/parse/history OP05–09/28 | E09–E11 compute/DB/cache/log/retention invoices and exclusive spans/cache hit/stale/coalesced status | Included child or bundled read per approved policy; no fresh monitoring sample on miss/recompute. Full usage-based resource allocation absent; total=NULL |
| Reports/alerts/email OP18/19/24 | E12 email plan/delivery attempts, E09–E11 SQL/HTML/export resources, recipient counts without PII | Stored download ≠ fresh generation; HTML format label ≠ server PDF renderer; no automatic report execution assumed without actual dispatcher evidence. Delivery retries/uncertainty included. Total=NULL |
| Publishing/social metrics OP25/27 | E12 Buffer/CMS cost ownership, channels/requests/status, delivery/analytics IDs, per-target review attempts; E11 media | Confirmed remote publication versus reminder/pending; polling/ingest/read distinguished; no content-generation double charge. Total=NULL |
| Evidence/public media/storage OP26 | E11 operations/version/byte-days/transfer, pending/final copy retention and actual tariff | Presigning isn't upload bytes; cap/object ≠ lifetime cap. Attribute bytes until deletion/version removal is proven; source IDs private. Total=NULL |
| Billing/top-ups/operator OP23 | E03 all payment/Billing/Tax fee lines/refund/FX, source grants and command audit; E09/E10 supporting resources | Payment, credit grant, settlement, credit consumption and vendor expense kept separate. Fixed fee once/payment; no list-price-to-liability inference; total=NULL |
| Scheduler/health/website/platform OP29/30 and shared overhead | E09–E12 actual runtime/cron/queue/DO/Redis/CPU/log/storage usage and invoices | Include idle/no-work/retries/platform acquisition costs; shared allowance applied once at verified entitlement scope, not independently per tenant. Idle/unallocated remains visible. Total=NULL |

At close, sum attributed tenant expense + shared allocation + platform/unallocated + fixed/idle expense must reconcile to actual vendor expense, without adding the full invoice again on top of derived request allocations. Prepaid vendor purchases/cash movement and consumed-unit expense are different views. Preserve fee/FX/tax adjustments in original currency; no mixed-currency sum without approved valuation basis. Sampling can establish gaps but cannot prove every missing request cost.

## 6. Product-owner factual questionnaire

Answer privately in the approved review packet; no credentials, private account IDs or individual customer PII are requested here. These are business facts/intentions, **not final laws, promises or commercial policies**.

1. What legal entity sells Savoir, where is it registered, and is another entity a merchant of record? Supply the reviewed specification's canonical local path/version and approval record separately under E00.
2. Is initial selling B2B, B2C or both? Which customer/sales/payment countries are intended initially, and which must be excluded?
3. Which actual payment merchant(s), gateways or merchant-of-record services will be used? Which presentment and settlement currencies are intended, and is the relevant account approved for live payments? Payments owner provides private proof under E02/E03.
4. Are credits solely nontransferable service units, or is stored cash value, cash redemption or transfers between users intended? Do not infer the answer from the word wallet.
5. What are the intended refund, expiration and rollover behaviors for plan credits versus purchased credits, including cancellations/partial use? Record intentions and undecided cases, not assumed legal enforceability.
6. Will subscriptions autorenew; how should cancellation, paid plan upgrade/downgrade and unused allowance work? What initial top-up packs/recharge behavior are intended? Existing $50/1,000 source constants are not approval of a new commercial promise.

Legal/Finance then identify required review and evidence for the actual entity/markets/payment/value model. This report provides no jurisdiction-specific legal conclusion, merchant-eligibility conclusion or tax calculation.

## 7. R1 approval gates and unresolved blockers

| Gate / accountable reviewer | Evidence needed to sign | Current status |
| --- | --- | --- |
| G00 Reviewed policy baseline / Product + Finance + Legal | E00 approved master specification with version/hash and resolved authority versus OPEN decisions | **BLOCKED: source not located** |
| G01 Legal merchant/markets/value model / Legal + Product + Payments | E01/E02 and questionnaire facts; eligible actual merchant and permitted intended markets/value model; documented review scope | **BLOCKED: UNKNOWN**; no country/eligibility inferred |
| G02 Payment truth / Finance + Payments | E03 settled consideration/fee/refund/dispute/SKU/currency/mode reconciliation; source mapping confirmed | **BLOCKED: NOT RECEIVED** |
| G03 Legacy balances/obligations / Finance + DBA | E14 scope/cutoff/schema attestations, read-only query results, opening provenance and explained/unallocated exceptions; no repair/replay | **BLOCKED: QUERIES NOT RUN; no balance snapshots** |
| G04 Provider route/lifecycle evidence / AI owner + Finance | E04–E08/E13 exact effective route/usage/tariffs, ambiguity and model transitions; viable embedding/replacement evidence | **BLOCKED: NOT RECEIVED; source lifecycle exposure unresolved** |
| G05 Runtime/resource expense / Platform + Finance | E09–E12 deployment proof/invoices/quantities and consistent allocation, no double stack/allowance | **BLOCKED: NOT RECEIVED** |
| G06 Finance close of R1 / Finance lead | Signed evidence manifest, coverage/omissions, deterministic joins, reconciled units and monetary basis, approved explicit exception treatment and source/version trace | **NOT APPROVABLE from this packet alone**; no invented tolerance or assumed write-off |

R1 evidence collection can be approved as a bounded **future read-only activity** without approving customer charging. R1 signoff records who authorized the scope, findings and unresolved exceptions; it cannot stand in for later instrumentation/quality/commercial/security/cutover gates in12. A partial evidence set or silent zero-cost assumption cannot satisfy a complete-COGS/customer-charge claim. Any exception must remain explicit; this report does not approve one.

## 8. Next narrow instrumentation tasks, after separate implementation authorization

These are small observation-first proposals, not implementation performed here. Reuse the existing schema/queues/logging/credit authorities; do not create another balance or fulfillment writer.

| Task / source seam | Narrow deliverable | Validation / limit |
| --- | --- | --- |
| I01 Monitoring adapter response/error boundary and `processor.ts` | Immutable attempt identity; safe provider request ID, requested/returned model, full usage/tool/tier/time and uncertainty record before business parsing/evidence failure can discard it | Mock paid-success+schema/evidence/DB failure, late lease and duplicate delivery; zero new balance changes, no ambiguous paid replay |
| I02 SDK call boundaries in Studio/review/QA/memory | Same allowlisted observation before JSON/schema parsing; parent/root/revision/batch and purpose | Mock later-batch failure, embedding unavailability and gen+review nesting; no replacement model or paid pilot implied |
| I03 Firecrawl/SERP/media resource boundaries | Credit/request/result counts, failed-result/copy/version/byte/time metadata and ownership | Fake transports and resource fixtures; no private URL/payload capture in shared logs, no retroactive crawl debit |
| I04 Verified Stripe normalization / financial receipt evidence | Design additional mode/amount/currency/Price/item/payment/reason/time evidence with stable pseudonym joins and ignored-event visibility | Fixture current supported/unsupported events and invoice-before-link; do not pre-insert current dedupe receipt or change grant/refund policy while observing |
| I05 Financial journal/legacy checkpoint design | Map existing monitoring event/hold/used transitions and grants/operator changes to a signed noncharging checkpoint/reconciliation view | Mock duplicate/stale event/virtual default paths; no ledger replay, balance reset, operator adjustment or new debit |
| I06 Runtime/trace attribution | Exclusive resource counters with trusted tenant/root or platform purpose; actual deployed runtime and exported units | Node/Cloudflare mock parity; wall time never relabeled CPU, shared free allowance never replicated per tenant |

Sequence: obtain E00–E03 and consented E14 baseline → collect existing E04–E13 records → document missing fields/amounts → approve the smallest I01–I06 observation changes if needed → reconcile an agreed period → request R1 signoff with explicit exceptions. Model migration, paid experiments, monetary policy, SQL execution and production changes require their own authorization; none occurs here.

## 9. Verification record and stop condition

Local source references, schema-column assumptions, query scope/aggregate output, bound parameters, mutation-free SQL structure, nested-cost accounting and evidence-status labeling are reviewed offline. SQL is **prepared only**, not executed or certified against a deployed database. The report intentionally exposes unanswerable late-event, fee, mode, eligibility and liability fields as NULL/UNKNOWN. No production check, external price refresh, legal eligibility review or empirical loss calculation is claimed.

Offline checks passed: **29 repository path references, 6 local links/anchors, 15 evidence checklist rows and 13 query sections**. A lexical screen of **15 SQL blocks / 24 statements** found only SELECT/CTE statements and the declared read-only transaction/session envelope; no data mutation, application-function call or locking SELECT was present, and bound parameter slots were contiguous. This is not a PostgreSQL parser or database execution test. **302 protected existing source/configuration/document files remained hash-identical.** One broad deployment-manifest read exposed an account identifier in tool output; it is excluded from this report and subsequent configuration extracts were filtered. No credential values were read or retained.

Only this report is the requested deliverable. Existing documentation/source/configuration is preserved. Stop after preparing it for approval; the appropriate next approval is the scoped evidence-gathering packet, not a production release or an optimistic pricing plan.

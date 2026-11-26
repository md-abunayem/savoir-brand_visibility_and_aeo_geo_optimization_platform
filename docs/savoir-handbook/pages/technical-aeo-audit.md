# Technical AEO Audit: initial implementation trace

**Status: PARTIALLY DOCUMENTED.** Source establishes an implemented audit pipeline; deployment configuration and runtime behavior were not tested. Individual rules and all interface details remain to be audited. The site-level scoring here is verified against code, not a claim of search-engine ranking or citation outcomes.

## A. Page overview and partner explanation

The audit helps a project owner inspect public-page technical signals, published crawler directives, structured data and answer structure. It collects public website responses and derives deterministic findings and scores; it does not prove that an AI provider crawled, indexed or cited the site. Its starting point is the selected project's stored domain. See [TechnicalAudit](../../../client/components/technical-audit.tsx) and [TechnicalAuditService](../../../server/src/services/technical/technical-audit.service.ts).

## B. Navigation and interface map

`/technical` is routed through [WorkspaceRouter](../../../client/components/workspace-router.tsx), even though its [page file](../../../client/app/technical/page.tsx) returns null. `TechnicalAudit` shows a start action, audit status, category scores and crawl statistics, robots declarations, findings, crawled URLs, history/comparison and scheduling controls. It supports issue filtering and search, page URL search, issue status updates and copying snippets. See [component](../../../client/components/technical-audit.tsx). Exact coverage of every control and export interaction remains open.

## C. User tutorial

1. Select a project with a domain and open Technical Audit.
2. Start a crawl; the UI sends `full_site` with a 500-page limit. The service obtains the domain from the project when no override is supplied.
3. The UI reloads status while pending or running; review progress and any partial or failed message.
4. Review category scores and the robots declarations, then inspect findings and URLs. Findings may have a recommendation or copyable snippet.
5. Optionally change a finding's status or configure a daily, weekly or monthly schedule. A status change records a workflow state; it is not evidence the underlying website changed.

See `handleTriggerAudit`, `handleIssueStatus`, and the effects in [technical-audit.tsx](../../../client/components/technical-audit.tsx).

## D. Frontend implementation

```mermaid
flowchart TD
  Router[WorkspaceRouter: /technical] --> Workspace[Workspace and selected project]
  Workspace --> Audit[TechnicalAudit]
  Audit --> API[api.request]
  Audit --> Findings[IssueList]
  API --> Server[Technical routes]
```

`TechnicalAudit` holds audit, history, schedule, filters and request states. Its effects fetch latest audit and schedule/history; pending or running triggers a two-second interval incrementing a refresh key. Findings and page effects respond to the selected tab, filters and refresh key. `handleTriggerAudit` submits then refreshes; after a successful status PATCH, `handleIssueStatus` updates local issue state. The shared [API client](../../../client/lib/api.ts) has a default 20-second request timeout and handles CSRF and session refresh. Detailed UI state and permission behavior still need review.

## E. API request and response

Prefix: `/v1/tenants/:tenantId/projects/:projectId/technical` ([app.ts](../../../server/src/app.ts), [routes](../../../server/src/routes/technical.routes.ts)). Technical routes require authentication; non-GET requests verify CSRF. The router applies per-user/project read and write rate limits. Service authorization is discussed below.

| Method and suffix | Purpose | Validation / response |
|---|---|---|
| POST `/audits` | Start | `crawlType`: `single_page`, `key_pages`, `full_site`; default `full_site`. `pagesLimit`: integer 1-500, default 500; optional trimmed `targetDomain` max 255. Returns 202 with audit ID, status, domain, limit. |
| GET `/audits/latest` | Latest, or null | 200 envelope |
| GET `/audits?limit=...` | History | Default limit 10; further limit behavior requires service review. |
| GET/PUT/DELETE `/audits/schedule` | Read, save, remove schedule | PUT frequency `daily`, `weekly`, `monthly`. |
| GET `/audits/:auditId` | Specific audit | 200 envelope |
| GET `/audits/:auditId/pages` | Page results | `page` >= 1, `limit` 1-1000, `indexableOnly`, `search`. |
| GET `/audits/:auditId/issues` | Findings | Optional `category`, `severity`, `findingType` and `search`. |
| PATCH `/audits/:auditId/issues/:issueId` | Set state | `open`, `fixed`, or `dismissed`. |
| GET `/audits/:auditId/export` | CSV | `type=pages` or `issues`; issue filters accepted. |

Fields are defined by [technical.validation.ts](../../../server/src/validations/technical.validation.ts). Illustrative request, not actual project data:

```json
{"crawlType":"full_site","pagesLimit":500}
```

The success wrapper is defined by [ApiResponse](../../../server/src/utils/ApiResponse.ts). Exact error envelope and full response examples remain unverified. Known initiation failures include 404 project not found, 400 no domain, 409 active audit, 503 enqueue failure and 429 rate limit; see [service](../../../server/src/services/technical/technical-audit.service.ts) and [routes](../../../server/src/routes/technical.routes.ts).

## F. Backend execution and asynchronous lifecycle

```mermaid
sequenceDiagram
  participant UI as TechnicalAudit UI
  participant API as Technical routes
  participant S as TechnicalAuditService
  participant DB as PostgreSQL
  participant Q as BullMQ
  participant W as Technical worker
  UI->>API: POST /audits
  API->>API: authenticate, CSRF, limit, validate
  API->>S: forOwner(...).triggerAudit(...)
  S->>DB: authorize owner, check project and active audit, insert
  alt Queue configured with owner context
    S->>Q: enqueue audit ID and tenant/project/user IDs
    Q-->>S: acknowledged
    S-->>UI: 202 pending
    Q->>W: job
    W->>S: runQueuedAudit
  else In-process fallback
    S-->>UI: 202 running
    S->>S: runAuditSafely asynchronously
  end
  S->>DB: progress updates; final transaction
  UI->>API: GET latest every 2 seconds while active
  API->>S: getLatestAudit
  S->>DB: read persisted state
  API-->>UI: state and results
```

`authorize` establishes transaction-local user and tenant context, rejects superuser/bypass-RLS database roles and requires an owner membership. `triggerAudit` recovers stale work, checks project and active audits, creates the record, invalidates dashboard data through an optional callback and queues work when configured; enqueue failure marks the audit failed. The service accepts an optional request key, but the HTTP route does not pass one. Do not describe the public route as idempotent on that basis. See [service](../../../server/src/services/technical/technical-audit.service.ts).

The BullMQ crawl queue is `technical-audit-crawls`, concurrency 1, with three attempts and exponential backoff starting at five seconds ([queue](../../../server/src/jobs/technical-audit-queue.ts)). Whether an individual failure results in a BullMQ retry depends on whether it escapes `runAuditSafely`; inspect that function before assuming retries cover all crawl errors. A separate scheduler ticks every 60 seconds and claims up to 10 due schedules ([worker](../../../server/src/workers/technical-audit.worker.ts)).

## G. Crawling and scoring

```mermaid
flowchart TD
  A[Project domain] --> B[Fetch robots.txt and llms.txt; discover sitemap declaration or probe]
  B --> C[Evaluate bot directives]
  C --> D[Seed HTTPS root]
  D --> E[Sequential URL queue: fetch and discover links]
  E --> F[Evaluate page signals]
  F --> G[Exclude duplicate final URLs and utility pages from scoring]
  G --> H[Calculate category and overall scores]
  H --> I[Persist audit, pages and findings]
```

`crawlDomainWithStats` strips scheme and path, starts at HTTPS root, allows discovery on the bare and www host aliases, deduplicates normalized URLs and removes selected tracking parameters and fragments. It processes one queue item at a time, stops at the page limit and records remaining queued URLs. `single_page` fetches only the root; `key_pages` has no distinct branch in this loop. Sitemaps are detected but this loop does not parse sitemap XML to seed URLs. Direct requests check domain security, follow up to five redirects manually with checks per host, default to a 10-second timeout and apply a default two-requests-per-second delay; Firecrawl may be used when configured, with direct-fetch fallback. The crawler records source and fallback information. See [crawler](../../../server/src/services/technical/firecrawl-crawler.ts) and [domain security](../../../server/src/services/domain-security.service.ts). Robots declarations are evaluated for the bot matrix; whether the crawl itself honors disallow paths needs further security and behavior review.

The site score uses only fetched, non-excluded scored pages. Categories and weights in `calculateOverallAuditResult` are bot declarations 25, indexability 25, schema 20, answer structure 15, direct-fetch response timing 10, and discovery files 5. It calculates:

- Indexability = round(50 x indexable fraction + 30 x canonical-match fraction + 20 x no-JS-gap fraction).
- Schema = round(40 x schema-present fraction + 60 x schema-without-error fraction).
- Answer structure = round(40 x exactly-one-H1 fraction + 40 x answer-first fraction + 20 x FAQ fraction).
- Performance = percentage of measured direct-fetch pages at or below 1000 ms; unavailable when there are none.
- Discovery = percentage of known `llms.txt` and sitemap checks that are present; unavailable if neither is known.
- Overall = round(sum(category score x category weight) / sum(available category weights)), clamped to 0-100. Unavailable categories are excluded from the denominator. With no scored pages the stored numeric calculation yields zero; the UI displays no score for a failed audit.

For example, if all six category scores were hypothetically 80, the weighted result is 80. Grades are A >= 85, B >= 70, C >= 55, D >= 40, otherwise F. Per-page scoring, exact bot grouping, individual rule conditions, evidence and limitations must still be documented from [rule engine](../../../server/src/services/technical/aeo-rule-engine.ts); category descriptions must not be treated as independently validated SEO outcomes.

## H. Persistence and lineage

`executeAudit` writes progress to `technical_audits` while crawling, then writes audit header, pages and issues in a transaction. It calculates `failed` when no usable pages exist, `partial` when failures, HTTP errors or remaining URLs exist, otherwise `completed`. Duplicate successful final URLs are excluded from scoring. It records site-wide checks, counts, scores and findings; see [executeAudit](../../../server/src/services/technical/technical-audit.service.ts). The UI reloads latest state after refresh. Cache invalidation is an optional project-results callback; exact key and TTL behavior needs separate review.

## I. Status and failure handling

```mermaid
flowchart TD
  Start([Audit accepted]) --> Pending[Pending]
  Pending -->|claim| Running[Running]
  Pending -->|enqueue / stale| FailedBefore[Failed before worker starts]
  Running --> Result{Audit result}
  Result -->|clean| Completed[Completed]
  Result -->|crawl gaps| Partial[Partial]
  Result -->|processing failure| FailedDuring[Failed during worker run]
```

This diagram shows observed transition paths, not every possible database transition. The record type also includes `cancelled`; a user cancellation flow has not been established. Latest-audit retrieval calls stale recovery, using a 30-minute threshold; inspect its exact SQL before relying on recovery timing. Failed network fetches and provider fallback can lead to partial evidence. The UI distinguishes pending/running, partial, and failed; unknown robots status is not interpreted as bot access. Findings, retries, crash recovery and concurrent request races need further testing.

## J. Code trace and QA

Start at [WorkspaceRouter](../../../client/components/workspace-router.tsx), then follow `TechnicalAudit` and `handleTriggerAudit` through [api.request](../../../client/lib/api.ts), [technicalRoutes](../../../server/src/routes/technical.routes.ts), `triggerAudit` and `executeAudit` in [service](../../../server/src/services/technical/technical-audit.service.ts), [queue](../../../server/src/jobs/technical-audit-queue.ts), [crawler](../../../server/src/services/technical/firecrawl-crawler.ts), and [rule engine](../../../server/src/services/technical/aeo-rule-engine.ts). Read [technical UI tests](../../../client/tests/browser/technical-audit.spec.ts), [rule engine tests](../../../server/tests/technical-rule-engine.test.ts), [query tests](../../../server/tests/technical-audit-query.test.ts), [queue tests](../../../server/tests/technical-audit-queue.test.ts), and [access tests](../../../server/tests/integration/technical-access.test.ts); their assertions have not yet been audited or run in this pass.

Suggested manual checks in a controlled test environment: start an audit for a project domain and confirm pending/running then final state; repeat during an active run and verify the 409 behavior; inspect a site with unavailable robots and verify unknown declarations; test a failed URL and confirm partial/failed distinction; change an issue state and reload; verify tenant/owner access and schedule behavior. These are proposed scenarios, not test results.

## K. Verified UI sections and request map

The component defines four tabs: **Overview**, **Robots declarations**, **Issues**, and **Pages**. A separate schedule dialog offers daily, weekly, or monthly frequency. These are the source-visible controls in `client/components/technical-audit.tsx`; the inventory is not a visual screenshot or browser verification.

| UI section/control | UI behavior | Request or local operation | Supporting source |
|---|---|---|---|
| Initial audit summary | Shows latest audit state, grade/score, selected domain, scoring version, severity counts and crawl statistics | `GET /audits/latest`; latest refresh while status is pending/running | `TechnicalAudit` effect and summary section |
| Start / recheck | Sends selected project audit request; loading state prevents duplicate UI action | `POST /audits` | `handleTriggerAudit` and `triggerAuditSchema` |
| Score breakdown | Renders six categories and configured weights; unavailable category can display as unavailable | derived fields in latest-audit response | `SCORE_CATEGORIES`, `calculateOverallAuditResult` |
| Audit history / comparison | Reads the latest two records and computes displayed change in the UI | `GET /audits?limit=2` | history effect and summary panel |
| Robots declarations | Lists nine monitored bot identities, declared state, rule source and impact; copy button copies suggested directive when present | latest audit payload; clipboard operation | `MONITORED_BOTS`, `evaluateBotAccess`, `handleCopySnippet` |
| Issues | Search, filter severity/type/category, expand details, copy snippet, update issue status, recheck, CSV export | `GET /audits/:id/issues`; `PATCH /audits/:id/issues/:issueId`; `GET /audits/:id/export?type=issues` | issue effect, `IssueList`, route handlers |
| Pages | Search and review URL, fetch state, score, indexability, word count, schema, issue count and fetch details; export pages CSV | `GET /audits/:id/pages?limit=1000`; export route with `type=pages` | page effect and Pages panel |
| Schedule dialog | Save or remove recurring frequency; first run follows selected interval according to the dialog copy | `GET/PUT/DELETE /audits/schedule` | schedule handlers and route handlers |

This table records the implemented UI actions and matching route families found during inspection. It does not establish browser rendering, keyboard usability, all responsive behavior or every response field.

## L. Rule and score details now verified from source

### Visible finding categories

The rule engine defines `bot_access`, `indexability`, `schema`, `answer_structure`, `performance_trust`, and `agent_readability`. Severity values are `critical`, `high`, `medium`, `low`, `info`. Representative emitted issue codes include `FETCH_FAILED`, `HTTP_<status>`, `HTTP_REDIRECT_<status>`, `META_ROBOTS_NOINDEX`, `UTILITY_PAGE_EXCLUDED`, `CANONICAL_CONFLICT`, `CANONICAL_MISSING`, `CANONICAL_HOST_ALIAS_UNVERIFIED`, `CANONICAL_CROSS_DOMAIN`, `CANONICAL_MISMATCH`, `CANONICAL_INVALID`, `HEADING_H1_MISSING`, `HEADING_H1_MULTIPLE`, `HEADING_LEVEL_SKIPPED`, `THIN_CONTENT`, `NO_ANSWER_FIRST_PATTERN`, `EEAT_METADATA_MISSING`, `SCHEMA_MISSING`, `CSR_CONTENT_GAP`, `SCHEMA_CLIENT_RENDERED`, `HIGH_RESPONSE_TIME`, `LLMS_TXT_MISSING`, `LLMS_TXT_CHECK_UNAVAILABLE`, `SITEMAP_MISSING`, and `SITEMAP_CHECK_UNAVAILABLE`. See [aeo-rule-engine.ts](../../../server/src/services/technical/aeo-rule-engine.ts). This is a verified sample of emitted codes from source search; rule-by-rule inputs and all branch thresholds have not yet been audited.

Other verified rules in the current code include HTTP status handling, meta/header `noindex`, canonical resolution and conflict checks, heading hierarchy, a 100-word thin-content threshold, answer-first detection, E-E-A-T metadata, JSON-LD/schema checks, raw-vs-rendered content difference, response duration and discovery-file checks. Utility pages are excluded using path segments or password/payment form signals and are still returned with explanatory information.

### Site score formula

Only fetched, non-excluded pages with a non-null page score enter `scoredPages`. Let `n` be the number of scored pages. For categories with source evidence:

| Category | Weight | Verified formula |
|---|---:|---|
| Bot access | 25 | Mean score for the 9 monitored bot declarations, rounded; unavailable if robots could not be inspected. |
| Indexability | 25 | `round(50 × indexable/n + 30 × canonical-match/n + 20 × no-JS-difference/n)` |
| Schema | 20 | `round(40 × pages-with-schema/n + 60 × pages-with-schema-and-no-error/n)` |
| Answer structure | 15 | `round(40 × pages-with-exactly-one-H1/n + 40 × pages-with-answer-first/n + 20 × pages-with-FAQ/n)` |
| Response time | 10 | `round(100 × directly-fetched-measured-pages-≤1000ms / measured-direct-fetch-pages)`; unavailable if none. Firecrawl-sourced pages are not in this category denominator. |
| Discovery | 5 | `round(100 × present-known-checks / known-checks)` across `llms.txt` and sitemap; unavailable if both are unknown. |

Overall score is `round(sum(available category score × category weight) / sum(available category weights))`, clamped to 0–100. Unavailable categories are excluded from the denominator. If no pages are scored, the result is 0. Grade mapping: A ≥85, B ≥70, C ≥55, D ≥40, otherwise F.

An independent per-page score starts at 100 and deducts 40 for non-indexable, 30 for HTTP status ≥400, 15 for canonical status other than `match`, 10 unless exactly one H1, 15 below 100 words, 10 without answer-first content, 15 without schema, 10 when rendered DOM differs, 10 when `loadTimeMs` >1500, then 4 per issue capped at 25; it is clamped and rounded to 0–100. This per-page score is distinct from the site-level response-time rule, which uses a 1000 ms threshold.

**Illustrative example:** if two scored pages are both indexable, one of two has a matching canonical, both have no JS difference, then the indexability category is `round(50×1 + 30×0.5 + 20×1)=85`. This is a calculation example, not a Savoir result.

These scores summarize the implemented heuristic. They are not validated as a predictor of external crawling, indexing or citations.

## M. Audit workflow diagrams

The following diagrams separate the lifecycle into small pieces. Each describes code-backed behavior; conditional branches are labeled. The route and service references above remain authoritative if source changes.

### M1. User starts an audit

```mermaid
flowchart TD
  Open[Open Technical Audit for selected project] --> Latest[Load latest audit and schedule/history]
  Latest --> Active{Audit pending or running?}
  Active -->|No| Click[Click Run audit]
  Active -->|Yes| Poll[Refresh status every two seconds]
  Click --> Submit[POST full_site with page limit 500]
  Submit --> Feedback[Show pending/running or request error]
```

The screen loads persisted status first; the Run action uses the selected project's tenant and project IDs.

### M2. HTTP request and response

```mermaid
sequenceDiagram
  participant UI as TechnicalAudit
  participant API as Express technical router
  participant S as TechnicalAuditService
  participant DB as PostgreSQL
  UI->>API: POST /v1/tenants/:tenantId/projects/:projectId/technical/audits
  API->>API: Authenticate, no-store, CSRF, rate limit, validate body
  API->>S: forOwner(context).triggerAudit(tenantId, projectId, input)
  S->>DB: Check owner, project, domain and active audit; insert record
  S-->>API: auditId, status, targetDomain, pagesLimit
  API-->>UI: HTTP 202 ApiResponse with initiation data
  UI->>UI: Set pending and refresh latest
```

The route response is synchronous acknowledgement; it does not contain completed findings.

### M3. Audit-job creation

```mermaid
flowchart TD
  Input[Validated crawl settings] --> Owner[Establish tenant and user owner scope]
  Owner --> Project[Read project domain]
  Project --> Active[Reject if active audit exists]
  Active --> Insert[Insert pending record when queue is configured]
  Insert --> Enqueue[Enqueue UUID-scoped job]
  Enqueue --> Ack[Return pending audit ID]
  Enqueue -->|Queue error| Failed[Mark failed and return 503]
```

When the queue and owner context are unavailable, the service instead inserts a running record and starts the in-process safe runner.

### M4. Worker lifecycle

```mermaid
flowchart TD
  Job[technical-audit job] --> Parse[Validate UUID payload]
  Parse --> Claim[Claim only matching pending record as running]
  Claim -->|No row claimed| Stop[Return without duplicate execution]
  Claim -->|Claimed| Run[runAuditSafely]
  Run --> Persist[Execute crawl and persist terminal result]
  Run -->|Thrown failure| Mark[Mark audit failed]
  Persist --> Invalidate[Optional project-results cache invalidation]
  Mark --> Invalidate
```

Queue concurrency is one for the crawl worker. The database claim prevents a duplicate or stale job from executing an already-claimed audit.

### M5. URL discovery and crawl

```mermaid
flowchart TD
  Domain[Normalize project domain] --> Root[Start at HTTPS root]
  Root --> Fetch[Fetch one queued URL]
  Fetch --> Links[Extract and normalize discovered links]
  Links --> Scope[Keep only bare/www host aliases]
  Scope --> Limit{Visited and page limit?}
  Limit -->|Continue| Fetch
  Limit -->|Stop| Result[Return pages and remaining queued URL count]
```

The loop is sequential. `single_page` has a root-only branch; `key_pages` currently follows the same queue loop as `full_site` in the inspected crawler.

### M6. HTML and site-signal processing

```mermaid
flowchart TD
  URL[Requested public URL] --> Response[Direct fetch or configured Firecrawl snapshot]
  Response --> Final[Resolve final URL and response metadata]
  Final --> Raw[Extract from raw HTML]
  Final --> Rendered[Compare rendered HTML when available]
  Raw --> Attributes[Headings, robots, canonical, links and schema]
  Rendered --> Difference[Rendered-content and schema differences]
  Attributes --> PageInput[Page evaluation input]
  Difference --> PageInput
```

The evaluator uses the raw/rendered HTML and fetch metadata supplied by the crawler; checks should not be described as a full browser rendering or search-engine validation.

### M7. Technical rule evaluation

```mermaid
flowchart TD
  Page[PageEvaluationInput] --> FetchChecks[Fetch status and indexability checks]
  Page --> Canonical[Canonical and host checks]
  Page --> Structure[Heading, answer-first and content checks]
  Page --> Schema[Structured data extraction and validation]
  Page --> Render[Raw/rendered DOM and response timing checks]
  FetchChecks --> Findings[Issues with category, severity and evidence URL]
  Canonical --> Findings
  Structure --> Findings
  Schema --> Findings
  Render --> Findings
```

Rules create deterministic issue records from the collected signals; AI generation is not the rule engine shown here.

### M8. Severity and score calculation

```mermaid
flowchart TD
  Findings[Page and site-wide findings] --> PageScore[Calculate page score]
  PageScore --> Eligible[Keep fetched, non-excluded scored pages]
  Eligible --> Categories[Calculate six available category scores]
  Categories --> Normalize[Weight by category and omit unavailable weights]
  Normalize --> Grade[Clamp to 0-100 and map A-F]
```

Severity is assigned by individual rule branches; category and site-level score weights are a separate aggregation stage.

### M9. Findings and evidence persistence

```mermaid
flowchart TD
  Crawl[Completed crawl batch] --> Evaluate[Evaluate pages and site checks]
  Evaluate --> Map[Map page results and issue rows]
  Map --> Tx[Persist audit, pages, issues and counters in transaction]
  Tx --> Read[API reads from tenant/project scoped records]
  Read --> UI[Overview, issue list and page table]
```

The audit service writes the final audit summary and associated pages/issues as a transaction; per-page progress updates are written during the run.

### M10. Cache behavior

```mermaid
flowchart TD
  AuditChange[Audit starts, completes or becomes stale/failed] --> Callback{Callback configured?}
  Callback -->|Yes| Invalidate[Invalidate project dashboard results]
  Callback -->|No| NoCache[Continue without dashboard cache callback]
  ReadAudit[Technical audit API read] --> DB[(Persisted audit rows)]
```

The inspected Technical Audit code establishes optional invalidation callbacks; a cache read for the audit endpoints was not verified. Do not claim these endpoints are served from Redis without tracing another source path.

### M11. Frontend progress updates

```mermaid
flowchart TD
  Accepted[POST accepted] --> Refresh[Increment refresh key]
  Refresh --> Latest[GET latest audit]
  Latest --> Active{Status pending or running?}
  Active -->|Yes| Timer[Two-second interval requests another refresh]
  Timer --> Latest
  Active -->|No| Stop[Stop interval and show terminal summary]
```

Progress is refreshed from persisted status; the UI code does not establish a live percentage stream or WebSocket.

### M12. Results retrieval and rendering

```mermaid
flowchart TD
  Latest[Latest summary] --> Overview[Score, grade, counts and history]
  Overview --> Tab{Selected tab}
  Tab -->|Issues| Issues[Load filtered issue records]
  Tab -->|Pages| Pages[Load page records and URL search]
  Tab -->|Robots| Bots[Render bot declaration matrix]
  Issues --> Export[Export filtered issues CSV]
  Pages --> ExportPages[Export page CSV]
```

Each result section fetches or renders its own data; CSV is returned directly by the API with a download content-disposition header.

### M13. Error, retry and recovery paths

```mermaid
flowchart TD
  Request[Audit request] --> Reject{Validation, auth, active audit or rate limit?}
  Reject -->|Yes| HttpError[Return request error]
  Reject -->|No| Queue[Queue configured?]
  Queue -->|Enqueue fails| Failed[Mark failed and return 503]
  Queue -->|Job runs| Crawl[Fetch each page; record per-page failures]
  Crawl --> Usable{Any usable scored pages?}
  Usable -->|No| FailedResult[Terminal failed result]
  Usable -->|Yes, gaps/remaining URLs| Partial[Terminal partial result]
  Usable -->|Yes, no recorded gaps| Complete[Terminal completed result]
```

The queue is configured for three attempts with exponential backoff, but the service catches execution failures and marks the audit failed; retry effectiveness must be confirmed against the worker's resolved/rejected job path before describing automatic retries as guaranteed.

### M14. History and re-analysis

```mermaid
flowchart TD
  Open[Open or refresh Technical Audit] --> Read[Load latest and up to two history records]
  Read --> Compare[Show previous score and change where available]
  Read --> Existing{User starts a new audit?}
  Existing -->|No| Keep[Continue viewing persisted history]
  Existing -->|Yes| New[Create a new audit record for current project settings]
  New --> Poll[Refresh until terminal status]
  Poll --> Compare
```

History reads persisted records; re-analysis creates a new audit rather than mutating the older score record.

## N. Fully narrated illustrative execution

**Illustrative values:** a user selects a project with domain `https://example.org` and clicks **Run audit**. The UI sends `POST /v1/tenants/{tenantId}/projects/{projectId}/technical/audits` with `{"crawlType":"full_site","pagesLimit":500}`. The technical router authenticates the user, disables caching for the route, verifies CSRF for the POST, rate-limits the user/project, validates the body, then calls `TechnicalAuditService.forOwner(...).triggerAudit(...)`.

The service verifies owner context and project/domain, rejects a concurrent active audit, inserts a `pending` audit record when the queue is configured, invalidates dashboard project results through the optional callback, and enqueues `{auditId,tenantId,projectId,userId}`. The route returns HTTP 202 with the `ApiResponse` envelope. Its illustrative shape is:

```json
{
  "success": true,
  "statusCode": 202,
  "message": "Technical AEO audit initiated",
  "data": {
    "auditId": "00000000-0000-4000-8000-000000000001",
    "status": "pending",
    "targetDomain": "example.org",
    "pagesLimit": 500
  }
}
```

The worker validates the job payload and claims the pending record as running. The crawler fetches robots/llms/sitemap signals, starts at the HTTPS root, and sequentially discovers same-host links within the configured bare/www host set. Suppose two public pages are fetched, one request fails and additional URLs remain when the page limit is reached. The rule engine evaluates usable pages; the service persists page observations, findings, category scores and crawl counters. Because a failure or remaining queue exists, a successful usable crawl can finish as `partial`. The UI reloads latest audit every two seconds while pending/running, then stops polling and shows the stored summary, issues and pages.

The sample IDs, site, result counts and failure are hypothetical. The envelope field names follow `ApiResponse`; actual audit identifiers, statuses and score values are generated at runtime. A complete field-by-field result schema remains open work.

## O. Remaining audit-specific work

Still required for a complete reference guide: enumerate each issue rule's exact predicate, inputs, severity, affected-page and recommendation behavior; trace parsing/schema-validation internals; inspect domain security and redirect/response-size safeguards; record the entire API response schemas; reconcile scheduling SQL and timezone; document every error branch and race; verify each test assertion; add user-journey, data lineage, security/retry and error diagrams; and produce an authorized visual capture of the authenticated page. See [documentation gaps](../reference/documentation-gaps.md).

## P. Open documentation and implementation questions

Individual rules, full UI mapping, field-level response examples, database relationships, score-by-score examples, export details, complete error branches and requested diagrams remain unfinished. Security review must examine DNS rebinding, external provider redirects, response sizes and credential-bearing URLs before asserting protection beyond the checks explicitly observed. Review [progress and continuation](../reference/documentation-gaps.md) before using this initial guide as a specification.

# Implementation status and traceability

**Snapshot:** source tree inspected on `main`, commit `8c4d260`, including pre-existing local changes. **This matrix is incomplete.** “Source path found” means relevant components and service/route files exist; it is not a runtime test result.

## Feature status matrix

| Page / workflow | Frontend path | Backend path | Data / async path | Status | Main documentation |
|---|---|---|---|---|---|
| Dashboard / overview | `overview-dashboard.tsx` | reporting/project analytics routes/services | PostgreSQL; optional dashboard cache | PARTIAL | [Feature guides](../pages/feature-guides.md#overview--project-summary) |
| Monitoring | `monitoring-controls.tsx` | monitoring route/service/provider adapters | run/evidence data; monitoring queue/worker | PARTIAL | [Feature guides](../pages/feature-guides.md#monitoring) |
| Prompt library | `prompt-library.tsx` | monitoring routes/service | prompt/version/schedule records | PARTIAL | [Feature guides](../pages/feature-guides.md#prompts) |
| Answer Explorer | `answer-explorer.tsx` | answer routes/service/pipeline | stored run answers and extracted evidence | PARTIAL | [Feature guides](../pages/feature-guides.md#answer-explorer) |
| Visibility | `visibility-dashboard.tsx` | visibility routes/service | saved answer/run aggregates | PARTIAL | [Feature guides](../pages/feature-guides.md#visibility-analytics) |
| Citations | `citation-intelligence.tsx` | citation routes/service | citation/source/domain records | PARTIAL | [Feature guides](../pages/feature-guides.md#citation-intelligence) |
| Competitors | `competitor-intelligence.tsx` | competitor routes/services | candidates and answer-derived metrics | PARTIAL | [Feature guides](../pages/feature-guides.md#competitor-intelligence) |
| Technical Audit | `technical-audit.tsx` | technical routes/service/crawler/rules | audit, page and issue records; crawl queue | PARTIAL | [Audit guide](../pages/technical-aeo-audit.md) |
| AXO | `agent-experience.tsx` | AXO routes/service/helpers | policy drafts and checks | PARTIAL | [Feature guides](../pages/feature-guides.md#agent-experience-axo) |
| Content | `content-intelligence.tsx`, Studio | content/studio/QA routes and services | content, questions, memory, drafts and approvals | PARTIAL | [Feature guides](../pages/feature-guides.md#content-intelligence-and-content-studio) |
| Action Center | `action-center.tsx` | action-center routes/services | harvested/verified actions | PARTIAL | [Feature guides](../pages/feature-guides.md#action-center) |
| Traffic and connections | `traffic-analytics.tsx`, portal | integrations routes/services | connected analytics and imported records | PARTIAL | [Feature guides](../pages/feature-guides.md#ai-traffic-and-connections) |
| Reporting and alerts | `reporting-dashboard.tsx` | reporting routes/services | reports, schedules, alert rules/incidents | PARTIAL | [Feature guides](../pages/feature-guides.md#reporting-and-alerts) |
| Billing | `billing-dashboard.tsx` | billing routes/services/Stripe | credits and billing records | PARTIAL | [Feature guides](../pages/feature-guides.md#billing-and-credits) |
| Account / projects | `account-page.tsx`, `project-portal.tsx` | auth and project routes/services | user/workspace/project records | PARTIAL | [Feature guides](../pages/feature-guides.md#account-and-settings) |
| Auth, onboarding, grader, operator, help | route pages and form components | matching route/controller/service modules | module-specific | UNVERIFIED by page | [Page inventory](page-inventory.md) |

## Traceability matrix (starter)

| Page | Section | Component | API route family | Service | Worker | Data source | Tests | Guide |
|---|---|---|---|---|---|---|---|---|
| Technical Audit | Start/status/findings/history | `TechnicalAudit` | `technical.routes.ts` | `TechnicalAuditService`, crawler, rule engine | technical audit worker | audit/page/issue tables | technical UI, rule, query, queue, access tests | [Audit](../pages/technical-aeo-audit.md) |
| Monitoring | prompts/runs/schedules/evidence | `MonitoringControls`, `PromptLibrary` | `monitoring.routes.ts` | `MonitoringService`, engine adapters | monitoring worker | prompts/runs/answers/evidence | discover exact test mapping | [Monitoring](../pages/feature-guides.md#monitoring) |
| Citations | overview/domains/pages/gaps/broken/export | `CitationIntelligence` | `citation.routes.ts` | `CitationService` | none verified | citation and source records | discover | [Citations](../pages/feature-guides.md#citation-intelligence) |
| Competitors | candidates/leaderboard/gaps/head-to-head | `CompetitorIntelligence` | `competitor.routes.ts` | competitor services | none verified | competitor and monitoring records | discover | [Competitors](../pages/feature-guides.md#competitor-intelligence) |
| Content Studio | generate/save/review/schedule/publish | studio page/components | `studio.routes.ts` | studio/memory/fact-check services | publishing worker | memory, draft, approval, delivery records and object storage | discover | [Content](../pages/feature-guides.md#content-intelligence-and-content-studio) |

The remaining page-by-page mappings, all controls, APIs, functions, table names and tests are tracked as work in [documentation gaps](documentation-gaps.md).

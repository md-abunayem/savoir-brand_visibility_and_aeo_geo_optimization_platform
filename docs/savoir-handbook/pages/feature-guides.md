# Feature guides: workspace and supporting pages

**Coverage: SOURCE-MAPPED · Control-by-control tutorials remain open.** Most business pages render through `Workspace`; see [frontend architecture](../03-frontend-architecture.md) and the [route inventory](../reference/page-inventory.md). A component name and API route show a source path, not a runtime verification.

## Workspace shell and project context

**Purpose.** The shared shell carries the signed-in user, project list, selected project, navigation, loading/errors and feature-specific data needed by selected views. `WorkspaceRouter` maps routes to a `WorkspaceView`; `Workspace` contains page selection and shell-level state ([router](../../../client/components/workspace-router.tsx), [workspace](../../../client/components/workspace.tsx)).

**User flow.** Open a protected workspace route → shell restores or loads account/project context → select a project → choose a feature → feature uses its own component and API path. Exact menu content, project permissions and all bootstrap requests require a dedicated pass.

**Code trace.** `client/app/<route>/page.tsx` → `WorkspaceRouter` → `Workspace` and its `view` switch → feature component → `client/lib/api.ts` → route in `server/src/routes` → domain service. For project views, also inspect `project-portal.tsx`, `project-selection.ts` and project-management services.

## Overview / Project Summary

**UI:** `/dashboard` → `OverviewDashboard` (`client/components/overview-dashboard.tsx`).  
**Purpose:** present the selected project's aggregated evidence and summary metrics. The README describes Action Center, Overview and Reporting as aggregated findings.  
**Source path:** reporting/summary routes and `ExecutiveDashboardService`, `ProjectAnalyticsSnapshots`, and analytics services exist in source.  
**Status: PARTIAL.** Metric-by-metric lineage, query aggregation, date filters, freshness, cache behavior and the exact UI controls remain to be traced. Do not infer the formula from a card label.  
**QA scenarios:** no selected project; project switch; empty data; stale data; provider failure; date boundary; cache miss/hit; refresh after new completed collection.

## Monitoring

**UI:** `/monitoring` → `MonitoringControls`.  
**Purpose:** configure and launch provider answer collection and inspect run/schedule status.  
**Source:** [monitoring routes](../../../server/src/routes/monitoring.routes.ts), [monitoring service](../../../server/src/services/monitoring/monitoring.service.ts), adapter modules, [monitoring worker](../../../server/src/workers/monitoring.worker.ts), and [monitoring queue](../../../server/src/jobs/monitoring-queue.ts).  
**Status: PARTIAL.** The code has multiple engines and provider preflight/error paths. This handbook does not yet trace each control, schedule payload, usage reservation, response normalization, retry branch or status transition. The README warns that provider credential/model configuration and selected engine availability are separate concerns.

**Trace sequence:** view and project context → `MonitoringControls` handler → `api.request` → monitoring router validator/handler → `MonitoringService` → provider preflight/queue/adapter → run/evidence persistence → UI refresh/status. Verify each arrow against the current callsites before relying on it.

## Prompts

**UI:** `/prompts` → `PromptLibrary`.  
**Source:** monitoring route family includes prompt list/summary/suggestions/import/bulk/create/update/version/answers and schedule-status operations.  
**Status: PARTIAL.** Confirm prompt lifecycle, archive semantics, bulk limits, validation, pagination, associated tenant/project filters, and how prompt versions affect monitoring. Route declarations are indexed in the [API inventory](../reference/api-inventory.md).

## Answer Explorer

**UI:** `/answers` → `AnswerExplorer`.  
**Purpose:** browse stored monitoring answers and their supporting material.  
**Source:** [answer routes](../../../server/src/routes/answer.routes.ts), [answer service](../../../server/src/services/answer/answer.service.ts), [pipeline](../../../server/src/services/answer/answer-pipeline.service.ts), citation/entity/claim extractors.  
**Status: PARTIAL.** The README says Answer Explorer uses stored monitoring answers rather than directly calling Gemini. Query parameters, extraction fields, sentiment/positioning logic and answer-history UI still need precise tracing.

## Visibility Analytics

**UI:** `/visibility` → `VisibilityDashboard`.  
**Source:** [visibility routes](../../../server/src/routes/visibility.routes.ts), [visibility service](../../../server/src/services/analytics/visibility.service.ts), and statistics helpers.  
**Status: PARTIAL.** Identify each visibility metric's source run set, denominator, grouping, date filters and treatment of failed/refused/unavailable answers before publishing a formula.

## Citation Intelligence

**UI:** `/citations` → `CitationIntelligence`.  
**Source:** [citation routes](../../../server/src/routes/citation.routes.ts), [citation service](../../../server/src/services/analytics/citation.service.ts), and answer citation extraction. Route family includes domain/page/gap/broken-link/source/export operations.  
**Status: PARTIAL.** The existence of a source record does not establish external verification. Trace citation normalization, project-domain matching, duplicate handling and status update effects.

## Competitor Intelligence

**UI:** `/competitors` → `CompetitorIntelligence`.  
**Source:** [competitor routes](../../../server/src/routes/competitor.routes.ts), [competitor service](../../../server/src/services/analytics/competitor.service.ts), and [competitor metrics](../../../server/src/services/analytics/competitor-metrics.service.ts).  
**Status: PARTIAL.** Route declarations include candidate discovery/accept/reject/snooze, leaderboard, gaps, export and head-to-head. Trace the candidate-generation source, approval, metric denominator, ranking and date windows.

## Technical AEO Audit

See the dedicated [Technical AEO Audit guide](technical-aeo-audit.md). It documents the initial source-traced request, queue, crawl, scoring and persistence path; the requested rule-by-rule, control-by-control and security coverage is incomplete.

## Agent Experience (AXO)

**UI:** `/axo` → `AgentExperience`.  
**Source:** [AXO routes](../../../server/src/routes/axo.routes.ts), [AXO service](../../../server/src/services/axo/axo.service.ts), readiness, robots policy builder, `llms.txt` validator and website-fetch helpers.  
**Status: PARTIAL.** Explain draft generation versus live checks separately; inspect what is preview-only, what is written to a website by the user, and which providers are not called. No ranking guarantee is implied.

## Content Intelligence and Content Studio

**UI:** `/content` → `ContentIntelligence`; `/content/studio` → `studio.tsx`.  
**Source:** [content routes](../../../server/src/routes/content.routes.ts), [content service](../../../server/src/services/content/content.service.ts), clustering/scoring/brief generator; studio routes/services, brand-product memory, customer Q&A and publishing workflows.  
**Status: PARTIAL in this handbook; implementation has deeper source-backed guides.** The repository contains dedicated guides for [customer Q&A](../../../server/docs/customer-qa.md), [brand/product memory](../../../server/docs/brand-product-memory.md), [content Studio](../../../server/docs/content-studio.md), and [approval and publishing](../../../server/docs/content-publishing.md). Together they describe imports/classification, memory retrieval, multi-format generation/fact-checking, revision approval, schedule and publication. Follow each guide for exact current contracts. Do not conflate content gap analysis with content drafting or confirmed publication.

## Action Center

**UI:** `/actions` → `ActionCenter`.  
**Source:** [action routes](../../../server/src/routes/action-center.routes.ts), action-center service, harvester, verifier and fix generator.  
**Status: PARTIAL.** Trace sources feeding actions, deterministic/AI stages, verification evidence and whether marking an action complete changes external site state. No external fix should be implied unless the source actually performs it.

## AI Traffic and Connections

**UI:** `/traffic` → `TrafficAnalytics`; `/connections` → project connection portal.  
**Source:** integrations routes/service, Google sync, Search Console analyzer, traffic analytics service and token crypto.  
**Status: PARTIAL.** Confirm OAuth provider scopes, stored-token encryption, sync scheduling, imported dimensions and empty-data behavior. Traffic records require a connected source; they are not supplied by Gemini or Firecrawl.

## Reporting and alerts

**UI:** `/reporting` → `ReportingDashboard`.  
**Source:** [reporting routes](../../../server/src/routes/reporting.routes.ts), executive dashboard service, report generator and alert engine.  
**Status: PARTIAL.** Route family includes dashboard, schedules, reports/generate and alert rules/incidents. Trace the report format, storage/delivery path, schedule job, alert trigger, deduplication and incident acknowledgment.

## Billing and credits

**UI:** `/billing` → `BillingDashboard`.  
**Source:** [billing routes](../../../server/src/routes/billing.routes.ts), billing service, Stripe adapter and credit ledger.  
**Status: PARTIAL.** No checkout or payment portal was run. Confirm every credit reservation/settlement/refund path, webhook signature check, ledger immutability and feature usage mapping before making customer-facing billing statements.

## Account and settings

**UI:** `/account` → `AccountPage`; project settings and progress have dedicated portal views.  
**Source:** account and project-management components/routes/services.  
**Status: PARTIAL.** Map editable fields, permissions, optimistic updates, validation, audit history and destructive project actions from source before writing detailed user steps.

## Authentication, public grader, help, operator and other routes

The route inventory also lists signup/login/password-reset/email verification/OAuth callback, public grader/report, public help/API docs, onboarding, operator console, project creation/progress/settings and updates pages. Their existence is source evidence only. The repository already has useful backend guides for [authentication](../../../server/docs/authentication.md), [registration](../../../server/docs/registration.md), [password reset](../../../server/docs/password-reset.md), [operator operations](../../../server/docs/operator-operations.md), and [AXO readiness](../../../server/docs/axo-readiness.md). This handbook still needs UI-to-backend walkthroughs for these routes, public grader sharing/email/PDF/conversion, onboarding provider/cost preflight, forms, authorization, and privacy effects. Do not imply that a URL is public without checking its route middleware.

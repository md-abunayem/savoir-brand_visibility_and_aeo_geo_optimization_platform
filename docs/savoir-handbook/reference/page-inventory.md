# Page route inventory

Discovery inventory; a route file is not proof of working functionality. The workspace router replaces many page bodies. Status remains UNVERIFIED until each interaction is traced.

| Route | Route file |
|---|---|
| `/account` | [client/app/account/page.tsx](../../../client/app/account/page.tsx) |
| `/actions` | [client/app/actions/page.tsx](../../../client/app/actions/page.tsx) |
| `/answers` | [client/app/answers/page.tsx](../../../client/app/answers/page.tsx) |
| `/auth/callback/google` | [client/app/auth/callback/google/page.tsx](../../../client/app/auth/callback/google/page.tsx) |
| `/axo` | [client/app/axo/page.tsx](../../../client/app/axo/page.tsx) |
| `/billing` | [client/app/billing/page.tsx](../../../client/app/billing/page.tsx) |
| `/citations` | [client/app/citations/page.tsx](../../../client/app/citations/page.tsx) |
| `/competitors` | [client/app/competitors/page.tsx](../../../client/app/competitors/page.tsx) |
| `/connections` | [client/app/connections/page.tsx](../../../client/app/connections/page.tsx) |
| `/content` | [client/app/content/page.tsx](../../../client/app/content/page.tsx) |
| `/content/studio` | [client/app/content/studio/page.tsx](../../../client/app/content/studio/page.tsx) |
| `/dashboard` | [client/app/dashboard/page.tsx](../../../client/app/dashboard/page.tsx) |
| `/forgot-password` | [client/app/forgot-password/page.tsx](../../../client/app/forgot-password/page.tsx) |
| `/grader/[shareToken]` | [client/app/grader/[shareToken]/page.tsx](../../../client/app/grader/[shareToken]/page.tsx) |
| `/grader` | [client/app/grader/page.tsx](../../../client/app/grader/page.tsx) |
| `/help/api` | [client/app/help/api/page.tsx](../../../client/app/help/api/page.tsx) |
| `/help` | [client/app/help/page.tsx](../../../client/app/help/page.tsx) |
| `/login` | [client/app/login/page.tsx](../../../client/app/login/page.tsx) |
| `/monitoring` | [client/app/monitoring/page.tsx](../../../client/app/monitoring/page.tsx) |
| `/onboarding` | [client/app/onboarding/page.tsx](../../../client/app/onboarding/page.tsx) |
| `/operator/login` | [client/app/operator/login/page.tsx](../../../client/app/operator/login/page.tsx) |
| `/operator/organizations/[id]` | [client/app/operator/organizations/[id]/page.tsx](../../../client/app/operator/organizations/[id]/page.tsx) |
| `/operator` | [client/app/operator/page.tsx](../../../client/app/operator/page.tsx) |
| `/` | [client/app/page.tsx](../../../client/app/page.tsx) |
| `/projects/[projectId]/progress` | [client/app/projects/[projectId]/progress/page.tsx](../../../client/app/projects/[projectId]/progress/page.tsx) |
| `/projects/[projectId]/settings` | [client/app/projects/[projectId]/settings/page.tsx](../../../client/app/projects/[projectId]/settings/page.tsx) |
| `/projects/new` | [client/app/projects/new/page.tsx](../../../client/app/projects/new/page.tsx) |
| `/projects` | [client/app/projects/page.tsx](../../../client/app/projects/page.tsx) |
| `/prompts` | [client/app/prompts/page.tsx](../../../client/app/prompts/page.tsx) |
| `/reporting` | [client/app/reporting/page.tsx](../../../client/app/reporting/page.tsx) |
| `/reset-password` | [client/app/reset-password/page.tsx](../../../client/app/reset-password/page.tsx) |
| `/signup` | [client/app/signup/page.tsx](../../../client/app/signup/page.tsx) |
| `/technical` | [client/app/technical/page.tsx](../../../client/app/technical/page.tsx) |
| `/traffic` | [client/app/traffic/page.tsx](../../../client/app/traffic/page.tsx) |
| `/updates` | [client/app/updates/page.tsx](../../../client/app/updates/page.tsx) |
| `/verify-email` | [client/app/verify-email/page.tsx](../../../client/app/verify-email/page.tsx) |
| `/visibility` | [client/app/visibility/page.tsx](../../../client/app/visibility/page.tsx) |

## Rendered page mapping

Most App Router entries listed above are thin route components. The mapping below is derived from `workspaceViews` and the `Workspace` lazy imports; it is more useful than inferring the screen from the route filename.

| URL | Workspace view | Main feature component or route owner | Feature guide |
|---|---|---|---|
| `/dashboard` | `overview` | `OverviewDashboard` | [Overview](../pages/feature-guides.md#overview--project-summary) |
| `/monitoring` | `monitoring` | `MonitoringControls` | [Monitoring](../pages/feature-guides.md#monitoring) |
| `/prompts` | `prompts` | `PromptLibrary` | [Prompts](../pages/feature-guides.md#prompts) |
| `/answers` | `answers` | `AnswerExplorer` | [Answers](../pages/feature-guides.md#answer-explorer) |
| `/visibility` | `visibility` | `VisibilityDashboard` | [Visibility](../pages/feature-guides.md#visibility-analytics) |
| `/citations` | `citations` | `CitationIntelligence` | [Citations](../pages/feature-guides.md#citation-intelligence) |
| `/competitors` | `competitors` | `CompetitorIntelligence` | [Competitors](../pages/feature-guides.md#competitor-intelligence) |
| `/technical` | `technical` | `TechnicalAudit` | [Technical Audit](../pages/technical-aeo-audit.md) |
| `/axo` | `axo` | `AgentExperience` | [AXO](../pages/feature-guides.md#agent-experience-axo) |
| `/content` | `content` | `ContentIntelligence` | [Content](../pages/feature-guides.md#content-intelligence-and-content-studio) |
| `/content/studio` | direct route | `client/app/content/studio/studio.tsx` | [Content](../pages/feature-guides.md#content-intelligence-and-content-studio) |
| `/actions` | `actions` | `ActionCenter` | [Actions](../pages/feature-guides.md#action-center) |
| `/traffic` | `traffic` | `TrafficAnalytics` | [Traffic](../pages/feature-guides.md#ai-traffic-and-connections) |
| `/reporting` | `reporting` | `ReportingDashboard` | [Reporting](../pages/feature-guides.md#reporting-and-alerts) |
| `/billing` | `billing` | `BillingDashboard` | [Billing](../pages/feature-guides.md#billing-and-credits) |
| `/account` | `account` | `AccountPage` | [Account](../pages/feature-guides.md#account-and-settings) |
| `/projects`, `/projects/new` | portal | `ProjectPortal` | [Workspace/project flow](../pages/feature-guides.md#workspace-shell-and-project-context) |
| `/connections` | portal | workspace connection view | [Traffic/integrations](../pages/feature-guides.md#ai-traffic-and-connections) |
| `/projects/:id/settings`, `/projects/:id/progress` | portal | project settings/progress view | [Workspace/project flow](../pages/feature-guides.md#workspace-shell-and-project-context) |

The remaining standalone pages are auth/onboarding, public grader, help/API help, operator, updates and password/email recovery. They are present as route files, but each rendered state and middleware path is not yet documented. The routing evidence is [workspace-router.tsx](../../../client/components/workspace-router.tsx) and [workspace.tsx](../../../client/components/workspace.tsx).

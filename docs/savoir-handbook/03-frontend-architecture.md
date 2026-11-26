# Frontend architecture

**Coverage: PARTIAL · Source of truth:** `client/app`, `client/components`, and `client/lib`.

The client is a Next.js App Router application. Many top-level route pages act as wrappers. Workspace URLs are dispatched to a shared `Workspace` component, which owns the global shell and lazy-loads feature screens. This reduces repeated navigation layout, but means the URL's `page.tsx` may not contain the visible feature itself.

## Route-to-component dispatch

`WorkspaceRouter` maps `/dashboard`, `/monitoring`, `/prompts`, `/answers`, `/visibility`, `/citations`, `/competitors`, `/technical`, `/axo`, `/content`, `/actions`, `/traffic`, `/reporting`, `/billing`, and `/account` to a named view. Project, connection, settings and progress routes are matched separately. See [workspace-router.tsx](../../client/components/workspace-router.tsx).

```mermaid
flowchart TD
  Route[Next.js App Router page] --> Dispatcher[WorkspaceRouter]
  Dispatcher --> Shell[Workspace shell: project context and navigation]
  Shell --> Lazy[Dynamic feature component]
  Lazy --> Client[client/lib/api.ts]
  Client --> API[Express API]
```

`Workspace` dynamically imports feature components including `OverviewDashboard`, `MonitoringControls`, `AnswerExplorer`, `PromptLibrary`, `VisibilityDashboard`, `CitationIntelligence`, `CompetitorIntelligence`, `TechnicalAudit`, `AgentExperience`, `ContentIntelligence`, `ActionCenter`, `TrafficAnalytics`, `ReportingDashboard`, and `BillingDashboard`. It uses local state for selected project, user, boot/loading/error, snapshots and feature-specific reload state ([workspace.tsx](../../client/components/workspace.tsx)). Exact state is feature-specific and should be read in each component.

## API client and UI state

Feature components use the shared [API client](../../client/lib/api.ts). It centralizes request construction, credentials/CSRF behavior, error translation and session-refresh behavior. Verify the current implementation there before documenting any new endpoint. Other reusable client logic includes [project selection](../../client/lib/project-selection.ts), [project insight transformations](../../client/lib/project-insights.ts), [monitoring input](../../client/lib/monitoring-input.ts), [report response normalization](../../client/lib/reporting-response.ts), and [content studio types](../../client/lib/content-studio.ts).

Typical UI flow:

1. A route renders a workspace view.
2. The shell restores/selects an active project and loads its context.
3. A feature component fetches its own persisted data or uses shell-provided context.
4. User action runs a handler that validates local inputs and invokes `api.request`.
5. The component updates loading/error state and renders the returned data; polling is specific to active workflows such as audits.

This is a general pattern, not a claim that every page follows every step. See the [audit guide](pages/technical-aeo-audit.md) for a source-traced example.

## Loading, empty, and error behavior

The workspace and lazy-loaded components provide loading UI; the shared shell tracks bootstrap errors. Feature pages may have their own empty states, filtering, pagination, and request indicators. A feature-level inventory is still required for all 37 App Router pages. The [page inventory](reference/page-inventory.md) distinguishes route shells from workspace views.

## Frontend trace procedure

1. Open the route page under `client/app/<route>/page.tsx`.
2. Determine whether `WorkspaceRouter` maps it to a view or the route renders directly.
3. If it is a workspace view, find the view union and dynamic import in `client/components/workspace.tsx`.
4. Search the feature component for event handlers, `api.request`, effects, and state setters.
5. Follow response types in `client/lib/types.ts` or local types.
6. Trace the matching backend route and service.
7. Read UI tests under `client/tests` for asserted behavior; test presence alone does not mean the test was run for this handbook.

## Accessibility and visual evidence

Use labels and semantic controls in the component as the implementation evidence. This edition could not capture an authenticated dashboard screenshot: the supplied dashboard URL redirected to `/login`, and the computer-use session became unavailable. No screenshot is embedded in the Markdown guide. A future visual review should use an authorized test account and capture page screenshots for the major feature views.

# Hosted Savoir landing-page review

26 November 2026 · Savoir/prod · Kane CLI 0.10.9 · One desktop Chrome run

## Result

Kane returned **passed**, exit 0. It navigated to https://savoir-client.sabbirhossainnde.workers.dev/, analyzed the landing page, asserted reachability and asserted a title containing “Savoir.” Its extracted document title, “Savoir — Be the brand AI recommends,” matches the full title in [page.tsx](../client/app/page.tsx). The run reported 104.2 seconds and four completed steps. Chrome and runner startup added several minutes of elapsed time. The command supplied an eight-step limit and a 180-second timeout.

The objective supplied to the Windows CLI contained quoted expected strings. The objective Kane actually recorded ends after “the document title Savoir”. The generated test and execution stream establish that the instructions for the remaining checks did not reach execution. Do not replay the generated test as full landing coverage. For a separately approved future run, pass the full objective as a single argument without embedded command-line quoting and check the recorded objective against the original.

| Question | Evidence from this execution |
| --- | --- |
| Did the public page load? | Kane navigated to the requested URL and its reachability assertion passed. |
| Did the expected document title render? | The extracted full title matched exactly. |
| Which headings appeared? | The desktop screenshot shows “Own Your Brand’s Presence in AI Answers.” The checkout expects “See where AI answers mention your brand.” The secondary heading “See Savoir in action.” was outside the captured viewport and lacks a native assertion. |
| Which navigation appeared? | The screenshot and browser log show Product, Solutions, Pricing, Sign in and Get started. The other expected checkout links are absent from the top-level header in this capture. Dropdown contents were outside the execution scope. |
| Which CTAs appeared? | The native browser log records Get started and Explore Savoir linking to `/signup`, Check Your Brand Visibility linking to `/grader`, and a Run Free Audit button. The expected See how it works hero CTA is absent from the screenshot. There was no CTA activation or audit request in the recorded actions. |
| Did it render correctly? | At 1920 × 1080 the screenshot shows a readable header and hero, distinct controls and an illustrative dashboard below. No visible error overlay, obvious overlap or clipping of those controls. This was a visual review of Kane’s screenshot. Other viewport sizes and lower sections remain unverified. |

Kane reported **12.60573 credits** for this run. The balance checks returned **11,150.0673** before and **11,129.6511** afterward, a difference of **20.4162**. The additional **7.81047** credits are unexplained by the run receipt. This review makes no attribution for that difference.

## Evidence and disposition

The original native pack, stream, exit code, supplied objective and extracted screenshot are under the Git-ignored local directory `tmp/savoir-public-0925f2f550/`. The pack is `.testmuai/evidence/496bd1ef-c297-4b57-a4e5-af8fa65eab20.evidence`. Its SHA-256 is `85D3CAF29799063D5924069D1AE2689AD301B042860E28D43AFA46F9EB6535F3`.

The production hero, navigation and CTAs differ from the implementation in [landing.tsx](../client/components/landing.tsx). The screenshot establishes the difference. This checkout has no root commit at HEAD, and the inspected material does not establish which release is intended. The release owner needs to identify the canonical deployed revision and intended design before classifying this as a product defect. A deployment or copy change based on this evidence alone could overwrite the intended production experience.

## Workspace inspection

- The documented public client is the Next.js/OpenNext Worker `savoir-client.sabbirhossainnde.workers.dev`. It proxies same-origin `/v1/*` requests to the build-time `API_ORIGIN`, documented as `https://savoir-api.sabbirhossainnde.workers.dev`. The Express API Worker uses Neon PostgreSQL and object storage, Cloudflare Queues, a scheduled handler and a security-state Durable Object. This run verified the public client. [Client deployment](../client/README.md) · [API deployment](../server/docs/cloudflare-workers.md)
- Email/password login posts to `/v1/auth/login` and redirects to the dashboard. The client uses cookies, CSRF protection and session refresh. The workspace loads identity and projects before selecting the active project. The 12 November deployment report records successful disposable-account tests and subsequent removal of those accounts. It also reports that Google OAuth credentials were absent at that time. A current dedicated production customer test account has not been verified. [Login](../client/app/login/page.tsx) · [API client](../client/lib/api.ts) · [Deployment record](../server/docs/cloudflare-workers.md)
- The project dashboard reads visibility metrics, trends and prioritized actions. It supports period and engine filters and reports unavailable data. Workspace modules cover projects, monitoring, prompts, answers, visibility, citations, competitors, technical audit, agent experience, content, studio, actions, traffic, connections, reporting, billing and account settings. Standalone routes include the landing page, pricing, grader and share views, signup and recovery, onboarding, help, updates and operator views. The source route inventory also includes project settings and progress. [Route inventory](../docs/savoir-handbook/reference/page-inventory.md) · [Pricing route](../client/app/pricing/page.tsx) · [Workspace routing](../client/components/workspace-router.tsx) · [Dashboard](../client/components/overview-dashboard.tsx)
- The authenticated scope is recorded in [nine requirements](authenticated-requirements.md). Their approval state is preparation only. The prior disposable identities and the Kane service profile do not supply a current customer test login.

## Hackathon eligibility

The organizers require a public repository initialized on or after 12 November and check commit history. They exclude pre-existing codebases and accept apps, agents and workflows. Testing the pre-existing Savoir platform does not establish eligibility. A genuinely independent workflow built during the event in its own qualifying repository can fit the published rules. The organizers give no explicit exception for a feature bundled with a legacy codebase. Obtain a written ruling before relying on that interpretation. The published deadline is 26 November at 11:59 p.m. IST, or **27 November at 12:29 a.m. in Dhaka**. Fieldnote remains a separate candidate. [Official rules](https://www.kaneclihack.sh/) · [Submission portal](https://www.kaneclihack.sh/o/submit)

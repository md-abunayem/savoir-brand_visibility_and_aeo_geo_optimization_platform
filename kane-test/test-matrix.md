# Savoir test matrix

The nine authenticated rows are requirements awaiting authorized Kane assurance design and execution. Each requires the dedicated synthetic fixture described in [authenticated requirements](authenticated-requirements.md).

| Test ID | Application module | Route | Priority | Test requirement | Expected behavior | Actual behavior | Execution status | Evidence reference | Defect reference | Regression status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SAV-PUB-000 | Public landing baseline | `/` | P1 | Load the homepage and inspect its title and hero | Site opens with the expected title and landing content | Title captured; original recorded objective was truncated; desktop screenshot reviewed | PARTIAL, earlier run | [Landing review](hosted-landing-review.md) | â€” | NOT RUN |
| SAV-PUB-001 | Public navigation and pricing | `/` â†’ `/#pricing` observed; `/pricing` in checkout | P1 | Follow Pricing and identify displayed options | Pricing destination opens with visible offers | Same-page anchor reached; price options visible; default segment reported no published plans; screenshot command timed out | FAILED in stream, BROKEN in pack | [Execution report](reports/execution-report.md) | [SAV-DEF-001](reports/defect-register.md) | NOT RUN |
| SAV-AUTH-001 | Authentication | `/login`, `/dashboard` | P0 | Sign in as the dedicated customer | Signed-out dashboard redirects; valid sign-in opens the synthetic workspace and persists across navigation | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-DASH-001 | Dashboard | `/dashboard` | P1 | Inspect project overview by period and engine | Filtered metrics, trends and actions agree with the fixture | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-PROJ-001 | Project management | `/projects`, `/projects/[projectId]/settings` | P1 | Open an existing synthetic project | Project identity and website agree between list and settings | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-TECH-001 | Technical AEO Audit | `/technical` | P1 | Read a completed synthetic audit | Summary and breakdown display; a known issue has its seeded severity | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-CITE-001 | Citation Intelligence | `/citations` | P1 | Find a known cited domain | Filter returns the expected domain and count; clearing restores the list | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-ANS-001 | Answer Intelligence | `/answers` | P1 | Inspect a stored answer | Known phrase finds the expected answer, engine and citation evidence | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-CONT-001 | Content Intelligence | `/content` | P1 | Find a synthetic owned page | Title or path returns the fixture page and its known metrics | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-STUD-001 | Content Studio | `/content/studio` | P2 | Preview an existing draft | The library and selected format show the expected synthetic content | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-ACT-001 | Action Center | `/actions` | P2 | Inspect a known recommendation | Filter and detail preserve the expected title and status in list and board views | â€” | NOT RUN | â€” | â€” | NOT RUN |
| SAV-REG-001 | Public pricing regression | `/` ? `/#pricing` | P1 | Repeat the exact original objective | Capture destination and visible offers consistent with catalog state | ? | NOT RUN | ? | SAV-DEF-001 | NOT RUN |
| SAV-PUB-002 | Standalone pricing | `/pricing` | P1 | Visit the route directly | Pricing section and selected category show published offers or the appropriate state | ? | NOT RUN | ? | SAV-DEF-001 | NOT RUN |
| SAV-PUB-003 | Pricing categories and billing intervals | `/pricing` | P1 | Inspect both segments and supported cadences | Prices and selectable intervals match published data, including honest empty states | ? | NOT RUN | ? | SAV-DEF-001 | NOT RUN |

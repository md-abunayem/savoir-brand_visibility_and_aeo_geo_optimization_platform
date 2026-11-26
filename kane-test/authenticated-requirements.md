# Savoir hosted workspace verification

These requirements cover nine independently selectable Kane cases for the deployed Savoir client at https://savoir-client.sabbirhossainnde.workers.dev/. Each needs its own verdict and evidence. The public landing-page run is separate.

## Shared fixture

Use a dedicated, verified Savoir customer test account whose workspace contains only synthetic data. Keep its credentials in the approved private test secret store. The Kane service login is a separate identity. Use an already-provisioned synthetic project with an agreed name and known fixture records. Obtain approval before provisioning or changing fixtures. A missing fixture blocks the corresponding observation. An API error, unexpected sign-in screen or indefinite loading state cannot satisfy an empty-state assertion.

The approved scope for any future run must identify the case, project, allowed actions and credit spend. The requirements below cover reading existing fixtures and operating local view controls. Project creation, audit execution, monitoring, provider requests, content generation, publishing and action updates each require separate authorization. Keep credentials, cookies and private captures out of source control and public evidence.

| Area | Route | Required observation |
| --- | --- | --- |
| Authentication | `/login`, `/dashboard` | A signed-out browser opening the protected dashboard reaches sign-in. The dedicated account can sign in with email and password and reach its own workspace. The session survives ordinary navigation. Account creation, password reset and third-party OAuth are outside this case. |
| Dashboard | `/dashboard` | The selected fixture project has an AI search overview with period and engine filters. The chosen period and engine remain selected after results load. The visibility metrics and recommended actions match the fixture, including an explicitly expected insufficient-evidence state when applicable. |
| Project management | `/projects`, `/projects/[projectId]/settings` | The synthetic project is listed. Opening its settings identifies the same project and displays the expected fixture website. Returning to the project list preserves project identity. This case reads the existing project. |
| Technical AEO Audit | `/technical` | A completed synthetic audit shows its summary, score breakdown and issues. A known fixture issue can be found by its label and agrees with the recorded severity. Use a pre-existing audit. |
| Citation Intelligence | `/citations` | The domain filter finds the known synthetic source in this project's citations. Its displayed count matches the fixture. Clearing the filter restores the initial domain view. |
| Answer Intelligence | `/answers` | An existing synthetic answer can be found by its known phrase. Its detail shows the expected answer text, engine and associated citation evidence. Search reads stored answers. |
| Content Intelligence | `/content` | Searching the inventory by the fixture page title or path returns the expected owned page. The displayed page metrics agree with its seeded evidence. |
| Content Studio | `/content/studio` | The Draft library lists a pre-existing synthetic draft. Selecting the draft displays the expected content in an available format. The preview can be inspected without editing, saving, generating or publishing. |
| Action Center | `/actions` | A known synthetic recommendation appears with its fixture status. Filtering by status and opening its detail preserve its title and status across list and board views. |

## Handling a failed verification

Preserve the exact objective, CLI version, environment, exit status, native pack and run metadata privately. Read the terminal result and the failed step alongside its screenshot. Determine whether the evidence shows a product defect, a fixture or runner problem, or an inconclusive assertion. Record the expected and observed behavior, supporting source location, root cause and proposed correction.

For a confirmed product defect, obtain human approval for the proposed change. Test the correction locally, record the fix in the authorized repository and use the existing component deployment process with deployment approval. Obtain credit authorization for one independent Kane run against the same URL, objective and fixture. Preserve both packs and compare the same assertion and screenshot before closing the defect.

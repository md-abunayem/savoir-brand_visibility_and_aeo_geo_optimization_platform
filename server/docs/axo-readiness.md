# AXO website checks

POST `/v1/tenants/:tenantId/projects/:projectId/axo/scan` fetches the HTTPS homepage, robots.txt and llms.txt. Existing tenant authentication, project access checks, CSRF protection and rate limits apply. GET `.../robots/live` returns the live file, HTTP status, timestamp and root-rule evaluations.

Fetching follows at most five HTTPS redirects. Each hop uses the public-address validation and DNS-pinned transport. Missing text files (404/410) are distinct from failed fetches. HTML fallback pages are rejected for text-file checks. No customer website is modified.

The homepage-v1 score is modeled and uses weights 25/25/20/15/15. The response and UI expose the exact formula. Homepage content checks use HTML without JavaScript execution. JSON-LD checks measure parseability, not comprehensive Schema.org validity. Actions are detected from JSON-LD Action types or service-desc links. Missing artifacts score zero; fetch failures score null and prevent a total score. This is a diagnostic convention, not a ranking prediction or full-site audit.

Scan results are transient. The existing Save configuration action persists llms validation and policy output; it does not persist readiness scan history. Observed crawler traffic requires log ingestion and remains Not connected without it. Agent Fetch Simulator, Agent-readable Content and flagged WebMCP tabs are intentional empty states under the original UI scope.

# Authentication and security

**Coverage: PARTIAL · Read before making a deployment or tenant-isolation claim.** This guide describes code paths located in the repository, not a penetration-test result or security certification.

## Authentication components

Authentication construction is conditional on `AUTH_ENABLED` in [application.ts](../../server/src/application.ts). Auth-related code includes [auth routes](../../server/src/routes/auth.routes.ts), [auth controller](../../server/src/controllers/auth.controller.ts), [auth middleware](../../server/src/middlewares/auth.middleware.ts), [CSRF middleware](../../server/src/middlewares/csrf.middleware.ts), registration, OAuth, password-reset and password-safety services. Google OAuth is only constructed when the required configuration is present. The login UI alone does not prove which auth mode is enabled in the current deployment.

## Security controls to verify per route

| Control | Source location | Verification rule |
|---|---|---|
| Authentication | `middlewares/auth.middleware.ts`; router-specific `requireAuth` use | Confirm route is protected and identify principal/session behavior. |
| CSRF | `middlewares/csrf.middleware.ts` and write-route setup | Confirm required on cookie-authenticated state changes. |
| Tenant/project authorization | tenant DB helpers and domain services | Confirm authorization occurs before tenant-owned reads and writes. |
| Validation | `server/src/validations` and route-local schemas | Confirm params, query and body are constrained. |
| Rate limiting | `services/rate-limit.service.ts`, route setup | Identify key scope, limits, storage and fail-open/closed policy. |
| Secret handling | integration token/API-key services | Verify encryption at rest and redaction in logs. |
| Website fetch safety | `services/domain-security.service.ts` and crawler | Review DNS, redirect, private-network, response-size and timeout protections. |
| Security headers/CORS | `server/src/app.ts` | Check actual environment-derived policy. |

## Tenant isolation

The repository has a tenant-query pool and tenant context helpers. Technical Audit's service checks project ownership and establishes transaction-local user/tenant context; see [audit service](../../server/src/services/technical/technical-audit.service.ts). This single module is not proof every service follows the same pattern. Build a route-to-authorization matrix before treating isolation as globally verified.

## Safe documentation rules

- List environment-variable **names** and purposes only; never copy values from `.env` files.
- Do not include user records, access tokens, signed URLs, provider credentials or personal information in examples.
- Use obviously illustrative domains and IDs in payload examples.
- Keep provider error details out of customer-facing examples unless they are deliberately sanitized.

## Open security review items

Review all tenant-bound routes and SQL/RLS migrations; test auth, CSRF and rate-limit coverage; inspect SSRF/DNS rebinding and redirect behavior; confirm encrypted-token rotation and log redaction; and compare production deployment flags with environment validation. These are documentation and engineering review items, not findings that an exploit exists.

# Cloudflare Workers backend

Production URLs:

- Frontend: https://savoir-client.sabbirhossainnde.workers.dev
- API: https://savoir-api.sabbirhossainnde.workers.dev

The frontend now targets the permanent API Worker instead of a Quick Tunnel.
Neither requires a local API process. PostgreSQL and object storage remain on
Neon; the database administrator connection is not deployed to Cloudflare.

Live validation completed on 12 November 2026: both origins passed health checks;
disposable accounts passed wrong-password rejection, native-bcrypt sign-in,
authenticated identity/project access, refresh, logout, and post-logout rejection.
Each disposable account was removed. Production Cron and platform Queue events
were observed succeeding. Frontend readiness remained HTTP 200 after stopping
the old local production API and Quick Tunnel.

Email delivery and publishing retain their existing disabled settings. Their
handlers are deployed, but enabling delivery still requires the appropriate
production configuration. Google OAuth also requires client credentials, which
are absent from the current runtime settings. These integrations were not
represented as working by the deployment smoke checks.

The `savoir-api` Worker runs the existing Express routes through Cloudflare's
`cloudflare:node` HTTP bridge. It uses the restricted Neon `DATABASE_APP_URL`
with `pg`, and keeps the existing PostgreSQL tenant policies, transactions,
outboxes, job claims, provider retry budgets, and publishing approval checks.
No database migration to D1 is involved. Database sockets are scoped to each
request or queue invocation and closed afterward.

Native bcrypt is replaced by bcryptjs in the application services. Existing
bcrypt hashes remain valid; no password reset or hash conversion is required.
OAuth state is consumed atomically. Durable Objects replace Redis for rate
limits and OAuth state. Redis and BullMQ remain available for the original
Node deployment but are not included in the Worker entry point.

## Resources

- `savoir-platform-jobs`: dispatch, email outbox, publishing and technical audits.
- `savoir-monitoring-jobs`: provider requests, with consumer concurrency one.
- `savoir-dead-letter`: jobs that exhausted transport retries; inspect manually.
- `SecurityState`: SQLite Durable Objects for expiring counters and OAuth state.
- One Cron Trigger, every minute, to enqueue enabled outbox/scheduler scans.

Minute scheduling replaces the original five/ten-second polling loops. Provider
spacing and daily limits remain enforced by PostgreSQL. Cloudflare delivery is
at-least-once, so transport IDs are not used as a deduplication guarantee.
PostgreSQL claims remain authoritative. Uncertain publishing writes continue
to require reconciliation rather than blind external retries.

## Prepare and deploy

Requires Workers Paid, the authenticated account in `wrangler.jsonc`, applied
database migrations, and existing production service credentials in `.env`.

```powershell
cd server
npm run typecheck
npm run typecheck:cloudflare
npm test
npm run build:cloudflare
npm run secrets:cloudflare
```

The last command prepares ignored `.wrangler/runtime-secrets.json`. It excludes
the admin database URL, Redis URL, and non-runtime fields; it does not upload
anything. Never commit or print its contents. Review the secret _names_ locally.
Upload to the intended account only with authorization:

```powershell
npx wrangler secret bulk .wrangler/runtime-secrets.json
npm run deploy:cloudflare
```

Queue resources must exist before deployment. Their names and consumers are in
`wrangler.jsonc`. Production consumers use a dead-letter queue and retry failures
up to three times, with PostgreSQL governing provider-level retry decisions.

Validate `/v1/health/live`, `/v1/health/ready`, authentication, tenant isolation,
and queue execution at the deployed API before changing the frontend's
`API_ORIGIN` to its stable HTTPS address and running the frontend deploy script.
Keep the existing tunnel available until these checks pass.

Feature flags retain their existing values. Deploying handlers does not enable
email, publishing, or unconfigured external integrations. Publishing requires
its token encryption key and public media configuration; Google OAuth requires
real client credentials and the correct authorized production redirect URI.

## Validation and operations

`npm run typecheck:cloudflare` checks the Worker entry point and handlers.
`npm run build:cloudflare` bundles without publishing. Unit tests cover bcrypt
compatibility, single-use OAuth state, and queue delay/error handling in addition
to the existing backend suite. A local smoke run using synthetic credentials
verified the Express health route under workerd. These checks do not establish
live provider delivery, authenticated browser flows, or production queue health.

Use `npx wrangler tail` for production diagnostics. Inspect the dead-letter queue
and PostgreSQL job state before replaying failed work. The Workers CPU ceiling
is explicitly configured in `wrangler.jsonc`; usage and provider API charges
are billed separately. Retire the local production API and tunnel only after
the frontend and all configured background services are verified remotely.

# Dockerized platform

The Next.js frontend, Node.js/Express API and all five worker entry points run in
Docker. The existing application code, queue names, schedules, retry rules,
authorization and publishing approval logic are unchanged. Cloudflare deployment
is a separate workflow and is not modified.

Use Docker Compose 2.24.4 or newer. Run the commands below from `server/`.
The original `docker compose up -d` still starts only PostgreSQL and Redis.
The additional files must be selected explicitly.

## Configuration and first start

Keep the existing `.env` and its PostgreSQL credentials. Do not change the
Compose project name or directory when reusing existing database volumes.
Changing `POSTGRES_PASSWORD` in a file does not change a password in an already
initialized database. Never run `down --volumes` on a stack whose data you need.

Create the two Docker configuration files if they do not already exist:

```powershell
if (!(Test-Path .env.docker)) { Copy-Item .env.docker.example .env.docker }
if (!(Test-Path .env.docker.admin)) { Copy-Item .env.docker.admin.example .env.docker.admin }
```

Configure `.env.docker` with the existing runtime credentials, feature flags,
provider settings, storage credentials and signing/encryption keys. The template
disables optional features until you configure them; copying it alone does not
reproduce an existing authenticated setup. See `.env.example` for the full list.
Do not rotate encryption keys as part of moving existing data into containers.

For the local PostgreSQL container, set the database host to `postgres`, keeping
the existing database name and credentials. Use the existing restricted runtime
login in `DATABASE_APP_URL`. Put the administrator `DATABASE_URL` only in
`.env.docker.admin`; only the tools container receives it. If using a remote
database, retain its real hostname and SSL parameters. Local PostgreSQL is still
started by this local-development stack but is unused by a remote database URL.

Compose sets `REDIS_URL=redis://redis:6379`, `HOST=0.0.0.0` and `PORT=8000` inside
the application containers. The host API port is bound to loopback only. Set
`BACKEND_PORT` in `.env` if 8000 is already occupied; set `FRONTEND_PORT` if
3000 is occupied. The frontend connects to the API over Compose networking, so
changing the host API port does not change its `API_ORIGIN`. Stop a host-run
API/worker before replacing it with its container, especially when both would
consume the same queues or database outbox.

```powershell
docker compose -f compose.yaml -f compose.backend.yaml build api frontend tools
docker compose -f compose.yaml -f compose.backend.yaml up -d --wait postgres redis
docker compose -f compose.yaml -f compose.backend.yaml run --rm tools npm run db:migrate
# First-time setup, or deliberate runtime credential provisioning only:
docker compose -f compose.yaml -f compose.backend.yaml run --rm tools npm run db:provision-runtime
docker compose -f compose.yaml -f compose.backend.yaml up -d --wait api frontend technical-audit-worker
```

Migrations run only when requested; API/worker restarts never migrate or provision
roles. Back up an existing database before applying new migrations. Use the same
database for both migration and runtime URLs; the provisioning script additionally
requires the same host/port, so use matching direct endpoints for that operation.
The frontend is served at `http://127.0.0.1:3000` and proxies `/v1/*` to the API
over the internal Compose network. Set `FRONTEND_PORT` if port 3000 is occupied.
Its API origin is baked into the image; rebuild the frontend if the internal API
address changes.

The API readiness check includes PostgreSQL, Redis and the private storage
bucket. A missing/inaccessible bucket makes the API unhealthy. Verify the existing
bucket with `docker compose -f compose.yaml -f compose.backend.yaml run --rm tools npm run storage:init`.
This does not provision a local object store. Neon storage and external APIs
remain external, with their existing requirements.

## Optional workers and cache

Google AI Mode uses DataForSEO credentials in `.env.docker`:
`DATAFORSEO_API_LOGIN`, `DATAFORSEO_API_PASSWORD`, and
`DATAFORSEO_BASE_URL=https://api.dataforseo.com/v3`. Both credentials are required.
With `MONITORING_ENABLED=true`, the API exposes this engine and the monitoring
worker executes its requests. This is separate from Serper's AI Overviews adapter.
The adapter records DataForSEO's returned task cost and does not automatically
repeat requests whose outcome is uncertain.

After changing credentials or the adapter, rebuild and recreate the affected services:

```powershell
docker compose -f compose.yaml -f compose.backend.yaml --profile monitoring up -d --build --no-deps api monitoring-worker
# Free authentication check; no account details or secrets are printed:
docker compose -f compose.yaml -f compose.backend.yaml exec -T api node dist/scripts/dataforseo-check.js
# Add --live to run exactly one billable Google AI Mode search.
```

For host development, use `npm run dataforseo:check -- --env-file .env.docker`.
Host API/worker processes continue to read `.env`; `.env.docker` is for Compose.
The implementation follows the [DataForSEO AI Mode API](https://docs.dataforseo.com/v3/serp/google/ai_mode/live/advanced/).
Successful account authentication alone does not establish search access. If a
live test returns `DATAFORSEO_ACCOUNT_UNVERIFIED` (vendor code `40104`), complete
DataForSEO's account verification in its dashboard before retrying.

| Service                | Profile      | Required configuration                                                 |
| ---------------------- | ------------ | ---------------------------------------------------------------------- |
| Frontend               | Default      | API service; served on `127.0.0.1:3000`                                |
| API                    | Default      | Restricted database and private storage                                |
| Technical audit worker | Default      | Migrated database; may process due crawls immediately                  |
| Monitoring worker      | `monitoring` | `MONITORING_ENABLED=true`, authentication, provider key                |
| Email worker           | `email`      | `MAIL_ENABLED=true`, Brevo sender/key, payload key                     |
| Publishing worker      | `publishing` | `PUBLISHING_ENABLED=true`, token key and configured destinations/media |
| General worker         | `general`    | Existing foundation queue; currently handles ping jobs                 |
| Dashboard cache        | `cache`      | `DASHBOARD_CACHE_REDIS_URL=redis://dashboard-cache:6379`               |
| Setup commands         | `tools`      | Administrator credentials when needed                                  |

For example, after configuring monitoring:

```powershell
docker compose -f compose.yaml -f compose.backend.yaml --profile monitoring up -d
```

After configuring every feature, start all application workers with:

```powershell
docker compose -f compose.yaml -f compose.backend.yaml --profile monitoring --profile email --profile publishing --profile general up -d
```

Profiles select processes; they do not change application feature flags. Starting
a worker can immediately process existing queued/outbox work, send messages,
make billable provider calls, crawl websites or publish previously approved posts.
Do not run this stack against production data alongside Cloudflare schedulers
without planning that transition. Do not use `--profile "*"` for ordinary startup:
it also selects the one-off tools service, whose default command is migrations.

The optional cache is disposable and isolated from BullMQ. Start it with
`--profile cache` before configuring its URL. Queue Redis retains the existing
AOF volume. No local storage emulator or provider replacement is introduced.

## Development

Add the development override for frontend and backend source reloads:

```powershell
docker compose -f compose.yaml -f compose.backend.yaml -f compose.dev.yaml up -d --build
```

Add the same worker profiles as above when needed. Backend `src/` and frontend
source directories are bind-mounted read-only; Linux dependencies stay inside
their images. Rebuild after dependency, schema-tool or TypeScript configuration
changes. Source edits restart the affected process; check logs for the restart on
Docker Desktop. Tools use the source/migrations copied at build time, so rebuild
`tools` before applying new migrations.

The runtime template uses `NODE_ENV=development` to preserve local HTTP cookie
behavior. The runtime image itself defaults to production. For production use
`NODE_ENV=production`, HTTPS termination, the correct CORS/OAuth origins, and
the existing deployment secret-management process. The included Compose stack
is a local/single-host workflow, not a replacement for managed database backups
or a highly available production deployment.

## Operations and verification

```powershell
docker compose -f compose.yaml -f compose.backend.yaml ps
docker compose -f compose.yaml -f compose.backend.yaml logs -f --tail 100 frontend api technical-audit-worker
docker compose -f compose.yaml -f compose.backend.yaml --profile monitoring --profile email --profile publishing --profile general stop
```

Recreate services with `up -d` after environment changes; `restart` does not reload
the environment. Use the development override consistently if that is the running
configuration. Containers receive SIGTERM through Docker's init process, with a
70-second grace period longer than the application's maximum shutdown deadline.
The existing application deadline still controls in-flight work; Docker does not
change retries or guarantee completion of an interrupted external request.

Application logs go to stdout/stderr with bounded Docker log rotation. The API
and frontend have health checks. Workers expose no HTTP health endpoint;
inspect their logs, queue activity and exit status. A running container alone
does not prove external providers work, and Docker does not automatically restart
a merely unhealthy container.

The reproducible smoke test builds the images, migrates a fresh database,
provisions a restricted role, checks API readiness, frontend rendering and API
proxying, and a BullMQ ping, then verifies clean process shutdown. It uses a
unique project, fake credentials, an internal network with no external
connectivity, and a HEAD-only storage stub. Only that test project's
containers/volumes are removed at the end:

```powershell
node scripts/docker-smoke.mjs
```

This verifies container wiring, not real S3 uploads, provider delivery, or
publishing. Run the existing application tests as well. Build contexts allow only
application source, migrations and package/build manifests; local secrets, logs,
host modules and Cloudflare deployment state are excluded.

References: [Compose profiles](https://docs.docker.com/compose/how-tos/profiles/)
and [startup order](https://docs.docker.com/compose/how-tos/startup-order/).

# Developer onboarding

**Coverage: LOCAL SETUP SUMMARY · Follow repository setup docs for current commands.**

## Orientation

1. Read the repository [README](../../README.md) and [Docker platform guide](../../server/docs/docker.md).
2. Review [platform architecture](02-system-architecture.md), [page inventory](reference/page-inventory.md) and the feature guide you will change.
3. Record `git status` before editing. This repository may already contain local user changes; preserve them.
4. Use only the relevant local `.env.example` as a template. Never copy actual environment values into docs, logs or commits.
5. Follow the backend and frontend package scripts for safe local development. Deployment workers may need separate processes.

## Repository map

| Path | Purpose |
|---|---|
| `client/app` | Next.js App Router pages and route handlers |
| `client/components` | Shared shell and product feature UI |
| `client/lib` | API client, domain types and browser-side transformations |
| `server/src/app.ts` | Express application, common middleware and route mounts |
| `server/src/application.ts` | Dependency and domain-service wiring |
| `server/src/routes` | HTTP route definitions |
| `server/src/validations` | Request schemas |
| `server/src/services` | Domain behavior and integrations |
| `server/src/db` and `server/drizzle` | Database client, schema and migration history |
| `server/src/jobs` and `server/src/workers` | Queue producers and worker processes |
| `server/cloudflare` | Cloudflare job runtime adapters |
| `docs/savoir-handbook` | This source-linked developer and partner handbook |

## Feature change workflow

```mermaid
flowchart TD
  Need[Understand requested behavior] --> Route[Find route and UI view]
  Route --> Contract[Trace request, validation, service and persistence]
  Contract --> Risk[Check tenant, auth, queue, provider and cost effects]
  Risk --> Change[Implement in scoped files]
  Change --> Verify[Run applicable authorized checks]
  Verify --> Docs[Update API, status, data and feature docs]
```

This is a recommended engineering workflow. Follow the project-level instructions for any task-specific test or deployment rules.

## Local verification

Use `server/package.json`, `client/package.json`, the Docker guide and feature tests to choose commands. Do not run migrations, production crawls, external provider calls or payment flows as a documentation check. A handbook change should be checked for valid Markdown links and Mermaid syntax; this edition has not yet been exhaustively link-checked.

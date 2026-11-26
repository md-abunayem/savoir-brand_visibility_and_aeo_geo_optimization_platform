# Database and storage

**Coverage: PARTIAL.** The schema and migrations are the authoritative sources; this guide does not yet enumerate every column, constraint, policy, and index.

## Persistence technology

The server declares PostgreSQL connectivity through `pg`, Drizzle ORM/schema tooling, and S3-compatible object storage configuration. See [database schema](../../server/src/db/schema.ts), [Drizzle migrations](../../server/drizzle), [database setup](../../server/src/db/index.ts), and [environment validation](../../server/src/config/env.ts). The repository README describes local PostgreSQL/Redis containers and a Neon-backed object-storage configuration; see [README](../../README.md) and [Docker guide](../../server/docs/docker.md).

## Tenant-aware data access

Tenant context is central to workspace-owned records. The server has dedicated tenant helpers and a restricted runtime query pool ([tenant.ts](../../server/src/db/tenant.ts), [tenant-query.ts](../../server/src/db/tenant-query.ts)). Services should establish owner/tenant scope before querying tenant data. The exact row-level policies and table coverage must be checked against migrations before claiming complete isolation; see [security](06-authentication-and-security.md).

## Data lineage map

```mermaid
flowchart LR
  Website[Public website response] --> Crawl[Technical crawler and extractors]
  Crawl --> Audit[Audit and finding records]
  Prompt[Configured prompt and engine] --> Collect[Monitoring collection]
  Collect --> Run[Run, answer, citation, evidence records]
  Run --> Analytics[Visibility, citation, competitor aggregates]
  Analytics --> UI[Workspace cards and tables]
  Upload[Customer source material] --> Content[Q&A, memory, briefs, studio drafts]
  Content --> Review[Approval and publishing state]
  Review --> Storage[(Postgres and object storage by feature)]
```

This is a conceptual lineage map; exact table names and joins differ by module. See [data lineage index](reference/data-lineage.md).

## Entity relationships

An ER diagram is intentionally deferred until all relevant `pgTable` declarations and foreign keys have been extracted and verified. Avoid treating similarly named `projectId` fields as database-enforced foreign keys without checking the actual schema. Start at `server/src/db/schema.ts`, then check migration history for policies and constraints that are absent from the current schema definition.

## Persistence rules for new work

1. Keep workspace records scoped to the authenticated tenant/project context.
2. Use the existing schema and migration conventions; a handbook update does not authorize schema changes.
3. Keep secrets out of persistent records unless the existing encrypted secret-storage service is used.
4. Document whether evidence is a raw capture, normalized value, derived metric, or external response.
5. State retention, deletion and cleanup behavior only after tracing the implementing job or SQL operation.

## Gaps

Table-by-table columns/types/indexes, full relation diagram, migration ownership, per-module tenant boundaries, cache-versus-database lineage, object retention and cleanup are not yet fully catalogued. See [documentation gaps](reference/documentation-gaps.md).

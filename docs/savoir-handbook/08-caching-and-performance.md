# Caching and performance

**Coverage: PARTIAL.** This page separates caching from persistent results and queue transport. Exact keys/TTLs are feature-specific and must be confirmed in the current service.

## Redis roles

The project uses ioredis/BullMQ infrastructure. Redis may serve queue transport and other short-lived coordination such as rate limits or OAuth state; dashboard caching is an optional service dependency. Do not assume a key written for one role is also used by another. See [infrastructure wiring](../../server/src/application.ts), [Redis observability](../../server/src/observability/redis.ts), [job connections](../../server/src/jobs/connection.ts), and [dashboard cache service](../../server/src/services/dashboard-cache.ts).

## Cache-aside behavior to document

```mermaid
flowchart TD
  Request[Authorized dashboard read] --> Key[Build tenant and query scoped key]
  Key --> Result{Cached summary available?}
  Result -->|Hit| Cached[Return cached summary]
  Result -->|Miss or error| Read[Read persisted summaries]

  Read --> Write[Write cache with TTL when available]
  Write --> Fresh[Return fresh summary]
```

Both a cache miss and a cache lookup failure continue through persisted summaries. This is the desired cache-aside model, not a guarantee that every diagrammed branch is implemented. Confirm each route/service before relying on the behavior.

## Cache safety review

Keys for tenant-owned results must include all dimensions that affect values and visibility: tenant/project, date window, filters, metric/analysis version and permission scope where applicable. Cache TTL, invalidation triggers, stale data policy and serialization must be recorded per cache. Avoid caching provider credentials, authorization decisions beyond their scope, or unbounded user-supplied keys.

## Performance analysis

Use the source and maintained reports under [docs/performance](../performance) to distinguish measured findings from hypotheses. A slow page may wait on API fan-out, DB aggregation, provider latency, queue freshness, rendering or network transfer. Do not claim a latency target has been met without a reproducible benchmark and its environment. The handbook has not rerun performance tests.

## Remaining work

Inventory every cache call site, exact key, TTL, invalidation, cache-failure behavior, stampede control, Redis deployment availability and relationship to BullMQ. Then map cacheable dashboard fields back to persisted records and frontend components. See [data lineage](reference/data-lineage.md).

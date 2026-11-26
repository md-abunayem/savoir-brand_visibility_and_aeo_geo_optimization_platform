# Stage 7B.4.1 validation

**The previously failing wrong-encoder case passes.** The new integration test uses the installed Google SDK with a mocked HTTP response, a restricted runtime connection and a fresh PostgreSQL 16 database with pgvector. A response carrying modelVersion=other and 768 finite nonzero values produces MEMORY_EMBEDDING_INVALID. A direct database query after the rejection returns zero brand_memory rows.

| Suite | Result |
|---|---|
| Full server unit suite | 514/514 across 73 files |
| PostgreSQL integration selection | 21/21 across memory-identity, meter-observations, meter-catalog, billing-fulfillment and weighted-cutover |
| Focused memory, Studio, provider and expense regressions | 36/36 in a separate focused run; included in the full unit suite |
| Server source/test typecheck, Cloudflare typecheck, ESLint | Passed |

## Case evidence

| Case | Observed result |
|---|---|
| Matching explicit encoder | A raw models/text-embedding-004 response survives identity validation. SQL stores the canonical returned model, and search finds the approved row. |
| Missing identity | The update succeeds against the pinned request contract. The returned-model column stays null. |
| Explicit disagreement | Wrong model on an otherwise valid write or query is rejected before persistence or similarity search. Contradictory envelope and embedding identity is rejected. |
| Invalid values or provider failure | Wrong length, all zero, NaN and infinity fail validation. Provider failure leaves existing data untouched; no fallback generation occurs. |
| Wrong task, revision or scope | Unit checks reject incompatible query/document binding and changed content/scope. Project authorization precedes generation. A foreign tenant in the integration fixture cannot search or trigger another provider call. |
| Repeated completed update | Same target and parsed revision retain the row and lineage. Mock transport call count stays constant. |
| Stale provider completion | Two overlapping edits use a controlled transport delay. The later committed facts survive; the stale edit returns MEMORY_REVISION_CONFLICT. |
| Unknown vector provenance | An older-style SQL edit clears lineage. The row disappears from cosine search and remains visible in approved fact reads. |
| Financial compatibility | Existing observation, billing fulfillment and weighted simulation suites passed. Catalog rollback tests exercised 0062 before reversing earlier migrations. |

## Reproduce locally

Run in the server package with its installed dependencies:

```text
npm test -- --maxWorkers 4
npm run typecheck
npm run typecheck:cloudflare
npm run lint
npm run test:integration -- --hookTimeout 180000 --testTimeout 120000 memory-identity meter-observations meter-catalog billing-fulfillment weighted-cutover
```

For the last command, point DATABASE_URL and DATABASE_APP_URL exclusively at a fresh disposable loopback pgvector PostgreSQL 16 instance. The test harness creates restricted roles and random databases. Both disposable containers used for the implementation and final verification were removed. All provider responses were mocked. These results cover repository behavior and local migration compatibility; deployment readiness and provider availability require separate evidence.

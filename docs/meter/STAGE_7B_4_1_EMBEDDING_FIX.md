# Stage 7B.4.1 · Memory embedding identity

The Stage 7B.4 probe supplied a different encoder and a plausible 768-element vector. MemoryService previously accepted the numbers, inserted them beside approved facts, and later ranked every approved vector in the project by cosine distance. Both document writes and queries used a hardcoded model name, but the stored row could not establish the origin of its coordinates.

## Request, response and storage contract

The only generation call is MemoryService.embed. Brand/product saves request RETRIEVAL_DOCUMENT; searchRelevantFacts requests RETRIEVAL_QUERY. Both use the Google Developer API, text-embedding-004, 768 dimensions and a 15-second timeout. The application performs no additional unit normalization. pgvector computes cosine distance with `<=>`. Migration 0044 created project indexes on (tenant_id, project_id); the repository defines no HNSW or IVFFlat index for these columns.

The installed @google/genai 3.0.0 declarations expose embeddings, sdkHttpResponse and optional metadata on EmbedContentResponse. They provide no guaranteed modelVersion. The Developer API response converter copies selected fields and can discard an undeclared envelope field. Each call therefore inspects a clone of its successful wire response after the existing Meter transport and also validates the SDK result. A conflicting model or modelVersion on the inspected envelope, metadata or embedding fails with MEMORY_EMBEDDING_INVALID. A matching explicit model is retained in canonical form. With missing identity the row records the pinned requested contract and a null returned model. The service also requires exactly one 768-element vector, finite in PostgreSQL single precision, with a nonzero stored component.

Migration 0062 adds four nullable columns to each existing memory table. embedding_space identifies the allowed provider/model/dimension/task-pair/metric contract. embedding_returned_model records optional provider evidence. embedding_revision hashes the serialized parsed document sent for encoding. embedding_write_id identifies one fresh write. The check constraint admits unknown provenance or the one supported space. Facts, vector and lineage are written together. Earlier rows retain null metadata. A trigger clears lineage when another update reuses the old write stamp, including writes from a pre-0062 application.

Project ownership is checked before sending content. The operation binds tenant, project, query/document role, space and revision to the result. Updates read the target in its tenant/project scope before dispatch. An identical completed revision on the same target reuses its row. A changed PostgreSQL row version during inference causes MEMORY_REVISION_CONFLICT and preserves the newer facts. Authoritative facts remain behind the existing forced RLS policies.

Both semantic search branches filter tenant, project, approval and embedding space. A CASE guard at each distance expression also excludes incompatible vectors regardless of planner predicate order. Product validity dates still apply. Studio combines semantic facts with mandatory approved brand rules. Independent fact checking reads approved brand rules and current product facts without vector ranking.

## Exact Stage 7B.4.1 paths

| Paths | Change |
|---|---|
| server/src/services/memory/embedding-identity.ts | Typed contract, content binding and returned-model validation |
| server/src/services/memory/memory.service.ts | Transport/SDK validation, scoped replay and stale-write handling, guarded retrieval |
| server/src/db/schema.ts | Drizzle memory columns |
| server/drizzle/0062_memory_embedding_identity.sql | Additive columns, constraints and invalidation triggers |
| server/drizzle/meta/_journal.json | Register 0062 after financial migration 0061 |
| server/drizzle/rollback/0062_memory_embedding_identity.sql | Disposable-only rollback, refusing to discard populated lineage |
| server/tests/memory.test.ts | Identity, value, binding and access assertions |
| server/tests/integration/memory-identity.test.ts | Actual SDK conversion with mocked fetch, restricted runtime and PostgreSQL |
| server/tests/integration/meter-catalog.test.ts | Reverse 0062 first in both existing migration rollback rehearsals |
| docs/meter/STAGE_7B_4_1_EMBEDDING_FIX.md | Implementation record |
| docs/meter/STAGE_7B_4_1_TEST_RESULTS.md | Validation evidence |
| docs/meter/STAGE_7B_4_1_REMAINING_GAPS.md | Rollout, migration and reconciliation boundaries |

Prior working-tree changes were preserved. Migration 0044 and settlement authority 0061 are untouched. The change introduces no charge, grant, entitlement, alternate encoder, rate or backfill. The existing private Gemini expense observer still sees the attempt, including a provider success subsequently rejected by memory validation. An unknown embedding price remains null.

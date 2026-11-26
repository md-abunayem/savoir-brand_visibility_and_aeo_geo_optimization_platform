# Data lineage (starter index)

**Coverage: PARTIAL.** The table names below should be added only after confirming the current Drizzle schema and migrations. This file maps domains and source families without pretending to be a complete database catalog.

## Main data paths

| User-visible data | Source/collection | Processing | Persistence and display |
|---|---|---|---|
| Technical Audit findings | Public website HTTP response, redirects and parsed HTML | crawler, extractors, site checks, rule engine, score aggregation | audit service writes audit/pages/issues; `TechnicalAudit` requests latest/history/pages/issues/export |
| Monitoring answers | prompt + selected configured engine | preflight, provider adapter, answer/citation/claim/entity processing | monitoring service/workers store runs and evidence; Answer Explorer and analytics read stored data |
| Visibility metrics | completed monitoring answer set | visibility aggregation/statistics | visibility service; dashboard component |
| Citation metrics | sources present in collected answer evidence | citation normalization, domain/page/gap/broken logic | citation service; Citation Intelligence |
| Competitor metrics | competitor candidates and collected answers/mentions/citations | competitor metrics and ranking logic | competitor services; Competitor Intelligence |
| Content gaps/briefs | crawled project content and prompt/citation/question evidence | clustering, scoring, gap identification, brief generation | content services; Content Intelligence |
| Generated content | approved brand/product memory and request brief | generation and fact-checking, validation, revision approval | studio/memory/approval services; object store may hold media |
| AI traffic | connected Analytics/Search Console observations | sync, source classification, aggregation | integration/traffic analytics services; Traffic page |

## Technical Audit path

```mermaid
flowchart TD
  Project[Selected project and site domain] --> Request[Audit request]
  Request --> Job[Audit status record and optional queued job]
  Job --> Pages[Crawled page response and extracted attributes]
  Pages --> Rules[Per-page and site-level checks]
  Rules --> Findings[Findings and recommendations]
  Rules --> Score[Category and overall scores]
  Pages --> Persist[(Audit, page and issue records)]
  Findings --> Persist
  Score --> Persist
  Persist --> UI[Latest, history, pages, issues and exports]
```

The diagram reflects the initial service trace; precise column names, relation constraints, evidence retention and cache invalidation still need review. See [Technical AEO Audit](../pages/technical-aeo-audit.md).

## Database review tasks

For every lineage row, connect UI field → response property → service transformation → SQL/select alias → table column → source collection. Record null/default behavior, update frequency, tenant/project keys, retention and migration constraints. Add ERDs from verified foreign keys only.

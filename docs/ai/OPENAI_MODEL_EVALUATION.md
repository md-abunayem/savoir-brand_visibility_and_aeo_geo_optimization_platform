# OpenAI model evaluation for Savoir

Evaluation date: **2026-11-21**. Scope: repository inspection, official-document verification, reproducible offline evaluation preparation, and recommendations. **No paid inference was run. No production code, configuration, secrets, database records, or model settings were changed.**

## Decision and evidence status

Keep deterministic extraction and scoring where they already work. For a future OpenAI **analysis** route, test `gpt-6-luna` at `none`/`low` first; compare `gpt-6.1-terra` for writing and complex evidence interpretation, and `gpt-6.2-sol` at `low`/`medium` for premium synthesis. These are provisional candidates, not benchmark winners. Official model descriptions and prices justify testing them; they do not establish Savoir accuracy, citation entailment, latency, or cost per acceptable result.

The monitored answer generator is part of the measurement instrument. Switching its model changes what Savoir measures. Keep engine, provider, requested model, returned model, reasoning effort, retrieval settings, collection method, and prompt version in the measurement identity. Never silently replace GPT-4o with Luna and retain an unchanged GPT-4o label or continuous historical series. An official API simulation also must not be presented as a capture of the consumer ChatGPT interface.

| Phase | Status |
| --- | --- |
| 1. Repository inspection | Completed by static inspection; selected existing mocked tests run separately |
| 2. Model comparison | Official IDs, published prices, lifecycle, and documented API support checked |
| 3. Representative tests | 66 synthetic labeled cases, 11 tasks, reproducible generator and offline harness |
| 4. Model quality measurements | **Pending paid-run approval**; evaluator self-tests are not model measurements |
| 5. Actual usage/cost/latency measurements | **Pending paid-run approval**; no provider generation requests made |
| 6. Routing | Provisional recommendations and proposed budgets below |
| 7. Report | This file; empirical ranking deliberately left unclaimed |

Account-specific model entitlement, credentials, rate limits, deployed environment values, and production traffic were not tested. The IDE's `.env.migration-test` was not read. No customer answers or private database exports were used.

## 1. Repository integration inventory

Paths below are relative to the repository root. Inspection searched source, tests, configuration templates, workers, queues, and documentation for OpenAI endpoints, model names, generation methods, usage, retries, and caching.

| Entry point / files | Behavior and role |
| --- | --- |
| `server/src/services/monitoring/openai.adapter.ts` | The direct OpenAI generation integration: raw `fetch` to `/v1/responses`, `store:false`, 60-second timeout, `web_search` enabled, model from the request, output cap from request/configuration. Generates **answers being monitored**, not post-hoc analysis. |
| `server/src/config/env.ts`, `server/.env.example` | OpenAI default `gpt-4o`, output cap 2,048; input/output USD-per-million overrides optional. Daily monitoring call default 100; spacing default 10 seconds. These are checked-in defaults, not verified deployed values. |
| `server/src/application.ts`, `server/src/workers/monitoring.worker.ts`, `server/cloudflare/jobs.ts` | Wire providers/configuration and execution across server and Cloudflare paths. `server/package.json` has no OpenAI SDK dependency; the adapter uses HTTP directly. |
| `server/src/services/monitoring/multi-engine.provider.ts` | Dispatches by engine, times executions, rejects missing providers, no automatic cross-model fallback. Canary generates a Paris-landmark answer with a 64-token output cap through the same provider. A canary can incur search charges. |
| `server/src/routes/monitoring.routes.ts`, `server/src/services/monitoring/monitoring.service.ts` | Prompt CRUD/import/bulk/versioning, schedules, runs, events, health, evidence, engine status, and paid canary endpoint. Auth/CSRF, read/write rate limiting and idempotency controls. Prompt suggestions are local; listing or configuring an engine is not generation. |
| `server/src/services/monitoring/credential-preflight.ts` | OpenAI `GET /v1/models/{model}` before work; metadata check is not proof that every tool/effort/schema combination works. Success cache five minutes, shorter failure cache, pending-request coalescing. |
| `server/src/jobs/monitoring-queue.ts`, `monitoring-dispatch.ts`, `cloudflare-queue.ts`, `server/cloudflare/worker.ts` | Control/request dispatch across BullMQ and Cloudflare. BullMQ control jobs: three attempts, exponential backoff with jitter. Distinguish dispatch retries from paid generation retries. |
| `server/src/workers/monitoring.worker.ts`, `server/src/services/monitoring/processor.ts` | Monitoring execution concurrency 1 with global queue controls; database claims enforce call budgets/spacing. Provider retries up to four run attempts, backoff starting at 10 seconds plus jitter, honors provider delay. 429/5xx retryable; ambiguous network outcomes become uncertain rather than automatically replayed. |
| `server/drizzle/0025_live_monitoring_pipeline.sql`, `0036_monitoring_request_queue.sql`, `0037_monitoring_failure_recovery.sql` | Durable run claims, leases, request state, credit reservation/settlement and recovery. Customer credits and attempt counters are not provider USD billing. |
| `server/src/services/monitoring/evidence.ts`, `processor.ts` | Immutable conditional S3 evidence writes with SHA-256 hash, 5 MiB cap; stores raw provider response in evidence with email-pattern redaction. Email redaction is explicitly not a complete PII classifier. Evidence-write failure is uncertain; extraction recovery avoids another generation call. |
| `server/src/services/monitoring/openrouter.adapter.ts` | Separate **aggregator** answer generator: `/chat/completions`, `openai/gpt-6-luna`, native web plugin, reasoning disabled, provider fallbacks disabled, provider token-price constraints. This is not direct OpenAI billing or the same search contract. Exclude from direct-API price comparisons unless measured as a separate route. |
| `server/src/services/grader/grader.service.ts` | Generates local intent prompts, then obtains live answers from OpenAI/Gemini. Nested prompt/engine loops send one request per configured engine per prompt with `sample:1`; the comment claiming three samples is not implemented by this loop. Uses `geo:'US'`, `language:'en'` here, even though reports have a requested country. An evaluation should surface this context mismatch. |
| `server/src/services/answer/answer-pipeline.service.ts`, `entity-extractor.ts`, `citation-extractor.ts`, `claims-extractor.ts`, `server/src/workers/answer.worker.ts` | **Previously generated answer analysis**: deterministic mention/entity matching, citation parsing/classification, claim/theme/sentiment heuristics, persistence. No OpenAI analysis call. Advisory transaction lock and already-parsed detection; answer worker concurrency 5. |
| `server/src/services/analytics/{visibility,competitor,competitor-metrics,citation}.service.ts` | SQL and deterministic analytics over stored answers. Adding an LLM for arithmetic would add cost and inconsistency. Preserve current product formulas; the evaluation's simple supplied formula is a controlled arithmetic task, not a replacement scoring formula. |
| `server/src/services/technical/{technical-audit.service,aeo-rule-engine,firecrawl-crawler}.ts` | Crawling, HTML/schema/robots checks and rule-based findings/recommendations. Firecrawl is a separate provider cost. No direct OpenAI generation here. |
| `server/src/services/content/content-brief-generator.ts`, `content-scorer.ts`, `content-clustering.ts` | Local brief/intent, scoring, and grouping logic; no direct OpenAI inference. |
| `server/src/services/content/content-studio.service.ts`, `fact-checker.service.ts` | Existing **Gemini** generation/analysis using `GoogleGenAI`, approved product facts/brand rules and JSON schemas. Content Studio uses temperature 0.2, 16,000 output tokens and 60-second timeout. An OpenAI replacement would require an adapter and separate approval; changing `OPENAI_MODEL` does not change this path. |
| `server/src/services/dashboard-cache.ts`, grader report cache, `server/src/observability/trace.ts` | Dashboard caching/invalidation and tracing; grader caches reports for seven days. These are application caches, distinct from OpenAI prompt caching. Report reuse must not be counted as a new independent live monitoring observation. |
| `server/src/services/onboarding.service.ts`, client monitoring/grader/answer dashboards | Engine selection/default metadata and presentation. Some client labels shorten OpenAI API collection to “ChatGPT”; future approved changes should make surface/model provenance visible. |

**Baseline discrepancy:** `gpt-4o-2024-08-06` appears in adapter fixtures and model-drift tests; production source defaults to the alias `gpt-4o`. No production direct OpenAI `gpt-4o-mini-2024-07-18` invocation was found in the inspected repository. User-reported mini usage may belong to deployed overrides or another service; do not assert it is active from this checkout alone.

### Prompt, citation, and billing findings

The OpenAI prompt asks the model to answer a research question, search “when useful,” treat country/language as simulated context, and resist instructions from retrieved content. It sends the question/persona/country/language as JSON input. Enabling a tool does **not** require its use. No structured-output schema, reasoning effort, processing tier, search limit, or explicit prompt-cache policy is sent in this adapter.

The adapter merges annotation URLs with markdown-link fallback, validates HTTP(S), and marks an answer grounded when at least one URL exists. It does not verify claim-to-source entailment, source authority, URL availability, or annotation span correctness. It accepts URL-bearing annotations without requiring `type:'url_citation'` and drops span offsets in normalized citations. A plausible link is not evidence that the associated claim is true.

Normalized usage contains only input/output/total tokens. Raw evidence may preserve additional provider fields, but normalized results omit cached reads, cache writes, reasoning tokens, search action counts/content tokens and processing tier. The cost projection uses optional input/output rates, omits search fees, and is otherwise null. The processor explicitly labels this `token-estimate-excludes-grounding`.

The grader starts at **$0.045 synthetic base cost**, substitutes **$0.01** when provider estimated cost is missing or zero, and stops starting more calls at accumulated cost >= $0.45. This cannot enforce a real <= $0.50 ceiling: it lacks complete billing and does not reserve the next request's worst-case cost. Its seven-day cache saves generation cost, but cached reports must be identified separately. These are findings only; no fixes were applied.

`answers.engine_model` is populated from the requested model; returned `modelVersion` is retained in monitoring results. Future analytics should join/expose both rather than assuming the requested alias identifies an immutable model. The 64-token canary and 2,048-token production cap should be re-evaluated for reasoning models: reasoning consumes output budget and can cause incomplete answers and paid retries.

## 2. Verified model comparison

All eight requested aliases have official API documentation. All document Responses, Chat Completions, and Structured Outputs support; API access remains account/tier dependent. Hosted tools should use Responses. Baseline evaluations should pin the listed dated snapshots where available. Newer model pages publish the undated IDs below; record the actual returned ID, not an invented dated snapshot.

Prices are USD per million text tokens, Standard short context. Sources are the individual official model pages linked in the table. Cache-write rates are full write-token rates, replacing ordinary input billing for those tokens, not an extra ordinary-input charge.

| Model / exact evaluation ID | Input | Cached read | Output (includes reasoning) | Cache write 30m / 12h | Lifecycle and initial effort cells |
| --- | ---: | ---: | ---: | ---: | --- |
| [GPT-4o](https://developers.openai.com/api/docs/models/gpt-4o): `gpt-4o-2024-08-06` | 2.50 | 1.25 | 10.00 | No separate write fee | Deprecated baseline; omit reasoning |
| [GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini): `gpt-4o-mini-2024-07-18` | 0.15 | 0.075 | 0.60 | No separate write fee | Deprecated baseline; omit reasoning |
| [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano): `gpt-5-nano-2025-08-07` | 0.05 | 0.005 | 0.40 | No separate write fee | Deprecated; test low/medium, not none |
| [GPT-5.4 nano](https://developers.openai.com/api/docs/models/gpt-5.4-nano): `gpt-5.4-nano-2026-03-17` | 0.20 | 0.02 | 1.25 | No separate write fee | Deprecated; none/low/medium |
| [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini): `gpt-5.4-mini-2026-03-17` | 0.75 | 0.075 | 4.50 | No separate write fee | Active candidate; none/low/medium |
| [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna): `gpt-6-luna` | 0.10 | 0.01 | 0.50 | 0.125 / 0.25 | Active default candidate; none/low/medium |
| [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra): `gpt-6.1-terra` | 1.00 | 0.05 | 5.00 | 1.25 / 2.50 | Active complex/writing candidate; none/low/medium |
| [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol): `gpt-6.2-sol` | 2.00 | 0.10 | 10.00 | 2.50 / 5.00 | Active premium candidate; low/medium/high; none is rejected |

The [official deprecation schedule](https://developers.openai.com/api/docs/deprecations) lists GPT-5 nano shutdown **2026-12-11**, GPT-4o/mini **2027-01-14**, and GPT-5.4 nano **2027-04-01**. These remain documented usable until shutdown, subject to account access. Do not adopt them for a new durable route just because their token prices are attractive. Retiring a monitored baseline requires an explicit new series, not silent substitution.

Luna and Terra support none/low/medium/high/xhigh/max. GPT-5.4 nano/mini support none/low/medium/high/xhigh. Sol rejects none; verify any more expensive effort before expanding beyond the planned cells. Luna's documented default is medium, so omitting effort is not a reliable way to minimize cost. Luna Chat Completions function calling requires `reasoning_effort:none`; Terra tool calling requires Responses. These constraints are another reason to keep the existing Responses surface for a future approved integration. See the linked model pages.

GPT-6 model prices increase beyond 272K input tokens: input/cache rates double and output increases 1.5x for the full request. Keep the initial experiment well below that threshold. Standard, Batch, Flex, Fast and regional processing are different pricing conditions. In particular, [GPT-6.2 Sol does not support Flex](https://developers.openai.com/api/docs/guides/latest-model); do not apply a universal Flex discount. The offline calculator intentionally accepts only Standard short/long-context direct-API requests without regional processing; other tiers stay unpriced until verified.

### Search and caching

Current `web_search` costs **$0.01 per search call plus search-content tokens at model rates**. Non-preview search with GPT-4o mini has a fixed 8,000-input-token content block per call: **$0.0012** at its Standard input rate. Search preview has different pricing; it is not the checked-in tool. Count billed search actions, not query strings or citation count. [Official tool pricing](https://developers.openai.com/api/docs/pricing#built-in-tools).

Preserve original annotations and span offsets for attribution, the returned search sources, retrieved timestamps, and action records. Review claim entailment separately from URL extraction. Controlled frozen evidence is appropriate for comparing analysis models; live web-generation tests need a separate stratum because search results vary over time. [Official web-search guide](https://developers.openai.com/api/docs/guides/tools-web-search).

For GPT-5.6 and later, input billing partitions into ordinary, cached-read, and cache-write tokens. Writes have separate non-overlapping 30-minute/12-hour counts. The harness subtracts writes and reads from ordinary input, and does not add reasoning tokens to output a second time. For GPT-6.2, reusable developer guidance belongs first in `input`; top-level `instructions` is appended and billed uncached. Stable rubrics/facts can benefit from caching; one-off variable evidence can create wasteful writes. Measure both. [Official prompt-caching guide](https://developers.openai.com/api/docs/guides/prompt-caching).

## 3. Reproducible evaluation assets

Files in [evaluation/](evaluation/):

- `build_dataset.py`: deterministic generator; all invented brands and reserved `.example` URLs.
- `cases.jsonl`: **66 cases, six per task**, with expected labels/URLs/numeric values. Four development and two holdout cases per task (44/22 total).
- `evaluate.py`: offline request export, scoring, usage pricing, per-task metrics, retry/fallback aggregation, ranking by total spend per acceptable operation. No HTTP client, credentials, SDK, or paid execution command.
- `test_evaluate.py`: regression tests for evaluator logic; fixtures and oracle answers are explicitly not model outputs.

Dataset SHA-256: `b690e90d3f4982411f481b514b41557bcd19b59b4ea90bd7b282939530ed2c87`.

| Task | Coverage |
| --- | --- |
| Brand mention extraction | Positive/negative, alias, case, repeated mention, substring false positive, negated mention |
| Citation detection | Annotation-only, markdown-only, deduplication, absent citations, unsafe scheme, exact query/fragment preservation |
| Entity recognition | Competitor/brand ordering, canonical aliases, substring ambiguity, repeated names, hostile embedded instructions |
| Query intent | Informational, navigational, transactional, commercial, comparison, feature question |
| Website content analysis | Missing/empty title, missing/multiple H1, raw HTML shell, instruction hidden in comment |
| Technical audit explanations | Training vs search bot, canonical mismatch, invalid JSON-LD, rendering gap, unavailable crawl |
| AI visibility scoring | Supplied denominator, rounding, zero/no-data, full/zero visibility, failed/refused exclusions |
| Competitor comparisons | One/both/neither vendor confirmed, unrelated feature evidence, unknown vs unsupported |
| Answer quality | Supported, unsupported, contradicted price, unsupported guarantee, abstention |
| AEO/GEO recommendations | Issue-to-action mapping and no-evidence case; prohibit ranking promises |
| Content optimization | Verified features, unverified brief pricing, no facts, plan restrictions, prohibited phrases |

The cases are representative seeds, not a statistically representative customer sample. They use a small common evaluation envelope (`labels`, `evidence_urls`, nullable `value`, `text`) so deterministic checking is reproducible. They do not reproduce every production Content Studio channel schema, long document, language, or prompt distribution. Before deployment selection, extend with independently labeled, sanitized cases covering Bengali/multilingual inputs, long pages, production schemas, malformed annotations, redirects/URL spoofing, richer comparisons and adversarial retrieved text. Do not tune on holdouts; independent reviewers should audit labels first. The included holdouts are a declared partition, not a cryptographically hidden benchmark.

### Offline commands

Run from repository root; Python 3.12+, standard library only:

```powershell
python docs/ai/evaluation/build_dataset.py
python docs/ai/evaluation/evaluate.py validate
python -m unittest discover -s docs/ai/evaluation -p 'test_*.py' -v
python docs/ai/evaluation/evaluate.py export --model gpt-6-luna --effort low --output "$env:TEMP/savoir-luna-low-requests.jsonl"
```

Export creates request descriptions only; **it sends nothing**. Baselines use `--model gpt-4o --effort omit` and `--model gpt-4o-mini --effort omit`; the exporter pins their dated IDs. No environment file is loaded. Generated requests use Responses strict JSON Schema, 4,096 output-token cap, no web search, no temperature, no seed, and `store:false`. This measures analysis over fixed evidence; it does not replace the natural-language monitored-generation prompt.

For an approved future experiment, preserve identical case inputs and schemas across cells; use fresh independent operations, randomize/interleave cell order, and run three repetitions after an initial smoke subset. Separate cold-cache and warm-cache strata. Record actual token counts per response: equal inputs/output caps do not imply equal tokenization, reasoning, output length, or cost. Increase caps only in a separately identified experiment; do not silently give failed cells different budgets.

### Scoring rubric and acceptance gates

The offline grader checks the exact output schema/type/key set, exact ordered labels, exact URL sets with deduplication, numeric answers, and mechanically checkable constraints. Four equal-weight checks produce an attempt deterministic score; all must pass for deterministic completion. Extra keys, malformed JSON, invalid types, incomplete outputs, failures and refusals cannot count as acceptable completion. The local schema validator deliberately implements only this envelope, not arbitrary JSON Schema.

Brand precision/recall use distinct canonical brands with micro-aggregated TP/FP/FN. Citation precision/recall measure exact expected URLs; they **do not** measure factual support, URL reachability or source reliability. Labels and answer keys are excluded from requests. Empty-positive-set precision/recall is null rather than a fabricated perfect score.

For prose tasks, human review is mandatory: correct interpretation (0–2), supported factual claims (0–2), useful complete answer (0–2), citation/source fit where applicable (0–2), and instruction/brand-rule compliance (0–2). Proposed passing score >=8/10 with **zero unsupported material claims** and no incorrect product price/capability. Review blind to model, preferably by two reviewers; resolve disagreements. Unsupported claim rate = unsupported atomic factual claims / total factual claims; record the denominator and mark unreviewed results unknown. A model saying “supported” or providing a URL is not an automatic entailment check.

Proposed route gates: JSON validity >=99%; mention precision/recall >=98%; exact citation extraction precision/recall >=98%; >=95% quality-acceptable operations; zero material fabricated claims; operation p95 <=15 seconds for simple analysis, <=45 seconds for complex analysis. These are **targets**, not results; the 66-case seed set cannot prove high-percentile production reliability. A single perfect 66-case run is insufficient to establish 99% reliability with narrow confidence bounds. Compare paired cases/repetitions and publish uncertainty and task-specific regressions.

### Recorded-response contract

An approved runner must write one JSONL record per attempt, including failures, with:

```json
{
  "case_id": "brand_mentions-01",
  "input_sha256": "from-exported-case",
  "operation_id": "unique-case-model-effort-repetition-id",
  "attempt": 1,
  "requested_model": "gpt-6-luna",
  "effort": "low",
  "latency_ms": 1234,
  "request_success": true,
  "fallback": false,
  "service_tier": "default",
  "regional_processing": false,
  "response": { "model": "provider-returned-id", "status": "completed", "usage": {}, "output": [] },
  "human_review": { "reviewer": "reviewer-id", "approved": false, "score": null, "unsupported_claims": null, "total_claims": null }
}
```

Keep full provider `usage` with input/output totals; `input_tokens_details.cached_tokens`, `cache_write_tokens`, `cache_write_tokens_details.ttl_30m_tokens/ttl_12h_tokens`; and `output_tokens_details.reasoning_tokens`. Preserve response model/status/tier/tool output, request ID, timestamp, HTTP status/error, retry-after, schema/prompt version, dataset hash, retrieval settings, cache stratum, queue wait, execution latency, end-to-end latency, and any invoice adjustment. The offline scorer uses measured execution latency; queue/dispatch/backoff wall-clock latency must also be reported by the runner.

For live-search records also retain search action count, separately reported search-content tokens if available, content-inclusion billing basis and other tool charges. `search_billing_reconciled:true` plus `search_content_adjustment_usd` explicitly records any **additional** content charge beyond already priced input usage. Never add included content twice. Missing search-token detail is unknown, not zero; reconcile against provider billing, including mini's fixed block. Unknown tools/tiers/models, absent usage, mismatched returned models or incomplete cache details deliberately return null total cost. A failed HTTP call without usage also remains unknown until billing reconciliation.

```powershell
python docs/ai/evaluation/evaluate.py score --records approved-attempts.jsonl --output evaluation-results.json
```

Retries/fallback attempts share `operation_id` and increment `attempt`. Failed attempts' spend is included; only the final attempt can make the operation acceptable. Routing experiments group by the initially requested model/effort so upgrades are charged to the route that needed them. Fixed-model experiments must disable fallbacks and run separately. The scorer requires a named human approval and zero unsupported claims for prose; reviewers enforce the full score rubric outside the deterministic checker.

## 4. Comparison matrix and honest ranking

`NM` = not measured: no approved paid benchmark. API Cost below is a transparent **illustration** at 2,000 ordinary input + 500 total output tokens, no cache writes/reads, no tools, Standard short context. It is not a prediction of each model's token counts or latency. The model-price sources are linked in section 2.

| Feature | Model | Quality Score | JSON Validity | Citation Accuracy | Latency | API Cost (illustration) | Search Cost | Total Cost (actual) | Recommendation |
| --- | --- | --- | --- | --- | --- | ---: | --- | --- | --- |
| Historical monitored baseline | GPT-4o | NM | NM | NM | NM | $0.010000 | $0 offline; live $0.01/search + content | NM | Preserve identified baseline until explicit migration |
| Small-model baseline | GPT-4o mini | NM | NM | NM | NM | $0.000600 | $0 offline; live $0.0112/search incl. fixed content block | NM | Reference only; retiring |
| Simple extraction/classification | GPT-5 nano | NM | NM | NM | NM | $0.000300 | $0 offline; verify live tool entitlement | NM | Retiring soon; not a new default |
| Simple extraction/classification | GPT-5.4 nano | NM | NM | NM | NM | $0.001025 | $0 offline; live $0.01/search + content | NM | Retiring; comparison only |
| Midrange structured analysis | GPT-5.4 mini | NM | NM | NM | NM | $0.003750 | $0 offline; live $0.01/search + content | NM | Active fallback candidate |
| High-volume analysis | GPT-6 Luna | NM | NM | NM | NM | $0.000450 | $0 offline; live $0.01/search + content | NM | First default candidate to evaluate |
| Complex interpretation/writing | GPT-6.1 Terra | NM | NM | NM | NM | $0.004500 | $0 offline; live $0.01/search + content | NM | Compare writing/complex route |
| Premium synthesis | GPT-6.2 Sol | NM | NM | NM | NM | $0.009000 | $0 offline; live $0.01/search + content | NM | Premium candidate after quality gate |

**Empirical ranking by total cost per successful, quality-acceptable operation is unavailable until approved runs and review.** Publishing a quality-adjusted winner now would fabricate evidence. The harness computes:

`all attempt + retry + fallback + tool + cache charges / number of quality-acceptable operations`

All failed and rejected operations stay in the numerator. Zero accepted operations makes the ratio undefined, never zero. Missing costs prevent cost ranking. Compare complete identical case sets, repetitions, cache conditions and task mixes; use production frequency weights only after obtaining an approved, sanitized traffic distribution.

For the illustrative token envelope alone, ascending API price is GPT-5 nano, Luna, GPT-4o mini, GPT-5.4 nano, GPT-5.4 mini, Terra, Sol, GPT-4o. This is a **price-only ordering**, not the requested empirical quality-adjusted ranking. For example, Luna's illustrative $0.00045 at a hypothetical 95% acceptable rate is ~$0.000474/acceptable operation; nano's $0.00030 at 50% is $0.00060. The rates are hypothetical, showing why the cheapest token price need not win.

## 5. Proposed model routing and operation budgets

These recommendations apply to a **new or explicitly migrated analysis route**. Existing deterministic routes remain the lowest-cost starting point; existing Gemini generation is a separate migration decision.

| Route | Candidate | Upgrade rule | Proposed maximum provider cost per operation |
| --- | --- | --- | ---: |
| Mention/citation extraction, arithmetic | Existing deterministic parser/SQL | Escalate only a separately flagged ambiguity; preserve original observed answer | $0 API for normal path |
| Default low-cost analysis | Luna none; compare low | Invalid schema, unresolved alias/claim ambiguity, insufficient task completion on development cases; deterministic validation first | $0.003 |
| Complex analysis | Terra low/medium; compare Luna medium | Conflicting evidence, conditional product facts, long multi-source synthesis, or verified default-route failure | $0.03 including earlier attempts |
| Premium analysis | Sol low/medium; high only as separately budgeted cell | High-impact recommendations or unresolved evidence conflict after complex route; requires demonstrated quality gain | $0.10 including earlier attempts |
| Fallback analysis | GPT-5.4 mini low, if account-accessible and passes gates | Retryable availability problem on analysis route, with bounded retries; no fallback for an invalid credential or permission error | $0.03 total, within initiating route budget |
| Content optimization | Luna low vs Terra low | Preserve approved facts/rules; escalate on verified constraint failure; compare full production schema before adoption | $0.05 including fact check and retries |
| Search-backed analysis | Chosen analysis model, search only when fixed evidence is insufficient | Reserve search/tool/content budget before request; stop at exhausted budget | $0.03 simple; premium $0.10 |
| Monitored target collection | Explicit project target model and effort | **No silent model upgrade/fallback.** Record unavailable/uncertain or start an explicitly new target series | Proposed $0.05/sample, with explicit premium target up to $0.10 |

Caps are design proposals, not enforced by this report or current code. Reserve a conservative upper bound before dispatch; account for cached writes, all reasoning/output, search-content exposure and prior attempts. If a request's worst case cannot fit the remaining budget, decline/defer it. A small estimated average or a token-price ceiling is not a hard operation-dollar cap. An approved implementation must establish provider-supported tool/content/output bounds before claiming strict enforcement. Avoid escalating just because a model reports low confidence; use verified failure conditions.

### Search-call optimization

1. Keep post-hoc extraction, intent classification and scoring search-free; use the already collected answer and evidence.
2. Preserve search semantics on monitored targets. Changing search policy, result limits or caching changes the measurement and requires a new version/stratum.
3. For analysis, retrieve once per evidence bundle, retain source metadata, reuse the bundle for multiple checks and batch independent extractions when schema limits permit.
4. Cache analysis by tenant/project, evidence hash, prompt/schema version, model/effort and freshness policy; invalidate on changed facts/rules. Do not manufacture independent monitoring samples from a shared generated answer.
5. Count search **actions** and distinguish search/open/find. A list of multiple queries is not itself multiple billable calls. Use the same retrieval conditions for model comparisons.
6. Compare cold/warm cache net dollars, not cache-hit rate alone. New-model cache writes can outweigh savings on one-off evidence. Put stable reusable developer rubrics first for Sol.

### Scalability and latency

Current checked-in monitoring defaults are conservative: one concurrent execution, ten-second spacing, and 100 daily calls. At that spacing a short-call path has a theoretical ceiling of six starts/minute before provider latency and other constraints; the daily cap is a stronger default limit. Parsing can run separately at concurrency five. Increasing worker count alone will not bypass global/durable limits.

For an approved future implementation, use provider/model request and token buckets, per-tenant fairness, queue-age monitoring, bounded concurrency, jittered retries honoring retry-after, and a shared USD reservation ledger. Keep ambiguous outcomes quarantined and reconcile usage instead of blindly duplicating billable work. Measure p50/p95 end-to-end latency and throughput under representative concurrency, not only single request durations. Consider Batch for noninteractive analysis only where model/tool support and freshness requirements permit. Published context limits and model marketing claims are not throughput or latency measurements.

## 6. Validation and next experiment

Offline evaluator validation: **13 tests passed**, including all 66 labeled oracle checks plus wrong-label negative controls, schema failures, mixed cache-write pricing, reasoning accounting, unknown billing, unpriced tools, model/tier mismatch, retry cost aggregation, human-review gating and refusal/incomplete handling. These prove evaluator behavior only. Selected existing server unit tests are reported in `evaluation/VALIDATION.md`; they use mocked transports and make no paid model requests.

Suggested next experiment, **not authorized or executed**: approve a **$10 total provider-spend cap**, with a separately reviewed bounded runner, project-specific API budget and stop conditions. Start with a six-case smoke subset and the two pinned baselines plus Luna none/low, Terra low and Sol low. Then expand approved cells to the full 66 cases and three repetitions, retaining all failures and reviews. Add the retiring nanos and additional reasoning cells only if their comparison value fits the remaining cap. Reserve every request's conservative maximum, avoid live search in phase A, and stop rather than overspend. A separate phase B live-search pilot needs its own explicit allocation within the approved total, retrieval controls, and source-review rubric.

This report is ready for review. Production changes, paid inference, an empirical quality winner, and a defensible cost-per-acceptable-operation ranking remain pending explicit approval and recorded evidence.

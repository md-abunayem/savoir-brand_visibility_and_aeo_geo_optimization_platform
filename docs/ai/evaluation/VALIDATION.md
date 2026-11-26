# Offline validation

Date: 2026-11-21. No paid model requests, customer data, credentials or production configuration were used.

| Check | Result |
| --- | --- |
| Dataset generation and validation | 66 unique cases, 11 tasks, 44 development / 22 holdout |
| Evaluator unit tests | 13 passed; synthetic fixture responses only |
| Existing server tests: `openai-adapter`, `monitoring`, `monitoring-queue`, `claims-extractor`, `multi-engine` | 5 files, 27 tests passed |
| Existing server tests: `entity-extractor`, `citation-extractor`, `content-studio`, `fact-checker` | 4 files, 69 tests passed |

Commands from repository root:

```powershell
python docs/ai/evaluation/build_dataset.py
python docs/ai/evaluation/evaluate.py validate
python -m unittest discover -s docs/ai/evaluation -p 'test_*.py' -v
```

Existing server unit tests, run from `server/` with the already installed local Vitest:

```powershell
node node_modules/vitest/vitest.mjs run tests/openai-adapter.test.ts tests/monitoring.test.ts tests/monitoring-queue.test.ts tests/claims-extractor.test.ts tests/multi-engine.test.ts
node node_modules/vitest/vitest.mjs run tests/entity-extractor.test.ts tests/citation-extractor.test.ts tests/content-studio.test.ts tests/fact-checker.test.ts
```

These are regression checks of existing parsers/adapters and the new offline evaluator. They do not establish API model quality, live URL accuracy, search entailment, real API cost, or latency. Integration tests requiring a database/Redis were not run. No model benchmark result or successful-operation cost ranking has been invented.

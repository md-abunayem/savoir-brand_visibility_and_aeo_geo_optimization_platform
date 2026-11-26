# Stage 7B.1 stabilization

**Stage 7B.2 can begin as a separately authorized engineering stage.** Both PostgreSQL regressions and both browser regressions cleared. The full local integration run included legacy billing fulfillment, shadow accounting, tenant isolation, sandbox Stripe, and the disposable weighted-credit simulation. These results cover the local fixtures. Hosted capacity, live tariffs and commercial approval remain separate release gates.

## Validation results

| Check | Stage 7A evidence | Stage 7B.1 result |
| --- | --- | --- |
| Monitoring and PostgreSQL | First selected run passed 58/61. Provisioning passed on retry. Quota pause and bounded preflight remained red. | All 30 integration files passed in one run, including both monitoring assertions and the new customer-projection regression. Vitest recorded a common run timestamp and zero failed files. |
| Weighted simulation | Passed in a disposable database. | The full run passed `tests/integration/weighted-cutover.test.ts` alongside the legacy fulfillment and sandbox payment suites. |
| Browser | 19/21 across three specs. | 21/21 across monitoring controls, customer Meter and admin Meter plans in the combined run. |
| Units | Server 509/509 and client 48/48. | Server 509/509 and client 48/48. |
| Static validation | Server, client, Cloudflare and ESLint passed. | Server source/test, Cloudflare and client typechecks passed. Server and client ESLint passed. The initial server typecheck caught a result-row type mismatch during the fix. The corrected projection passed. |

**Reproduction.** From the server and client package directories run their unit, lint and typecheck scripts. From the server also run `npm run typecheck:cloudflare`. Configure loopback PostgreSQL 16 with pgvector, Redis 7 and S3-compatible storage with a dedicated test bucket. Point the integration runner's database, cache and object-storage settings at those fixtures. In a fresh disposable Postgres cluster, apply the repository migrations to its empty template database before running `npm run test:integration -- --hookTimeout 180000 --testTimeout 120000`. This lets suite-created databases clone the migrated schema. Run the three named Playwright specs together against the client with fixture API routes.

**Warnings and limits.** Initial integration attempts lacked complete service fixtures or timed out during database setup. The completed run used all three local services and a migrated synthetic database template. The file-level Vitest results establish the 30-suite result; an individual PostgreSQL assertion total was not retained. Playwright reported a slow spec and console color warnings. Wrangler could not write its local development log under the sandbox. The browser cases completed. The disposable containers were stopped after validation. The index remained empty and Git listed 219 changed or untracked paths at close, including the new report.

## Changes and root causes

| Regression | Cause in the reviewed checkout | Stage 7B.1 change |
| --- | --- | --- |
| Quota pause and bounded preflight | Both SQL and the worker stored a structured failure. The customer result projection discarded the entire failure object. | List and detail now build a typed failure DTO with a public code, canonical diagnostic message/category, validated provider, retry state, HTTP status and attempt counts. Unknown codes fall back to a generic public code. |
| Google AI Mode control | The conditional help text lived inside the label and became part of the computed name. | Explicitly associate the label with the select and attach the conditional help via `aria-describedby`. The browser test asserts both the exact name and description. |
| Project pagination | The test selected a retired combobox after paging. The active project switcher opens a menu of buttons. | Open the current project's button, choose Project 2, verify the switcher names the selected project and verify the empty data state. |

### Security and financial compatibility

The service previously returned the evidence storage key and spread the entire run row, including worker lease metadata, into the customer DTO. Owner detail and evidence now share one project-scoped read. Only the internal evidence reader uses the storage key, after checking its tenant/project/run prefix. Customer output includes the answer, normalized evidence hash and permitted metadata. Arbitrary provider messages, private attempt IDs, storage paths, raw responses and vendor costs are omitted. Nested usage, citations and failure fields use explicit schemas. The regression fixture injects a private sentinel, verifies its absence at list/detail, and verifies the original stored evidence retains it.

This is a read-projection and accessibility change. It adds no financial command or migration. Reservation/finish SQL, live Stripe fulfillment, sandbox ledger, subscription mapping, public catalog filtering, pricing arithmetic, provider dispatch and observation persistence are outside the diff. The Stage 7B.2 evidence-hash predicate remains a separate change.

### Exact Stage 7B.1 paths

- `server/src/services/monitoring/monitoring.service.ts` — customer projection and private evidence lookup.
- `server/tests/integration/monitoring.test.ts` — private evidence integrity and authorized projection assertions.
- `client/components/monitoring-controls.tsx` — engine label and description.
- `client/tests/browser/monitoring-controls.spec.ts` — engine semantics and intended project-switch interaction.
- `docs/meter/STAGE_7B_1_STABILIZATION_REPORT.md` — verification and manifest.

### Existing integration boundaries reviewed

The final SHA-256 fingerprints of the four edited code/test files, in the path order above, are:

```text
653d8f9146d265fb5c63dcb961928243cc45830b03901ece841e113ea7bb2160
affbc99c5a688e6c9f3e3f398d155bdbd2452d77ed0fed9a4ed2cdb61c131a47
7d660a00b8bcee1f0c3fa6aee4cd88a409f4c9da61c849352829f902cc47b578
a9073fcd1192e60ef6172b3eeebe93296f1b65e3a630c039ac3f3fc0cd47ed53
```

| Logical area | Source and intended ownership |
| --- | --- |
| Stage 1 · 0056 | Development seed, private catalog tables and operator list. SQL constraints keep versions draft, invisible, unmapped and charging disabled. |
| Stage 2 · 0057 | Meter catalog editor, immutable decisions, effective rate cards and fixed-precision simulator. Editor/Finance approval and cost completeness are independent of customer publication. |
| Stage 3 · 0058 | Provider adapters, monitoring processor, shadow attempt/outbox and cost projection. Retry and invoice evidence belong to the private accounting path. |
| Stage 4 · 0059 | Published-only public projection, owner usage/export and pre-run quote. This task changes the monitoring read DTO; quote inputs, balance queries and reservation arithmetic are independent. |
| Stage 5 · 0060 | Dedicated test ingress, sandbox merchant mappings and reconciliation ledger. Live payment fulfillment remains in the existing billing service and 0039 SQL. |
| Stage 6 / 7A | Design documents and disposable SQL/test overlay. No journal entry installs the weighted fixture. |

## Reproducible working-tree manifest

Branch `main` tracked `origin/main`. HEAD was `8c4d2604b8d2febb351f09d6c8166090106fde84`. At entry Git reported 78 modified tracked files and 140 individual untracked files. The index had no staged changes. HEAD alone omits all five Meter migrations. No commit, index update or environment-file edit was part of stabilization.

**Ownership and isolation.** The inventory below is the pre-edit baseline. All entries were already present and are treated as prior workspace work. Meter migrations, pricing/catalog, provider observations, customer pricing/usage, and Stripe sandbox components correspond to the Stage 1–5 reports. Stage 6/7A design and simulation, implementation-kit inputs and pricing research are earlier artifacts. Landing/auth, grader UX, handbook, screenshots and other application changes are pre-existing or mixed. Git cannot identify the human author of an unstaged hunk. Attribution for this task is limited to the four code/test paths and report above; those four files also contain earlier work. Keep all other paths out of any stabilization-only staging operation.

Each entry gives the porcelain status, path and SHA-256 of the original on-disk bytes. This includes forward/rollback 0056–0060 and `drizzle/meta/_journal.json`. The .env example entries are prior templates tracked in Git; no contents or environment values are included. Reproduce with `git status --porcelain=v1 -uall` and `Get-FileHash -Algorithm SHA256 -LiteralPath <path>` from the same revision and working-tree bytes. Line-ending conversion changes a byte hash. Existing untracked files must be supplied separately to recreate the checkout; hashes verify copies.

<details>
<summary>Pre-edit inventory, including migration fingerprints</summary>

```text
 M client/app/content/studio/studio.tsx 8f97781862c8252d6b1f96c57f849bab5716b433327f42ca6f4757c26b8e83ec
 M client/app/globals.css 206f50486667c771f0555dffd3e9923d2277f65c9b07568c1600594557c3c283
 M client/app/grader/[shareToken]/page.tsx 340189731dad0b7dafb62554780ecf019fa174c576c16e380e3ef8909115a1ef
 M client/app/grader/page.tsx 73bac59c2c0e48079855cca2cc0f295c8867cdd00ef85fc6373f38a55f46f5ea
 M client/app/landing.css e4b7e0d94ceb6d9f9909d0ebcdc4ce4ab6083dffee11a8c738a79f768e65d8f2
 M client/app/login/page.tsx 0bf58cacca31135bcc31481d53628c0c6461993f27939d687e5cce96a0122496
 M client/components/auth-layout.module.css 1ec6ad1c0eff847731d551560ed57401de81c05f2eb4b8a61b04cffb464a9d0c
 M client/components/auth-layout.tsx c71623856ba30c9b481c0fb85c6edab5c7029f9efb62abe84e1763ddadae94f1
 M client/components/billing-dashboard.tsx 593efe896ce01c1f3450bb06437b128e2007d6e5dfb087521e4cdf1ee5aff5dc
 M client/components/google-button.tsx 3e51e191285de48d6f818ffe54565c965944ac9d8f2f0509a0fb72c42f1ae8b3
 M client/components/grader-email-modal.tsx d693162f1ba443fd6d85f2bf5882178ef2548fb3bec30f054af98887448323e7
 M client/components/grader-report.tsx 99fd1606e0798f744dfd9132fe27b1b575302ebb0222a96ff4d343dd5e11f320
 M client/components/landing.tsx e428184cffbe8646a297eb4fcbf565f9110e8af7d11b85b2a327397489bbf5e5
 M client/components/monitoring-controls.tsx 31b1424bd354394f7320f31bf033ce3821006ee27d129d8d030c6906b52ccd09
 M client/components/operator-dashboard.tsx 70aa2f390bb85f25b495a099c0fc5f121593b0a073c9868d261315b33dc74ab4
 M client/components/overview-dashboard.tsx c69f88e819464a6ec837e1d87a8ee41950dcf9a0bc97132d8f8fa142a277f0d9
 M client/components/owner-admin.tsx de8af37f07667cd9896d604821c8bb724c20dd2905a5b69697e6b9734937aa0c
 M client/components/project-portal.tsx 8a5f5c881e5e38359582acdcceb768aa504f9736799490a625b656a743dafb18
 M client/components/signup-form.tsx 97af540cd0ad8a3fa907d9733d78ac65b9ac22db334d16c30c7b2b2ad02528c7
 M client/components/technical-audit.tsx 4ad1b0a66fe7040162d7f215283971b8b88a389e0de5e7f6467417417c02f603
 M client/components/workspace.tsx a4bc9901ee5032fb5f320fbdea2e4471316f22e4cf07a2eb189233358b6f7a6d
 M client/lib/provider-status.ts 6f17f476b10ce721b5d7c81879f930b86703b23db6e809e93ef3ad59c9667e5e
 M client/lib/types.ts 33b6090f689425f5f50aaf7eab6cf38b918a058e8175bd991813e94f4fcc8658
 M client/tests/browser/monitoring-controls.spec.ts 2a7be5d7f8984e89cb21b4445fd848c0d689a2e93b6ce131d6a65be1f8b09117
 M client/tests/browser/project-portal.spec.ts 3cda825bff04b92d974db18bbef4e6b793d574c1330dda833bc3862d6b762a5d
 M client/tests/provider-status.test.ts 1554584009c94d16477d6dffb1f06c67f8f2458f6d9feae0b72ea6de3de21fee
 M server/.env.docker.example 45339858a87dac9eaa313b6d828a6ab9cb3274d690df8a473e3ffb8699c83b57
 M server/.env.example 8a46be612ca672f86baf5a220e52598155015c56259b9740687aa142dd5c8694
 M server/cloudflare/jobs.ts 2e08e4fbe8a1cae5e17c491b2512d2a0a7b45d74fa62918a61e7457aea9dc6e1
 M server/cloudflare/runtime.ts 94d74fa2541b6c93591816ce7436f2ee7e90521be4018151ad63156e756bbd17
 M server/docs/docker.md 25300a922e9b9a217f735ea17d11fa9c0a3dd171b6a8253dbbb6fba45819095e
 M server/drizzle/meta/_journal.json a0489abf838372d3f4aa7af0a0721d3b95065388dba8280f9d9ae08cc01254f1
 M server/package.json 5957135f47581e5a9d4fb12a82517552af2af143f98a12b1d3309f92c5572c69
 M server/src/app.ts 7fc855df7d3248895038951e859a9b367f798ec21b9d7a47e9cc7a89d6ecae62
 M server/src/application.ts 08b10487019cbebe872ed3ddee54426782d1ac994e18b2b51cd84e276e9b2842
 M server/src/config/billing-openapi.ts 348f8734880e1c24bdd43eb356b599ca77665288111e5b0d6158932d94322dfb
 M server/src/config/env.ts f68c81569769de442e004ed232396324c6e3eb2ac20041e9f0e95d7bbcec3ef9
 M server/src/config/grader-openapi.ts 40f53e028cbd54a2c696e40a8a6cf5b02afa3befcde7c4a2e7909a2c11ad06bf
 M server/src/config/operator-openapi.ts b07809ecae08d75d93393e64604caec3710d8fc0622b2c27c8bbedd71f058ae8
 M server/src/db/schema.ts fef28727ea01a01225776b1ae5575886f8de8aa5183fd882019f92d0d08d02b3
 M server/src/jobs/technical-audit-queue.ts 37ce025dde94a746d92d5adb3f154bcb389b5b2c04b930cc47b2c3e372407378
 M server/src/routes/billing.routes.ts 6e5c9eea24b3a6d443f2a5696daef82284bd64ea34fc359686d586d6fa1ddb14
 M server/src/routes/grader.routes.ts 18b7546f52f6b6bc204132d8524b259293e08c3863b2c941aa60508477ffbc40
 M server/src/routes/operator.routes.ts eeb242a3c32bbbc6920b0f1a973c63ef6c92579bed3aac4b1d25139d74dbc9d7
 M server/src/services/admin/operator.service.ts 066674b812d0e5e211c9a485ae5451cf06625f5e40ae5ebf675ad9d4a7338f27
 M server/src/services/answer/answer-pipeline.service.ts 323a3a6fe668cbf72d2b5ad890ee22ee59154c29c0de3f693c502d6a4717eda4
 M server/src/services/billing/billing-event.ts 54c0e31f2ffba80013136520f65e1fabad8ca49c3e32668f4ff055557f777abd
 M server/src/services/billing/billing.service.ts 47dadc33506266a1da9ba81ec46b4a2d9ece8d8a427d10e728ed9220392b1705
 M server/src/services/content/content-studio.service.ts 55e4404f3c859b6ee51e5286c36f84ab9ae7ee30a3ddb0f0a98df2b1bceac88d
 M server/src/services/content/fact-checker.service.ts d8a0126f9e6649a9fe57e7988d12d9ffe6b79270261db417a3eaf4682612e281
 M server/src/services/grader/grader.service.ts 0f172b97481b229bb9cecaabf0edf79ac45d344dd92105c57c4dd865f7a857c5
 M server/src/services/intelligence/qa-classifier.service.ts 3355672108e1d13d2fd3447ef2affcab1c662af1f3dea41a09651c71facf0544
 M server/src/services/intelligence/qa.service.ts efb143cfb0076e596d4e3287540c9020156d5666faf2d7866c1001db6b3d0e4c
 M server/src/services/memory/memory.service.ts 0bc670272eacb4173e14ce25eefaa664e1586c7000ccb5c5fc59f55ec4dc0589
 M server/src/services/monitoring/credential-preflight.ts 69365c18b25d9a3d2d69bd29f056bbbf8ea6a0011095efc8c3b5360cd4b5cefd
 M server/src/services/monitoring/gemini.adapter.ts 3882618cefa9740bc65e75d1418c95ec14292bdb759313b25dcda9e4da65f653
 M server/src/services/monitoring/monitoring.service.ts 087cc3851799989373d65efbf7f4e0a54da4665521b8b9781e18fcb561174d77
 M server/src/services/monitoring/openai.adapter.ts f79f5a770cd1f7001d0680232e8920a4c7f96e61878c8f794d13a2d81f82403e
 M server/src/services/monitoring/openrouter.adapter.ts 32d7d4fc46e9d4b93ca85d8d7030f9e6e48400b851b555b9d8b71f27e9d565cb
 M server/src/services/monitoring/processor.ts 930ecb5e36d09d3e61d24d17cd699f5e65ef4161bcb897cc4cc6fc7393ea38a0
 M server/src/services/monitoring/provider-errors.ts 47a2eff7a3759fe2776322db7cb0145dadc943fb5b3e6354d5233a465664c084
 M server/src/services/monitoring/serp.adapter.ts d074c4e5d4ef213a85fa8689f9e70fc22c2ac327b3ff405f73905a2afab891bc
 M server/src/services/monitoring/types.ts 079a5e2f37998cbb1f29cdfd107196e1ef0d77c57a6a9cfda869b02faa2f0c7e
 M server/src/services/onboarding.service.ts f6a24a598575e3bcad636b2bd09dde01d9366872e3f0a7e53a61bf2b1c201c34
 M server/src/services/publishing/approval.service.ts f0ef69727bfb0cbdb704885b3f1247fcde7e99e17bbe5c1abe8bd9bb04983c25
 M server/src/services/technical/firecrawl-crawler.ts e59f042db15c7a9928a170c7607a73f7c164c8e24ff42203788f7c74f23bda7e
 M server/src/services/technical/technical-audit.service.ts 5e266b48cf0d186a971517d7c0e535225efc4b4dceec9b6e01fc946b5dd5c384
 M server/src/validations/grader.validation.ts 209ce282ce041fe0ff36229f424d05e4402942e0248c8b213a3aa219cf8ca2af
 M server/src/validations/qa.validation.ts 13864d2ab29aea7cc2319131a01f3d1a7de0a9714788ecef373b2d03af9c76cd
 M server/src/workers/monitoring.worker.ts 801861a0278bd6a2b16f6ff01f5990f4ddb95385d04f8ffd3a4a9a7181b65caa
 M server/src/workers/technical-audit.worker.ts ae37b7d8e8a57c143cb0407fdb39bdf8267e7aced2d8495306321154dd3093c5
 M server/tests/billing-and-admin.test.ts 5fcf040c75631747d9142c883450bbb3e606ab21212e55a19888a0ac0df669a7
 M server/tests/billing-http.test.ts 97806c4049aa62704d30fd8e37f4a75ab82d95b21c91bfbbead47139c2d28a0d
 M server/tests/env.test.ts fa437f9d484903256fcca9ee486cacc8726035033296f68e1c48d35c9e98cf45
 M server/tests/integration/billing-fulfillment.test.ts a5c6adf2f92733eefc710ed97bb7e488393b635a0fad24f3486396e7d2f79ece
 M server/tests/integration/grader.test.ts 9d829664324f54eaade2abd53185847ca8da32214c978bd45f0ab247d00f785f
 M server/tests/integration/monitoring.test.ts 6d8e7092e06756da743c6c6cd1f71fef0f231c8c07f5e155f18de4260d2c6492
 M server/tests/operator-http.test.ts c28768ee7156ce0cfdaf4c95ce98672dcdea7d2e97df6a126249f9395806ed8c
?? Savoir_Meter_Codex_Implementation_Kit/README_START_HERE.md 1ff0a12f71623d3f3665127e77acad92f59c59495af93ab6e13fb9281d8e2862
?? Savoir_Meter_Codex_Implementation_Kit/SAVOIR_METER_MASTER_IMPLEMENTATION_CONTRACT.md b6c17dccf9738463ef29248dd0906942460bd63ffca4a653b94faf4dea551224
?? Savoir_Meter_Codex_Implementation_Kit/SOURCE_MANIFEST.txt 270afbccb1a9540bb3e33561209cf9717c9b6763526ae46bf2bb1b888d8a1c4f
?? Savoir_Meter_Codex_Implementation_Kit/V4_ALL_24_PRICING_CANDIDATES.csv aae5219e59e37efc2af4f382e1c0dfa2fbba4171363a112de9bb408a0dd95af8
?? Savoir_Meter_Codex_Implementation_Kit/prompts/00_REPOSITORY_READINESS.md dc5f19e258324c9ff99b0f32e3b35a472c2375df922cedf4b3c40a25a2939add
?? Savoir_Meter_Codex_Implementation_Kit/prompts/01_SEED_24_PLAN_CATALOG.md fcbcf24c8eeb65ece175da4b85ec98db9a9aad01ec749d09528d5c2b34803ca2
?? Savoir_Meter_Codex_Implementation_Kit/prompts/02_COST_ENGINE_ADMIN.md d9a0051a67d60014a6a28cab0c7b4ae4f47b282a6cb1e6d85fbbd87df5fa0f43
?? Savoir_Meter_Codex_Implementation_Kit/prompts/03_SHADOW_METERING.md 0a026f1ead5df7ae95698b2b9505bd07d683b75c0edd070b3981e0a8b6e1c63c
?? Savoir_Meter_Codex_Implementation_Kit/prompts/04_CUSTOMER_PORTAL.md 99a86df71d2ea61950f214d4bdd31068481667e6c5741a2de3d964da3ed6ae2c
?? Savoir_Meter_Codex_Implementation_Kit/prompts/05_STRIPE_SANDBOX.md 30d5d5095e09c59b0c2d3f1493d867f6097068134bd31f5e04403d3f18b9d68d
?? Savoir_Meter_Codex_Implementation_Kit/prompts/06_CREDIT_CUTOVER_DESIGN.md 4439b462ab428c613d41fca0822c85210f213e91dd186257305d27655b2377c3
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/02_PROVIDER_PRICING.md f750052721b76c51ffc16273bfe2966f811918419a99ecce2d26eabdfc2c0cfd
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/05_METERING_CATALOG.md 4d6da1eeb1f267c9d114acd215ad5b83ce4e5909045d0c0849145b7385caf654
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/07_COST_RISKS_AND_GAPS.md 1fb5cbe9aef62a3a35290c4b9a5d06119e2579f08cf9878eaa771043d6ad277e
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/09_DOCUMENTATION_VALIDATION.md 86feb3b4986628144598b15097d1b6b1dd51f5921cfae53eb9fb9539efb1d08b
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/10_METER_ARCHITECTURE_INPUTS.md d9548f52863dd055cef943be902c32de0328f0b3d0201af002f348d5519f82a3
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/11_OPEN_DECISIONS.md 359519321a17fa19478c8176df05dd4471e340503716854db7d9c4ae0e4c8c08
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/12_IMPLEMENTATION_ROADMAP.md 5e5c60ebafb18af5004e98992845f7def467b6c3dfe9dc786c6f11ddb202375c
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/13_R1_FINANCIAL_EVIDENCE_GAPS.md 3c9f391ff16c4f83d721b3281c265140acdae054a2567fd1b9f3d473a7cac6ba
?? Savoir_Meter_Codex_Implementation_Kit/source_snapshot/Savoir_Competitive_Pricing_and_Business_Model_v4.pdf 63c6191b5f1bce628884dca872fb34f7ca44bc876e727cda7f0645342d608e8a
?? client/app/pricing/page.tsx 93d64c2eea2141952d9beb69feb2bfab176a32f35a0779f9ec30d96c29750673
?? client/components/customer-meter.module.css 0cd26e1161f73b031242dba46da526fd467a23a6a9ac7b8bdcd51865507c8697
?? client/components/customer-pricing.tsx 195ebc0d7382fd255dada207635ddaf280593ed57ca0a884b0013ed4fb9a9a08
?? client/components/customer-usage.tsx f3ea3f93371ae0ebceba7a0f9df95f85797d07f08b0e5bee3b813c164d722835
?? client/components/meter-observations.tsx 226e216288aecdb29e2005e5371cbfc8c5f81f99ad5e805ad08f471015aa232b
?? client/components/meter-plans.module.css be7451b7f6686c4a1ee6100002974b7451f4ed226f0eb1d2aa28bff45b2ce79c
?? client/components/meter-plans.tsx e174520d838c97b1454e2fca9b26f5d964ada2e5ba84049aed2276656e434c0c
?? client/components/meter-quote.tsx 7bb75491d803fe2d03ae078836ce9b8704d221939f33270b49ff140b9736d039
?? client/components/meter-stripe-test.tsx 2e1b8b3990688cca718c52bc293ecb219eedb14232574eda6b067432135ee729
?? client/lib/grader-return.ts 209f6b909248707e3ab966f9d416859d33659b992cbcca086468d062507715e5
?? client/lib/meter.ts 47cf5e33fba202c8765d4cfc1c4099e0298f51fde1d5d1129a9fa3ce8cc9ee3e
?? client/tests/browser/customer-meter.spec.ts fea728f93cc831a18d77c6a104d23db819bf1a845556f591b46e185f0ce2416a
?? client/tests/browser/grader.spec.ts 3c8b837407d295008c49c895e6b50ddd93204539aff68937d700c67ca88e95c1
?? client/tests/browser/meter-plans.spec.ts 429f07f567b9efd0ef265a231054fb2582246b6b7c586d34b0a3231da3ef3225
?? client/tests/grader-return.test.ts 540058cb74a977a0be2eb766431a8a484a06d2f0ad4833fdbf0caf49963f4298
?? docs/ai/OPENAI_MODEL_EVALUATION.md 14b751a5122a8fe6f505cae1f72df06344ae3d867726a18fa1b7ca404ea7e5da
?? docs/ai/evaluation/.gitignore f0b8139b21c0c9b761ac4e02a9616cbf101f665802250bc5ea29ca3b15fa35a3
?? docs/ai/evaluation/VALIDATION.md 0456fc03e69349aba52c31251556dde973877c826721bcc37a11c62fff5484db
?? docs/ai/evaluation/build_dataset.py 2a876519911460f94f34edcec0249061689dc117b2733a9d772006d538271350
?? docs/ai/evaluation/cases.jsonl b690e90d3f4982411f481b514b41557bcd19b59b4ea90bd7b282939530ed2c87
?? docs/ai/evaluation/evaluate.py 49c4a61abe6983233c0bb10ddc4128f29e9c4f9a9bd1943f64502cf07abfbb86
?? docs/ai/evaluation/test_evaluate.py 6dd9997aff538ffbb81ee6bf3ce0f102aeb8d0601517ee4af98c44b15dbc0a9c
?? docs/meter/IMPLEMENTATION_READINESS.md 3c165e7543a9646157bef4ea38990d0405396c59ca6a0e82581ecccdb95034c9
?? docs/meter/STAGE_1_CATALOG.md 9c03ef1c53d562d2c2d130b18552aac2792601da64c7dd52f5d922d3c2efdaa0
?? docs/meter/STAGE_2_SIMULATOR.md 8c285def6a0185b1ed0578d754be45e9731fb5d3aba9a38f074618797ea42c87
?? docs/meter/STAGE_3_OBSERVATIONS.md b1d370062bbeaf82c3701c0f68b30f8014bda51cb603d05ed12f7e89b913ee60
?? docs/meter/STAGE_4_CUSTOMER_PORTAL.md afd81e2dacad87b2045d61af745ede645d4694c1d8761c0f4d383b48c1e36491
?? docs/meter/STAGE_5_STRIPE_SANDBOX.md 691fb0879c53c6df798528911062debd5910774a605ea716e957bd7922baeb4e
?? docs/meter/STAGE_6_CREDIT_CUTOVER_DESIGN.md 9f74d653d9ba68cf3a82443ae591f511f353024c18ee43f9bc6b08ef55ffa980
?? docs/meter/STAGE_7A_CREDIT_SIMULATION.md 0d7541bbeb12977c9a45c5853650644f164dc6d2b830ce0b2ca4f2e35631a922
?? docs/meter/STAGE_7A_RELEASE_BLOCKERS.md 2a502c09b273d91b0dcf67e67c6c6c2dc5c6ad36397ad5719ce8a025e2ff7e8e
?? docs/meter/STAGE_7A_VALIDATION_REPORT.md 7a40441f72eb02d3037e0c4728dc7ab687c8c718b8b1f7625c94c08ad0450465
?? docs/meter/STAGE_7B_IMPLEMENTATION_PLAN.md 3ea4717e2b41301658b5581b6e874716ce34fb0ccc9f2fde471f40c6f679b1d0
?? docs/pricing/01_OPERATION_INVENTORY.md b97ee4a31972e3c5a91778f9450688d5061842b560325388b42d3524ca05b002
?? docs/pricing/02_PROVIDER_PRICING.md f750052721b76c51ffc16273bfe2966f811918419a99ecce2d26eabdfc2c0cfd
?? docs/pricing/03_UNIT_COST_ANALYSIS.md 6b082c1c5185ffccd43f22011abed72655e8fac6d410e1523db6974b552aedb3
?? docs/pricing/04_INFRASTRUCTURE_COSTS.md c6c06d29cae64e387efdf70604907bfff5b51bac9616c0fd7124ec5936b8e79d
?? docs/pricing/05_METERING_CATALOG.md 4d6da1eeb1f267c9d114acd215ad5b83ce4e5909045d0c0849145b7385caf654
?? docs/pricing/06_PRICING_ECONOMICS.md c6f5d27dd4df4b8c3fb1ac9c48f7f2400d2fd7da0360a138c619ee18ab6b3197
?? docs/pricing/07_COST_RISKS_AND_GAPS.md 1fb5cbe9aef62a3a35290c4b9a5d06119e2579f08cf9878eaa771043d6ad277e
?? docs/pricing/08_METER_IMPLEMENTATION_PREREQUISITES.md 09c4dd12265659d0732dbef3e6b1068971423d451e92948991f7375d456ea9bb
?? docs/pricing/09_DOCUMENTATION_VALIDATION.md 86feb3b4986628144598b15097d1b6b1dd51f5921cfae53eb9fb9539efb1d08b
?? docs/pricing/10_METER_ARCHITECTURE_INPUTS.md d9548f52863dd055cef943be902c32de0328f0b3d0201af002f348d5519f82a3
?? docs/pricing/11_OPEN_DECISIONS.md 359519321a17fa19478c8176df05dd4471e340503716854db7d9c4ae0e4c8c08
?? docs/pricing/12_IMPLEMENTATION_ROADMAP.md 5e5c60ebafb18af5004e98992845f7def467b6c3dfe9dc786c6f11ddb202375c
?? docs/pricing/13_R1_FINANCIAL_EVIDENCE_GAPS.md 3c9f391ff16c4f83d721b3281c265140acdae054a2567fd1b9f3d473a7cac6ba
?? docs/pricing/README.md dbe973c9fc2f72f6b31936252af15f69a6bec8b45313a8971f8d5a31b5814329
?? docs/savoir-handbook/01-platform-overview.md d3868067b29a59d3a2125a44e7afb1f124508133b166a1899ac064e2e6a92a4e
?? docs/savoir-handbook/02-system-architecture.md cbbd4887bd094680ad25dc0247baea153a93f613fb154ae0630aac66ccdc101e
?? docs/savoir-handbook/03-frontend-architecture.md dae5cb582e29b2b62e9c8b2bac4b8c13f325aefa0b8747730dc9a97b07d3e110
?? docs/savoir-handbook/04-backend-architecture.md 776f059ad60326a7eda2c2999e619b06a789d4ec06e5505a85ee7a72360d7c73
?? docs/savoir-handbook/05-database-and-storage.md 28cab9776e33aff9ca23afb7ff9f7865af84653f7e47058b6b98c1684c5fc1ad
?? docs/savoir-handbook/06-authentication-and-security.md 960989f0b5abb981ec5f3253b6368fc3cad6330a628e3a64496375d85bfd1cd1
?? docs/savoir-handbook/07-background-jobs-and-workers.md 1794717fc6c97854677e051d9c670353b9541407ae805fe80098924a51749470
?? docs/savoir-handbook/08-caching-and-performance.md af92e6c93c2d45a5fab6157a9e40845aea01c076ac536a3c1cf8326c62a21262
?? docs/savoir-handbook/09-external-integrations.md e0da53ca7fe4a2e2de69f72afe56272a7e51b2c5582b9b1e6c2582c40ac21986
?? docs/savoir-handbook/10-api-reference.md 4f3323e06c4b92a75bc5ff98c5ebe35b8b3f79b0c86026af6e02c8261f976488
?? docs/savoir-handbook/11-function-index.md 09871ef0bd81bd344115b63f1dbee1672ec16d510b8c1d0b08acc09d7f8fcd11
?? docs/savoir-handbook/12-developer-onboarding.md ab2a6f1ea7dac6ffb15f5762b0e78c5fd999f5c6fcfdc1de90d5f32d2be87f5f
?? docs/savoir-handbook/13-testing-and-debugging.md 5f028348838a9daf7a7af7d8485381e80f2ab29f7a3dda5ff25e67803bd85c4d
?? docs/savoir-handbook/14-partner-guide.md f5ac1d10021c4cb8c5ba0c6d15843873a9cfc072d75c04a2a82ee70ec66b1bfd
?? docs/savoir-handbook/15-glossary.md 842f96c989071f9890c277a4e7d0be61fdc32d42de608791dea2d0a8bf59d5c1
?? docs/savoir-handbook/README.md 4869fb4b8332c07639c0b06ed13a466f266faf4db5bcc91b36210287a5f2f467
?? docs/savoir-handbook/Savoir-Platform-Handbook-Visuals.docx 97ada58c17eaa894b1dfb3505dbf6f6c29c0190e4b4961764336c5eab3970023
?? docs/savoir-handbook/Savoir-Platform-Handbook-Visuals.pdf fc3d62cf49ebb6d17621e2431095c905ab4b1e81a8c983eb78e6be7f11d55992
?? docs/savoir-handbook/Savoir-Platform-Handbook.docx 39a2ae8d0fbd55df255de35c14330e09f647757d6bd9a565781d723faee93b6b
?? docs/savoir-handbook/Savoir-Platform-Handbook.pdf 53910872df6e6bbf15c2886c12ad08a7c9d1b3fe1057535792cbeac829c74fa3
?? docs/savoir-handbook/pages/feature-guides.md 0053615517f9f6d00a2900f1fd2a9f6a0d8968389c8af30a0ceccf103e70ae36
?? docs/savoir-handbook/pages/technical-aeo-audit.md 2f9adc2d62de6138531fcf45c83649fd58b651672cee087498344b59a4508680
?? docs/savoir-handbook/reference/api-inventory.md e954ebac56b8ecd5856e9ae466ba0d7e5049f850b7255398a107c2a81f343add
?? docs/savoir-handbook/reference/data-lineage.md 09a438e361741fceb5f22fa64d425cc684b98937d911e808f76fb6a635b544a7
?? docs/savoir-handbook/reference/documentation-gaps.md 7352d08d54a05afaeabc08dd93595de0f16c991b2380b928514bb6c737b5838d
?? docs/savoir-handbook/reference/function-catalog.md bbe835a11ceaea138214daa41f936f2926399939ce2ce5331d38c35dbe7f96b5
?? docs/savoir-handbook/reference/implementation-status.md bebf4fb93b582e8898c62755c2f7778c82f6ee01038108f82c0a48b872bcc525
?? docs/savoir-handbook/reference/page-inventory.md d1dad567cab11148bebad1ae806947a88347ab06431f6deeac19cc6df0972a88
?? output/landing-375.png 83b7b5893e5e1642f33a0c95b20114d098954e37c081c37d573cb977bbd08b9a
?? output/landing-768.png 6e5112849956bfae218b632af190cdf7a9f9ee0256ea77764baf528a4c8f13b5
?? output/landing-dark.png 49aed5343473a9d267fb9b9bbeca785de1d8b34cb1acdf39770b8fa2300870e0
?? output/landing-light.png 2cafd9148c6125636d70d74f60f24e9a5c26e4ef1c7ea93d442d0659a7d5ae78
?? output/sidebar-review/answers-after.png a0ca0ae8345e00225425bde261e362fe26c2e4837ed0a3f3fe40117eff0fd110
?? output/sidebar-review/answers-before.png 8fa40b16dd08ac3cb77a650851d182bd5d48b65f1fb2cd1fb43ff4ca0a730296
?? output/sidebar-review/competitors-after.png d245ad500485d648d0771a3d9647df84fa9fc5f376d5a683fd4b5d2c3a9a1bf0
?? output/sidebar-review/competitors-before.png 166b0f34334601c3e4682edba7b5b1bbc28b963eed26d4278b26bbe06f67a888
?? output/stage4-pricing-mobile-fixture.png fa8e7f9865c65410ea4c379e769e770ea763d62da847c29eb39ff7411d2895be
?? output/stage4-usage-fixture.png 5dbb54c1208bb94392f5ef5b1cd83e340720f4cf3348d3d99f0d4bb2b36e0c1a
?? server/drizzle/0056_meter_catalog.sql 2ff146d6743035062eb1706eaf852623b3552b84564164bb7d9f721b33893499
?? server/drizzle/0057_meter_simulator.sql 382214b6e27c5ce0baf9cd5e1d1a18f165472ea427eabdb0e3921d2a46543245
?? server/drizzle/0058_meter_observations.sql 72c1fe1954523f9cc3790017e47bcd1db77b248e98e6538650a6d5f675a32611
?? server/drizzle/0059_customer_meter_reads.sql 9f5472f36dc508976bab424f6b802b0dcb1d6d933f6ff8dc9339d8d6161e4ce9
?? server/drizzle/0060_stripe_test_ledger.sql 288760656d1e11befd9974fef0166c4976ac88cd936ab62c28209e847758d43c
?? server/drizzle/rollback/0056_meter_catalog.sql bd785fac1f951df129f2e910512d786bf80a31a6dca88f6d9217ac2be397ccd7
?? server/drizzle/rollback/0057_meter_simulator.sql c8df2d53081bf49135336facabab1dde7c2e6b1a4dc6af99e350f9a3da637540
?? server/drizzle/rollback/0058_meter_observations.sql 59f09810ad98db2c53355ad1b3d43594a7a8780818dd13216f30400cf3c0252d
?? server/drizzle/rollback/0059_customer_meter_reads.sql 8f27b51630d43261889a3df63ca399c39db25974de812ca2e9c100e57b80b799
?? server/drizzle/rollback/0060_stripe_test_ledger.sql e645b089f5a5d9ee22dee91c6cef0bd0bcc32e91fae6bee746ca9cce9bc0b04d
?? server/src/scripts/dataforseo-check.ts 575e875277ad394bb321132d22cdd4f832988a4ccd3262c35003ca58061c9740
?? server/src/scripts/seed-meter-catalog.ts 9bf992dd231acee9f3587c3697b216ba9fd5c0d5d37cd47dddd77a4e3820b78b
?? server/src/services/billing/stripe-sandbox.ts 86d6aebad4706948238d8ae12e542e6ffca5962f39b98d8aa30159f263323a1f
?? server/src/services/grader/printable-report.ts 208d257e553a72b6c14e4e43f5306a955c9b5853667a87a24653141dde780273
?? server/src/services/meter/calculator.ts d1c8550c482fc3f160e976100f8eac5499f2eb91dc437ce227a2d0b7c9d40b09
?? server/src/services/meter/catalog.service.ts b40c02cfd699b185915ce018c0cc2a3b3a9560ed42867d4a49f41918eade0d43
?? server/src/services/meter/customer.ts 8c4431fcdf473a5e13e6c93e3779b9d54013e384ede78c8675382d805382277e
?? server/src/services/meter/model.ts bb6022ab36e60ec254b36dccd6327f9b2150de8e8a9ef897e3e734ad387ed258
?? server/src/services/meter/observation.ts c71f6aa045caf312535cddf52510ec95483e0d5afef4e501abbde94c2c9ad328
?? server/src/services/meter/provider-usage.ts ad9683cbe095f251adde6f53ebe4c0692e166e8d9df3aa18a96bc52392138ab4
?? server/src/services/meter/shadow-admin.ts 7d6c5b7246d09e8babe1428da8761c749c28e8583a75f354318b4b310edbc13d
?? server/src/services/monitoring/dataforseo.adapter.ts 46a7d090d8d692ccf8b6b79cd4309c375bd1d52d1767a49b4a81ad938892a19f
?? server/src/utils/csv.ts d39174b70123f0fa51d475742b4e1dfa47889521569907212de86c766ab4e98f
?? server/tests/customer-meter.test.ts 045c1e8205cacd705a4445b8d4d3f7b2ce81562785f76196c8ea81819d167abb
?? server/tests/dataforseo.test.ts a21e547721fd955a58c873e445a802832174d90bcaa099172d73c5b995affa03
?? server/tests/grader.test.ts 14189ae2ba75ca3b1529d7f0f842fa0f621568302032c3e672aac10053e2717c
?? server/tests/integration/customer-meter.test.ts a03c8f08b60089e0cccda138120514a8eeb1104cefeedafe51d1a0c1b3841f70
?? server/tests/integration/fixtures/weighted-cutover.sql 4413a098bec3efdf679d93fe603c30b3a1ed182134fe47f60910edc202095e51
?? server/tests/integration/meter-catalog.test.ts 5ebc587bcb99e5c6bad706d90be1708e58161a4697c6c80f64ee5c5040aa7f59
?? server/tests/integration/meter-observations.test.ts 47a514255fc4864b8a245795a4fa579331fa29d0ddc5a93964c79c706cb2a385
?? server/tests/integration/meter-simulator.test.ts 3d7aa48ea79a6c780a838578e1d1a5e12f8a733ba56c380c1dd4b8c4e6f4d912
?? server/tests/integration/stripe-sandbox.test.ts aa1caaef0a40ba74981f1eae62c432ed03cd104ae5a18641aab501cff7f32a4d
?? server/tests/integration/weighted-cutover.test.ts e411b472ff801e19f0ebe1959e86fe30a96aa6ef9dfbfd8799f54d6f4d15e1dd
?? server/tests/meter-observations.test.ts 232d3734dd4ee6b6885278b614954c71f1487763419787d722e567bc855b7bf7
?? server/tests/meter-simulator.test.ts f392aea5670d2594adde0856854af67042e545d84ce42f5c7300861bae9f534c
```

</details>

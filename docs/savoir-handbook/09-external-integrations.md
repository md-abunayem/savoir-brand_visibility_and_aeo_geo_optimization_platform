# External integrations

**Coverage: PARTIAL.** A dependency or environment variable is not evidence that a provider is connected, funded, enabled, or returning usable data.

## Provider construction and selection

[createApplication](../../server/src/application.ts) conditionally registers providers based on validated environment configuration. Monitoring uses a multi-engine provider abstraction and adapter modules. The source includes Gemini, OpenRouter, OpenAI, a Serper-backed Google AI Overviews provider, and a DataForSEO-backed Google AI Mode provider. Actual availability depends on credentials, feature flags, provider response, quotas and configured model identifiers. The [monitoring integration map](../../README.md) describes product/provider assignments in the repository README; verify against current adapters before treating it as deployment state.

| Provider/system | Located adapter or service | Product role documented in repository | Important limitation |
|---|---|---|---|
| Gemini | `services/monitoring/gemini.adapter.ts`; content and classifier integrations | Monitoring, classification, generation/fact-checking in specific flows | Separate use cases can have separate calls, quotas and controls. |
| OpenRouter | `services/monitoring/openrouter.adapter.ts` | Monitoring answer engine | Provider/model configuration is required. |
| OpenAI | `services/monitoring/openai.adapter.ts` | Monitoring answer engine | Not the same as Google AI result collection. |
| Serper | `services/monitoring/serp.adapter.ts` | Google AI Overviews through a search provider | README notes this does not supply Google AI Mode. |
| DataForSEO | `services/monitoring/dataforseo.adapter.ts` | Google AI Mode surface where configured | Requires its own login/password configuration; no live request made. |
| Firecrawl | technical crawler adapter/configuration | Optional rendered website snapshot path | Technical audit has direct-fetch path; exact fallback behavior is in the audit guide. |
| Google Analytics / Search Console | `services/integrations/google-sync.ts`, `gsc-analyzer.ts` | Connected traffic/source analytics | Requires OAuth connection and imported records. |
| Stripe | `services/billing/stripe.adapter.ts` | Checkout, billing portal, webhooks | No payment flow was executed. |
| Buffer / WordPress | publishing services and routes | Scheduled social/web content publishing | Requires connected accounts and content approval. |
| Brevo | `services/email/brevo.adapter.ts`, outbox | Transactional email/outbox | Delivery depends on deployment configuration. |
| S3-compatible object storage | storage services/config | Media and evidence files by feature | Bucket and credential config is deployment-specific. |

## Provider request trace

For every adapter, capture: service caller, model/endpoint identifier, request schema, credential source, timeout, retry policy, response normalization, citation extraction, usage/cost accounting, persistence, safe logging and user-visible error. The [function index](reference/function-catalog.md) and [implementation-status matrix](reference/implementation-status.md) track unfinished provider traces.

## Data provenance labels

Distinguish in customer documentation:

- **Observed from provider response:** captured answer or structured source item.
- **Derived from stored data:** normalized mention, citation or aggregate score.
- **Model-generated:** drafted content or classification that requires review.
- **Unavailable/unverified:** credentials, quota, source evidence or run status did not establish a result.

No provider setup proves third-party ranking or citation guarantees.

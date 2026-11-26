# Agentic verification

[Action Center remediation](action-center-remediation.md) adds reviewed synthetic corrections and immutable target revisions. Linked re-verification uses the existing provider/worker and unchanged objectives. Model proposals require separate explicit approval and use the existing Savoir Meter. Customer corrections and live acceptance remain gated.

[Citation Intelligence browser verification](citation-browser-verification.md) now reuses this foundation alongside Technical AEO. Citation evidence has a narrowly validated synthetic-source contract with independent accessibility, integrity and claim-support results. Public customer execution remains gated.

The shared service accepts a versioned, read-only objective, reserves provider credits and returns a durable attempt ID. The first provider is Kane CLI 0.10.9. Development supports the title fixture and registered Technical AEO render, heading, navigation and FAQ fixtures. Production refuses live execution. The API and Cloudflare bundles have no worker startup hook. Technical AEO finding controls use the shared service. Existing audit scores and issue lifecycle remain independent. See [Technical AEO browser verification](technical-browser-verification.md).

## Data flow

1. A trusted server caller supplies its authenticated tenant context to `VerificationService.submit`. The existing owner transaction and project lookup check access. The strict request schema accepts a fixture identifier, a UUID request key, explicit credit approval and optional issue and previous-attempt UUIDs.
2. PostgreSQL serializes admission per tenant. The attempt row is both the reservation and durable queue entry. Repeating an identical key returns its ID. Reusing the key with different linkage conflicts. A linked predecessor must be terminal and belong to the same project, tenant and issue.
3. The dedicated Node worker polls PostgreSQL, hands IDs to the `agentic-verification` BullMQ queue, claims each ID once and rechecks membership and budget. Redis loss can delay delivery. The next scan rediscovers queued rows. A lost claim expires after the run timeout plus 90 seconds and becomes a provider error. A fresh attempt requires a fresh approved request.
4. The adapter owns a numeric-loopback listener on an ephemeral port, fixes the objective and arguments, and launches the trusted JavaScript CLI entry using Node and `shell: false`. It uses a private temporary home, a fresh browser/session directory, a four-step ceiling, a wall-clock timeout, bounded output and separate stderr. Cancellation polls durable state. Termination targets the POSIX process group or the Windows process tree.
5. The worker persists the normalized result, timestamps, actual fixture URL and evidence reference. A transaction trigger appends the Savoir Meter provider attempt, receipt and completion using the attempt UUID. These writes commit together. Units are Kane credits and can be fractional. Savoir wallet balances and currency prices are independent.

## Installation and configuration

Use the repository's Node 22 runtime, a supported Chrome installation and a dedicated development OS account or disposable VM. Install the version whose launch contract was checked with `npm install --global @testmuai/kane-cli@0.10.9`. Run `kane-cli --version`, `kane-cli run --help` and `kane-cli evidence validate --help` when qualifying a new version. Kane also supports cloud and mobile execution. This adapter uses local desktop Chrome.

Authenticate the dedicated account interactively with `kane-cli login --oauth`, select its test project and check `kane-cli whoami`. Kane also supports saved basic-auth profiles. Keep keys out of command history, project files and chat. The adapter copies the selected production-endpoint profile's authentication files into the private run home, and probes the isolated profile with `whoami`. Provision the seed read-only to the worker. Its directory should contain the dedicated Kane configuration and profiles. Use OS ACLs on Windows or owner-only permissions on Unix. Rotate or reauthenticate the seed when the readiness probe fails. [Authentication](https://www.testmuai.com/docs/kane-cli-authentication)

| Savoir setting                    | Default | Purpose                                                                                                                    |
| --------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `VERIFICATION_ENABLED`            | false   | Enables the worker policy.                                                                                                 |
| `VERIFICATION_DEV_FIXTURE`        | false   | Authorizes the built-in fixture in development.                                                                            |
| `VERIFICATION_KANE_ENTRY`         | empty   | Absolute, canonical path to the installed package's `bin/kane-cli.cjs`. Windows npm shims and shell commands are rejected. |
| `VERIFICATION_KANE_AUTH_DIR`      | empty   | Absolute, canonical path to the dedicated account's `.testmuai/kaneai` directory.                                          |
| `VERIFICATION_TIMEOUT_SECONDS`    | 90      | One-shot limit, 1–300 seconds.                                                                                             |
| `VERIFICATION_CONCURRENCY`        | 1       | Tenant outstanding limit and BullMQ global execution limit, 1–8. Use the same configuration across replicas.               |
| `VERIFICATION_CREDIT_BUDGET`      | 0       | Lifetime admission budget per tenant, in Kane credits.                                                                     |
| `VERIFICATION_CREDIT_RESERVATION` | 50      | Provisional amount held per attempt.                                                                                       |
| `VERIFICATION_RETENTION_DAYS`     | 7       | Evidence access window and deletion schedule, 1–30 days.                                                                   |
| `VERIFICATION_EVIDENCE_KEY`       | absent  | Optional worker-only 32-byte base64 key for encrypted original packs. Keep it in secret storage.                           |

Set `NODE_ENV=development` explicitly for the fixture. These settings belong to Savoir. Kane receives the supported `run`, `--agent`, `--headless`, `--url`, `--max-steps` and `--timeout` arguments and the `KANE_CLI_USER_AGENT` attribution variable. The child receives a small OS environment allowlist. [Agent mode](https://www.testmuai.com/docs/kane-cli-agent-mode) · [CLI reference](https://www.testmuai.com/docs/kane-cli-cli-reference)

Apply the additive Drizzle migration through the existing migration process in the intended environment. An administrator provisions a restricted login inheriting `savoir_runtime` and `savoir_verification_worker` **only for the dedicated worker**. Use its connection string in the worker's `DATABASE_APP_URL`. The application and smoke client use a separate login inheriting only `savoir_runtime`. The dispatch role can read and update verification rows across tenants. Never grant it to API or dashboard logins. Configure the existing Redis and private S3 settings. Use the existing logger and job tracing. Build from `server/` with `npm run build` and start the optional worker with `npm run verification:start`.

## Service interface

```ts
import { VerificationService } from "./services/verification/service.js";
import { verificationConfig } from "./services/verification/config.js";
import { fixtureTarget } from "./services/verification/contract.js";

const verification = new VerificationService(pool, verificationConfig(process.env), evidenceStore);
const id = await verification.submit(ownerContext, projectId, {
  target: fixtureTarget,
  idempotencyKey: stableRequestUuid,
  approveProviderCredits: true,
  issueId,
});
const attempt = await verification.get(ownerContext, projectId, id);
if (attempt.evidenceRef) await verification.readEvidence(ownerContext, projectId, id);
```

Use `cancel(context, projectId, id)` for cancellation. Set `previousAttemptId` alongside the same `issueId` to link an approved re-verification. Consumers receive objective, expected and observed result, classification, reason, uncertainty, next action, evidence reference, previous attempt, provider version and usage. `VerificationProvider` exposes readiness and execution with a cancellation signal, progress callback and evidence sink. Keep future provider registrations and objective versions in the backend. Derive owner context from server authentication, never from a customer-supplied body.

## Credit accounting and recovery

Queued cancellation releases the entire reservation. A completed report replaces its reservation with the reported amount. A known refusal before invoking the browser can settle at zero. Missing consumption after a possible launch retains the reservation and blocks further submissions for that tenant pending reconciliation. A report above the reservation records the full usage and marks the attempt budget-exceeded. Check actual provider records before any manual reconciliation. There is no automatic retry of a paid attempt, automatic purchase, tariff or FX conversion. A reservation is an admission control. Kane's checked CLI has no per-run maximum-credit flag, so an individual approved run can exceed the reservation. Use an isolated test account with an acceptable provider-side spending limit.

## Evidence and outcomes

The parser accepts fragmented UTF-8 NDJSON, counts typeless step completions and warnings, and ignores unknown event fields. It uses the process exit, terminal event and extracted title. A completed title match requires a validated pack containing a screenshot. A supported assertion failure requires a mismatched extracted title, failed step, documented assertion/bug code and a screenshot and failure record for the same step. Missing completion, contradictory outcomes or inadequate evidence remain uncertain. Unknown page text is reduced to its match against the expected title. Provider remarks, tokens, extracted arbitrary fields and share links are excluded from results.

Result 510 or `infra_error.screenshot_failed` records a provider error. Progress, duration, result and reason codes, credits and any available evidence survive. In the previously reported localhost incident, successful network requests did not establish whether the objective passed. Inspect browser health and fixture rendering before approving a new attempt. Authentication failure, provider exhaustion, cancellation and timeout have separate classifications. [Result codes](https://www.testmuai.com/docs/kane-cli-error-codes) · [Troubleshooting](https://www.testmuai.com/docs/kane-cli-troubleshooting)

The worker locates one sealed ZIP inside its private session tree. It streams entries without extracting to disk, checks sizes, CRCs, paths, duplicate names, symlinks and file types, and limits input to 16 MiB, 512 entries, 8 MiB per entry and 32 MiB expanded. The default private S3 object contains a hash of the pack plus artifact types, counts, sizes and hashes. Evidence reads recheck tenant and project access, expiry and the stored SHA-256. Setting the archive key also retains the validated original, including screenshots and console/network logs, encrypted with AES-256-GCM. The binary envelope is the 12-byte nonce, 16-byte tag and ciphertext. The scoped manifest object key is authenticated associated data. Only the redacted manifest has an application read interface.

The worker deletes expired S3 objects on its sweep. Configure bucket lifecycle expiration on the `verification/` prefix as a backstop while the worker is offline, including noncurrent versions if versioning is enabled. Configure the temporary volume for cleanup after a hard worker crash. Application access ends at expiry. Attempt metadata and Meter receipts follow database retention. Kane can separately upload a run and attach its pack to Test Manager. Savoir's expiration and encryption govern its copies. Confirm vendor retention, deletion, sharing, tenant processing and commercial rights before using customer data. [Evidence packs and upload behavior](https://www.testmuai.com/docs/kane-cli-evidence)

## Security boundary and next integration

Every caller URL is rejected, including public sites, private IPs, DNS names, metadata services, redirects and caller-selected localhost ports. The worker starts the only approved page itself. It has static markup, zero external resources, a restrictive CSP, no redirects and a GET-only route. Input cannot supply page markup, provider flags, a shell command, a form action or an objective. This fixture policy does not provide a general browser network sandbox.

Keep customer execution disabled until the browser and agent have separate, enforceable egress policies covering every connection, DNS resolution, redirect, WebSocket, subresource and direct agent API call. Isolate the renderer from credentials, metadata services, application networks, file access and writable host mounts. Limit CPU, memory, PIDs, disk and elapsed time using disposable worker containers or VMs. Qualify the pinned Chrome/CLI combination, termination and upload behavior in that environment before adding a public-target policy. OS-level isolation and vendor privacy approval are deployment prerequisites.

Technical AEO Audit already persists findings inside `TechnicalAuditService.executeAudit` in `src/services/technical/technical-audit.service.ts`, invoked by `runQueuedAudit`. After qualifying public-target isolation, add an explicit verification request for a persisted `technical_audit_issues.id` under its owner and project. Generate a stable request UUID per approved attempt. A later Action Center review can consume the result and link the next attempt. Score updates and issue transitions require a separately designed review policy.

## Testing and approved smoke

From `server/` run `npm test`, `npm run typecheck`, `npm run typecheck:cloudflare` and `npm run build`. For queue, RLS and settlement, supply isolated local PostgreSQL with pgvector, a local test Redis and the standard integration-test environment, then run `npm run test:integration -- tests/integration/verification.test.ts --hookTimeout 120000`. The fixtures and provider output in these tests are simulated.

For an explicitly approved **paid** smoke, start the development worker in a disposable environment. From a separate shell with the restricted application login and the same admission settings, run the command below using four real UUIDs. The operator must already have authorization for the tenant and project. Reuse the request UUID on a client retry. The script polls the persisted attempt and requests cancellation if its waiting deadline expires.

```text
npm run verification:smoke -- --approve-provider-credits TENANT_UUID OWNER_UUID PROJECT_UUID REQUEST_UUID
```

The fixture has no external fonts, scripts or redirects. A passing simulated test or a successful identity probe is insufficient for a live-verification claim. Attribute pre-existing Savoir functionality separately from this integration in any competition submission. [Official agent instructions](https://www.testmuai.com/kane-cli-agent/AGENTS.md) · [Hackathon rules](https://www.kaneclihack.sh/)

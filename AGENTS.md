# Savoir repository instructions

<!-- kane-cli:start -->
## End-to-end testing

Use the installed Kane CLI skill for browser smoke tests, end-to-end checks and regression testing. Verify changes to user-facing behavior in the actual browser before committing. For this platform, pass the approved hosted URL explicitly to `kane-cli run` with `--agent`, a step bound and a timeout.

For requirements-based cases, use Kane assurance to ingest the requirements, extract use cases, review their acceptance criteria and design the runnable cases. Keep the link between each case and its requirement. Report the CLI verdict, the behavior the recorded steps established and a private native evidence reference.
<!-- kane-cli:end -->

## Production verification

- Check the target, expected behavior and allowed interactions against the request, current source and deployment record. Preserve scoped instructions such as [client/AGENTS.md](client/AGENTS.md).
- Obtain approval for each credit-consuming execution, including assurance authoring, retries and regression runs. Use the existing promotional balance and OAuth profile. Record provider-reported usage and before/after balances separately.
- Use a dedicated account and synthetic project for authenticated flows. Obtain explicit approval for writes and provider calls. Keep secrets in the private runtime secret store. Keep cookies, browser state, raw logs, screenshots, generated bundles and sealed packs in ignored private directories.
- Preserve the native pack, original objective, recorded objective, exit status and screenshots. Inspect the actual final URL and failed step before assigning a defect. Report setup failures, missing evidence and partial coverage explicitly.
- For a confirmed defect, record the source location, root cause and proposed correction. Obtain approval before fixing or deploying. Verify locally, then independently rerun the same objective on the approved deployment with fresh credit authorization. Compare both native packs before closing the defect.

[Official repository instructions](https://www.testmuai.com/docs/kane-cli-quickstart) · [CLI reference](https://www.testmuai.com/docs/kane-cli-cli-reference)

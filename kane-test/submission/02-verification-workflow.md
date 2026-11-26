# Kane and Codex verification workflow

1. Codex supplies a bounded plain-language objective to Kane CLI 0.10.9 using the explicit hosted URL, agent mode, step bound and timeout. Named runs generate their own runnable cases; cases are not handwritten.
2. Kane drives Chrome and records the terminal result and sealed native evidence. Codex waits for the result, then inspects the screenshot, final URL, action ledger and captured requests. A runner timeout is not automatically an application defect.
3. For signup, the browser filled synthetic inputs with deliberately different passwords, submitted once and explicitly asserted the mismatch message. The native result passed. Codex checked the final image and confirmed zero POST requests in the captured HAR.
4. For pricing, the original run ended FAILED/BROKEN, but its screenshot showed fixed amounts next to an empty published catalog. Codex used the click ledger to reject an unsupported broken-header-link diagnosis, then located static claims, unsupported annual calculations and fallback sample offers in the matching upstream source.
5. The local correction derives prices and cadences from published records and preserves honest loading, error and empty states. Four render checks failed on the original and passed on the correction; four local browser scenarios passed.
6. An approved release and an independent equivalent hosted objective are required to close the pricing defect. This final hosted step remains pending deployment. The work demonstrates genuine evidence-to-source feedback and local correction, not a completed deployed repair loop.

No Cloudflare authentication, deployment, fixture write or additional Kane execution was performed while assembling this package. Authenticated testing waits for the approved synthetic QA account and fixtures.

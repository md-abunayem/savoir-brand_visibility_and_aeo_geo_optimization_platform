# Operator operations and alerts

The owner console's **Operations & alerts** section shows worker heartbeats separately
from database backlog counts. The authenticated operator endpoint is
`GET /v1/operator/workers`; it does not expose credentials or customer job payloads.

Monitoring, technical audit, email, and customer publishing workers write independent
instance heartbeats to Redis every 10 seconds after their queue workers are ready. An
instance is considered reporting for 60 seconds. The API reports `running`,
`not_reporting`, `disabled`, or `unavailable`; `unavailable` means Redis could not be
checked, not that the worker is down. Multiple instances are counted independently.
Heartbeats indicate that the worker loop and Redis connections are reporting, not that
external providers are working or that a job has recently completed. Clocks must be
synchronized across hosts. Backlog counts are database-derived, and failure totals are
historical. Monitoring and technical audits display their latest recorded successful
completion; the email schema does not record a successful-delivery timestamp.

Disabled status reflects the API's configured `MONITORING_ENABLED`, `MAIL_ENABLED`, and
`PUBLISHING_ENABLED` flags; use the same flags for API and worker deployments. The
technical audit worker is expected to run. When a feature is disabled, do not include
its Compose profile (`email` or `publishing`), or those worker processes will repeatedly
exit and be restarted. Enable a feature only after its required configuration is ready.
The publishing worker relates to customer outbound publishing; it is not required for
manual website updates. This screen provides in-app status, not external notifications,
restart counts, job-level investigation, or automated retries.

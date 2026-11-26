# Function and code reference index

**Coverage: DISCOVERY INDEX · NOT COMPLETE.**

The [function catalog](reference/function-catalog.md) indexes selected source functions, particularly technical audit and server entrypoints. It is not a complete list of exported functions or a call graph. Function signatures and callers can change; follow the linked file and line in the current checkout.

## Function catalog conventions

For each significant function, record:

| Attribute | What to capture |
|---|---|
| Identity | Function name, export status, source path and line |
| Contract | Parameters, validated input types, return type |
| Call chain | Caller, next calls, route/UI entry point |
| Effects | SQL, Redis, queue, external request, file/object write |
| Failure | Thrown errors, returned error states, retry behavior |
| Verification | Related test file and assertion; whether it was run |

## Search workflow for a new feature

Use source search to find the event handler and API call, then route, imported service and service method. For workers also search queue names, job payload type, worker registration and terminal status update. For persistence, follow referenced table names to schema and migration. Search tests for the same handler, route, service method and status/error codes.

## Current high-level modules

- Frontend feature components and shared `Workspace`: [frontend architecture](03-frontend-architecture.md).
- Express route and middleware families: [backend architecture](04-backend-architecture.md).
- Technical Audit function chain: [technical audit guide](pages/technical-aeo-audit.md).
- Service and worker directories: [backend source](../../server/src) and [worker source](../../server/src/workers).

## Completion requirement

Before calling the function catalog complete, enumerate all relevant client functions, service exports, route handlers, validators, DB queries, worker processors and scheduled handlers. Consolidate trivial generated boilerplate only when it does not affect behavior.

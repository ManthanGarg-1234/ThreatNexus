# Transactional Outbox and Worker Runtime

**Phase 7 status:** INCOMPLETE — infrastructure is implemented, but end-to-end worker processing is not  
**Scope:** PostgreSQL outbox publication, BullMQ delivery, worker lifecycle and consumer reliability  
**Architecture:** ADR-004, Backend Architecture §11, Data Architecture §10.3

## Scope audit and status

The checked-in product roadmap describes releases, not numbered engineering phases. There is no tracked Phase 7 acceptance file, task breakdown, or module specification in the current `docs/modules/` tree (the module index claims 32 specifications, but only the index is present). A complete Phase 7-specific acceptance baseline therefore cannot be reconstructed from this checkout.

The broader accepted architecture is not infrastructure-only: ADR-004 requires workers to consume jobs idempotently; Backend Architecture §3.2 and §11 describes scan workflow coordination, analysis, persistence, retries and dead-letter handling; Data Architecture §10.3 describes workers performing the required operation; and Detection Engine Architecture §4–5 specifies asynchronous scan processing. No corresponding business module implementation or versioned scan event contract is present here. We have not invented one. Consequently, the empty `apps/worker/src/consumers.js` registry is a deliberate extension point for this infrastructure-only implementation, but it does not satisfy the broader worker-processing architecture and is not acceptable as proof of end-to-end Phase 7 completion. The worker executable refuses startup until a handler is supplied.

No Phase 8 work is included. This document does not infer a Phase 8 scope from the product-release roadmap.

## Implementation and verification state

| Area                                                                                           | State                                                                                                                                 |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Outbox schema, transaction helper, atomic claims, leases, queue publication and retry handling | Implemented; unit-tested                                                                                                              |
| Redis URL parsing, BullMQ defaults and stable event job IDs                                    | Implemented; unit-tested                                                                                                              |
| Inbox idempotency, worker runtime/lifecycle and dead-letter/recovery plumbing                  | Implemented; unit-tested with mocks                                                                                                   |
| Business consumers, scan orchestration and end-to-end processing                               | Not implemented; no domain contracts/specifications are present                                                                       |
| Migration status against the configured PostgreSQL instance                                    | Blocked; Docker engine unavailable and `127.0.0.1:5433` refused TCP connections                                                       |
| Real PostgreSQL locking and Redis-to-worker integration                                        | Not verified; mocks do not establish these behaviors                                                                                  |
| `apps/web` production build                                                                    | Fails because the package has no `index.html`, Vite configuration or application source; unrelated to the backend Outbox/worker scope |

Phase 7 is therefore **INCOMPLETE**, rather than complete-but-unverified: a documented general architecture requirement for actual worker processing remains unimplemented, and this repository has no Phase 7 acceptance document to establish a narrower completion boundary. The missing phase specification is a scope and traceability gap, not authorization to create domain behavior.

## Components

- `packages/database/prisma/schema.prisma` and its migrations define the outbox, inbox and worker dead-letter records.
- `packages/outbox` provides transactional event insertion, atomic dispatcher claims, BullMQ queue configuration and durable inbox transactions.
- `packages/redis` parses Redis URLs consistently for ioredis and BullMQ.
- `apps/worker` provides a polling dispatcher, validated BullMQ consumer runtime, graceful shutdown, dead-letter persistence and an authorization-gated replay helper.

The Prisma models and migrations define matching tables, column types, UUIDv7 defaults, enum values, unique keys and indexes. SQL `CHECK` constraints intentionally supplement Prisma schema validation because Prisma schema syntax does not represent those checks. `@updatedAt` fields are populated by Prisma writes; the SQL migration does not add a database-side default for them. Static inspection found no schema/migration mismatch, but migration application/status could not be verified against a live database.

## Event lifecycle

1. The application service performs business writes through the Prisma transaction client and inserts a versioned outbox event with `withOutboxTransaction`.
2. PostgreSQL commits both writes together. An exception rolls back both; queue publication does not happen inside the business transaction.
3. The dispatcher claims due `PENDING` events and expired `PROCESSING` leases in a short transaction with `FOR UPDATE SKIP LOCKED`, increments the attempt count and assigns a unique lease token.
4. It publishes outside the transaction using the outbox UUIDv7 as the BullMQ job ID. Queue acceptance is followed by a guarded PostgreSQL acknowledgement.
5. A worker validates the job name, versioned event type, stable ID, aggregate metadata, payload and occurrence time before looking up a registered consumer.
6. The consumer's inbox insert and business database effects run in the same PostgreSQL transaction. A duplicate consumer/event pair skips the handler; a handler error rolls the transaction back so a later delivery can retry.
7. BullMQ retries transient processor errors. Exhausted or explicitly unrecoverable failures are retained in BullMQ and recorded in `worker_dead_letters`; the original payload remains in PostgreSQL's outbox.

## Transaction and delivery guarantees

- PostgreSQL remains the source of truth. Redis/BullMQ is a delivery mechanism, not the record of accepted business work.
- Business writes and outbox inserts must use the same transaction client. Consumers must also use the provided inbox transaction client for database effects.
- At-least-once delivery is intentional. A queue publish can succeed while its PostgreSQL acknowledgement fails; in that case the dispatcher surfaces the acknowledgement error and leaves the lease for expiry/recovery. The next publication uses the same job ID, and the inbox uniqueness constraint prevents duplicate committed consumer effects.
- Do not perform non-transactional external side effects inside an inbox handler. Persist a follow-up outbox event instead.
- Event names are versioned (`*.vN`), payloads are JSON objects, and database checks reinforce the application validation.

## Dispatcher leases and retries

- Claims are atomic across concurrent dispatchers. Each batch uses a unique lease token; acknowledgement and failure updates require that token and `PROCESSING` status, so an old owner cannot update a newer claim.
- Defaults: batch size 25, 30-second lease, 12 publication attempts, exponential retry from 1 second capped at 5 minutes. An expired final-attempt lease transitions to `DEAD`.
- Redis publication failures return the event to `PENDING` with `available_at` set for the next retry, or to `DEAD` after the final attempt.
- Polling is sequential and does not overlap batches from one worker process. Multiple processes coordinate through PostgreSQL row locks.

## Queue and worker lifecycle

- Redis URLs must use `redis://` or `rediss://`, include a hostname, have a valid port and non-negative numeric database path, and contain no query string or fragment. Credentials must have valid percent encoding. TLS is enabled for `rediss://`.
- Queue jobs use the event ID as `jobId`; completed jobs are retained for seven days and failed jobs for 30 days, each with a 10,000-job count bound.
- BullMQ processor retries default to five attempts with exponential backoff starting at one second. Each consumer has a configurable timeout (120 seconds by default); its `AbortSignal`, PostgreSQL `statement_timeout` and interactive-transaction deadline stop the transactional work. Consumers should propagate the signal to cancellable dependencies and must not perform non-transactional side effects. Worker concurrency defaults to five; dispatcher polling defaults to one second.
- Startup checks PostgreSQL and waits for BullMQ queue/worker readiness before reporting runtime readiness. Shutdown stops polling, waits for an active dispatch, drains jobs, closes queue/worker connections and disconnects PostgreSQL. The process applies a 30-second shutdown deadline.
- `createWorkerRuntime().isReady()` exposes process readiness state. There is no worker HTTP health endpoint or registered production handler in this scaffold.

## Dead letters and recovery

- Publisher failures exhaust into the Outbox `DEAD` state.
- Consumer failures remain separate from publication status and are recorded by `(consumer_name, event_id)` in `worker_dead_letters`; the outbox event remains available as the source payload.
- `replayWorkerDeadLetter` requires a caller-supplied authorization decision and actor ID, reuses the stable event/job ID, and marks a replay as `REPLAYED`. If the inbox already records successful processing, it marks the dead letter `RESOLVED` instead.
- There is no HTTP/admin endpoint for replay because the authorization and administration modules are not implemented. A caller must supply a real authorization policy; the helper does not grant authorization itself.
- If PostgreSQL is unavailable while recording a terminal failure, the worker logs the failure and BullMQ retains the failed job. This requires operational alerting and reconciliation.

## Testing and verification

The final workspace test command passed 162 tests across 13 test files. Lint, typecheck, formatting check, Prisma schema validation, Prisma Client generation and `git diff --check` also passed. Unit tests cover URL parsing, transaction rollback propagation, queue configuration, dispatcher retry/lease guards, duplicate inbox delivery, worker job validation, lifecycle, dead-letter recording and replay decisions.

The configured Compose service maps PostgreSQL to `127.0.0.1:5433` and stores data under `D:/ThreatNexusData/postgres`. Read-only diagnosis found that the Docker Desktop Linux-engine named pipe was unavailable, TCP to `127.0.0.1:5433` failed, and `docker compose ps postgres` could not resolve the required `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY` variable names. Variable values were not inspected. No container was started, no database was accessed, and no migration was applied. The exact runtime reason PostgreSQL is not listening cannot be determined until Docker and the local Compose environment are available.

The root `pnpm build` also fails because Vite cannot resolve `index.html` in `apps/web`. Inspection found only `apps/web/package.json`; no HTML entry, Vite config, or application source/build-generation step exists. This is an incomplete web application scaffold, not a Phase 7 worker dependency, and no placeholder entry point was added.

## Known limitations

- There are no tracked Phase 7 acceptance criteria or module specifications. The module index claims 32 finalized specifications, but those specification files are absent from this checkout.
- General backend/detection architecture calls for scan processing consumers, but no versioned event contract or business modules are present to implement them safely. The empty registry is an intentional infrastructure extension point, not completed consumer functionality.
- The worker CLI refuses to start until consumers exist; no no-op consumer is registered.
- Replay is a library helper, not an authenticated administrative endpoint or operator interface. A caller must supply a real authorization policy; the helper does not grant authorization itself.
- Dead-letter persistence depends on PostgreSQL availability; a persistence failure is logged and requires reconciliation from BullMQ's retained failed job.
- Inbox/dead-letter retention and cleanup periods have not been defined. Records must not be deleted until an approved retention policy exists.
- Live PostgreSQL multi-dispatcher, applied migration status and Redis-to-worker integration behavior have not been established.

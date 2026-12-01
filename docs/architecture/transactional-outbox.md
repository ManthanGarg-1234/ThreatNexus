# Transactional Outbox and Worker Runtime

**Current status:** Scan processing is implemented and locally verified; production release readiness is incomplete
**Scope:** PostgreSQL outbox publication, BullMQ delivery, worker lifecycle and consumer reliability  
**Architecture:** ADR-004, Backend Architecture §11, Data Architecture §10.3

## Scope audit and status

The checked-in product roadmap describes releases, not numbered engineering phases, so this document does not assign phase-completion status. The current implementation includes the versioned `scan.requested.v1` contract, authenticated scan API, transactional outbox, BullMQ worker consumer, secure URL fetch, deterministic static rules, and persisted scan findings and risk assessment. This is a functional URL-analysis slice, not the full product roadmap: AI analysis, external threat-intelligence integrations, image/message analysis, analyst workflows and production operations are not established by this implementation.

## Implementation and verification state

| Area                                                                                           | State                                                                                                 |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Outbox schema, transaction helper, atomic claims, leases, queue publication and retry handling | Implemented; unit-tested                                                                              |
| Redis URL parsing, BullMQ defaults and stable event job IDs                                    | Implemented; unit-tested                                                                              |
| Inbox idempotency, worker runtime/lifecycle and dead-letter/recovery plumbing                  | Implemented; unit-tested with mocks                                                                   |
| Business consumers, scan orchestration and end-to-end processing                               | Implemented for URL scans; verified locally over HTTP, not production-ready                           |
| Migration status against the configured PostgreSQL instance                                    | Five migrations found; configured schema reports up to date; fresh-database initialization unverified |
| Local PostgreSQL/Redis-to-worker integration                                                   | Verified once through API, outbox, BullMQ, inbox, findings and API detail                             |
| Browser E2E and rendered scan-result flow                                                      | Not verified                                                                                          |
| Production deployment, proxy routing and backup/restore                                        | Not attempted                                                                                         |

## Components

- `packages/database/prisma/schema.prisma` and its migrations define the outbox, inbox and worker dead-letter records.
- `packages/outbox` provides transactional event insertion, atomic dispatcher claims, BullMQ queue configuration and durable inbox transactions.
- `packages/redis` parses Redis URLs consistently for ioredis and BullMQ.
- `apps/api` validates and persists scan requests with the outbox event in one transaction, and exposes authenticated scan history/detail routes.
- `apps/worker` provides a polling dispatcher, validated BullMQ consumer runtime, secure URL fetching, deterministic analysis, finding persistence, graceful shutdown, dead-letter handling and an authorization-gated replay helper.

The Prisma models and migrations define matching tables, column types, UUIDv7 defaults, enum values, unique keys and indexes. SQL `CHECK` constraints intentionally supplement Prisma schema validation because Prisma schema syntax does not represent those checks. `@updatedAt` fields are populated by Prisma writes; the SQL migration does not add a database-side default for them. Prisma schema validation passed, and the configured database reports all five migrations up to date; fresh-database migration initialization was not tested.

## Event lifecycle

1. The application service performs business writes through the Prisma transaction client and inserts a versioned outbox event with `withOutboxTransaction`.
2. PostgreSQL commits both writes together. An exception rolls back both; queue publication does not happen inside the business transaction.
3. The dispatcher claims due `PENDING` events and expired `PROCESSING` leases in a short transaction with `FOR UPDATE SKIP LOCKED`, increments the attempt count and assigns a unique lease token.
4. It publishes outside the transaction using the outbox UUIDv7 as the BullMQ job ID. Queue acceptance is followed by a guarded PostgreSQL acknowledgement.
5. A worker validates the job name, versioned event type, stable ID, aggregate metadata, payload and occurrence time before dispatching to the registered `scan.requested.v1` consumer.
6. The consumer claims the scan, fetches the submitted HTTP(S) URL through the SSRF-conscious fetcher, derives static observations, evaluates deterministic rules and persists findings plus the risk assessment. The inbox insert and database changes commit together.
7. BullMQ retries transient processor errors. Exhausted or explicitly unrecoverable failures are retained in BullMQ and recorded in `worker_dead_letters`; a scan still in a non-terminal state is also marked `FAILED` with a generic safe failure message.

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
- `createWorkerRuntime().isReady()` exposes process readiness state. There is no worker HTTP health endpoint; the registered scan consumer is a local functional implementation, not a production deployment.

## Dead letters and recovery

- Publisher failures exhaust into the Outbox `DEAD` state.
- Consumer failures remain separate from publication status and are recorded by `(consumer_name, event_id)` in `worker_dead_letters`; the outbox event remains available as the source payload.
- When scan processing exhausts its retries, the worker conditionally transitions only non-terminal scans to `FAILED`; it does not overwrite scans already completed or failed.
- `replayWorkerDeadLetter` requires a caller-supplied authorization decision and actor ID, reuses the stable event/job ID, and marks a replay as `REPLAYED`. If the inbox already records successful processing, it marks the dead letter `RESOLVED` instead.
- There is no HTTP/admin endpoint for replay because the authorization and administration modules are not implemented. A caller must supply a real authorization policy; the helper does not grant authorization itself.
- If PostgreSQL is unavailable while recording a terminal failure, the worker logs the failure and BullMQ retains the failed job. This requires operational alerting and reconciliation.

## Testing and verification

The local HTTP integration used an in-memory email-delivery callback to create and verify one temporary account, logged in through the API, submitted `https://example.com/`, and retrieved the completed scan through the API. The scan had one persisted finding; its outbox event was `PUBLISHED`, its inbox record existed and its BullMQ job was `completed`. The temporary account, exact outbox/inbox/dead-letter rows and exact queue job were removed. This is an external HTTP-level check against a reserved example domain, not a browser E2E or a deterministic guarantee about future responses.

During the release-readiness check, the existing PostgreSQL, Redis and RustFS containers reported healthy. API liveness and readiness returned HTTP 200, with PostgreSQL and Redis healthy; the worker reported ready. Prisma validation passed and migration status reported five migrations with the configured schema up to date. No migration was applied and fresh-database initialization was not tested. Compose uses Windows-specific `D:/ThreatNexusData/...` bind mounts and requires local environment variables; review its data paths before using it on another machine.

The workspace test suite passed 283 tests. Build, lint, typecheck, formatting check and `git diff --check` passed.

Browser E2E and rendered-result verification were not performed. The deployment provider is undecided, and no production deployment, reverse-proxy routing, application images or backup/restore test were attempted. See [Release Readiness](../release-readiness.md) for the current deployment and demo checklist.

## Known limitations

- The implemented consumer performs static URL analysis only; it is not the full planned AI, threat-intelligence, image or message-analysis system.
- Public registration and production email delivery are not wired into the API; account creation is currently an internal module requiring an email-delivery adapter.
- S3-compatible storage configuration is required, but no application storage client or feature is wired into the scan path.
- The worker has no HTTP health endpoint. Readiness is available only within the worker runtime and through startup logging.
- Replay is a library helper, not an authenticated administrative endpoint or operator interface. A caller must supply a real authorization policy; the helper does not grant authorization itself.
- Dead-letter persistence depends on PostgreSQL availability; a persistence failure is logged and requires reconciliation from BullMQ's retained failed job.
- Inbox/dead-letter retention and cleanup periods have not been defined. Records must not be deleted until an approved retention policy exists.
- Fresh-database initialization, browser E2E, production deployment, proxy routing and backup/restore have not been verified.

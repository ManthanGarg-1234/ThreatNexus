# ThreatNexus Phase 7 Completion Plan

**Status:** CONSOLIDATED — existing contract reconciled with source/test evidence
**Phase contract:** [phase-7-implementation-contract.md](../implementation/phase-7-implementation-contract.md)
**Architecture:** [transactional-outbox.md](../architecture/transactional-outbox.md)

## 1. Completion boundary

Phase 7 has two distinct boundaries:

1. **Infrastructure completion:** outbox, inbox, dispatcher, BullMQ, worker runtime, recovery, replay primitives, and live operational verification.
2. **Business integration:** approved Identity, Scan Management, event, and consumer contracts plus at least one end-to-end scan workflow.

No claim of business Phase 7 completion is valid while the consumer registry is empty.

## 2. Workstream evidence

| Workstream             | Definition of done                                              | Existing evidence                                              | Remaining evidence                                        |
| ---------------------- | --------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| A Static checks        | Schema/source consistency and static quality gates pass         | Schema validation, lint, typecheck, format and diff check pass | Evidence record update                                    |
| B Dispatcher hardening | Atomic claims, leases, retries and stable job identity verified | Source and unit tests pass                                     | Live PostgreSQL and concurrent dispatcher test            |
| C Inbox                | Duplicate/inbox transaction behavior verified                   | Unit tests pass                                                | Real PostgreSQL transaction and concurrency test          |
| D DLQ/lifecycle        | Terminal failure persisted, surfaced and shutdown-safe          | Unit tests and source exist                                    | Live DB failure injection and operator evidence           |
| E Replay               | Replay decisions and stable identity verified                   | Unit tests pass                                                | Live replay and authorization policy test                 |
| F Worker lifecycle     | Startup, cancellation, shutdown and cleanup verified            | Unit tests pass                                                | Live BullMQ startup, cancel and 30-second shutdown test   |
| G Live integration     | PostgreSQL, Redis and BullMQ operate together                   | Not available                                                  | Applied migrations plus real dispatcher/worker round trip |
| H Acceptance evidence  | Decisions and evidence reconciled                               | This plan and existing Phase 7 docs                            | Run record and sign-off                                   |

## 3. Blocked decisions

Before business integration:

- `B-01` trusted principal and service identity
- `B-02` submission authorization and ownership
- `B-03` scan domain model and lifecycle
- `B-04` scan API contract
- `B-05` versioned event and correlation contract
- `B-06` consumer orchestration
- `B-07` retry/reanalysis policy
- `B-08` replay authorization and retention
- `B-09` live operational environment

No replay HTTP endpoint may be added based only on the low-level replay helper.

## 4. Infrastructure acceptance

- Prisma migration applies successfully to a disposable/approved PostgreSQL database.
- Concurrent dispatchers claim disjoint events with `FOR UPDATE SKIP LOCKED`.
- Lease expiry and maximum-attempt transitions are real-database verified.
- BullMQ receives stable event UUID job IDs.
- Worker validates type, version, event ID and queue identity.
- Duplicate consumer delivery leaves only one committed business effect.
- Inbox marker and business write share one transaction.
- shutdown waits/drains work and observes or reports dead-letter write failure.
- BullMQ publication failure and acknowledgement-failure retry behavior are verified separately.
- live test evidence identifies the environment, migration state and test result without secrets.

## 5. Business acceptance

- identity and resource authorization are approved and implemented
- a scan domain persistence contract exists
- scan submission API and response contracts exist
- event envelope and correlation contract exists
- at least one approved scan submission is persisted with an atomic outbox record
- approved consumer performs idempotent business effects
- persisted API state is authoritative
- partial and terminal failures are accurate
- reanalysis is immutable
- no raw submission or credentials appear in queue payload or logs

## 6. Precise next sequence

1. Resolve and approve the Identity and Scan Management contracts.
2. Restore/provision Docker and required environment variables outside source files.
3. Apply migrations to an isolated database and record migration evidence.
4. Run real PostgreSQL, Redis, and BullMQ integration tests.
5. Add one versioned scan event and one approved consumer.
6. Implement one end-to-end scan workflow.
7. Add authorization and recovery evidence.
8. Update this plan and mark workstream H complete.

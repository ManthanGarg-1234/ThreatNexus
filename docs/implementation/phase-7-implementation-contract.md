# ThreatNexus Phase 7 Implementation Contract

- **Project:** ThreatNexus
- **Release:** Release 1
- **Phase:** 7 — Asynchronous Processing and Scan Workflow Integration
- **Status:** PROPOSED — Derived from the accepted architecture baseline
- **Authority:** Existing accepted architecture documentation
- **Scope:** Implementation guidance for Phase 7 only

---

## 1. Purpose

This document establishes a bounded implementation contract for Phase 7.

The original numbered module specifications referenced by `docs/modules/README.md` are not present in the available repository, Git history, backups, or remote branches examined during this work.

This document does not claim to reproduce or replace those specifications.

It derives the minimum implementation requirements from the architecture documentation already present in the repository. Any decision not supported by that documentation is explicitly identified as unresolved or blocked.

No missing business rule, identity model, authorization policy, or public API behavior may be silently invented to make implementation progress.

## 2. Source of Truth

The following existing documents provide the architectural basis:

- `docs/architecture/backend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/detection-engine-architecture.md`
- `docs/architecture/transactional-outbox.md`
- `docs/architecture/security-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/architecture/README.md`
- `docs/modules/README.md`

Where a requirement is not established by these documents, implementation must remain blocked until the decision is documented and approved.

The existing architecture baseline remains authoritative. This contract does not authorize a change to the modular monolith, database strategy, queue technology, authentication model, or module ownership boundaries.

## 3. Phase 7 Objective

Deliver a reliable asynchronous processing foundation that can eventually support the ThreatNexus scan lifecycle.

The intended high-level flow is:

1. An authorized application service validates a request.
2. The owning business module persists its business state.
3. The same database transaction records a versioned outbox event.
4. A dispatcher claims committed outbox events and publishes jobs to BullMQ.
5. A worker validates the job contract and resolves the registered consumer.
6. The consumer performs its business operation idempotently.
7. The inbox record and database-side business effects commit atomically.
8. Processing outcomes are persisted by their owning modules.
9. Failures are retried within defined limits or moved to controlled dead-letter handling.
10. The API exposes authoritative persisted state; real-time delivery remains supplementary.

This is the target architecture, not a claim that the complete scan workflow currently exists.

## 4. Scope

### 4.1 Included

- PostgreSQL transactional outbox infrastructure.
- Atomic business-write and outbox-write support.
- Outbox event claiming, leases, publication, and bounded retry.
- BullMQ queue integration.
- Versioned worker job validation.
- Inbox-based consumer idempotency.
- Worker runtime lifecycle and graceful shutdown.
- Dead-letter persistence and controlled recovery primitives.
- Scan workflow integration after its domain and authorization contracts are approved.
- Automated unit, integration, and operational verification.

### 4.2 Excluded

Unless separately approved through the relevant module contract or architecture decision, Phase 7 does not authorize:

- Replacing the modular monolith with microservices.
- Introducing Kubernetes or a service mesh.
- Creating a new authentication or identity implementation by assumption.
- Allowing anonymous scan submissions.
- Accepting a caller-supplied `userId` as proof of identity.
- Treating a nullable user reference as an anonymous-submission policy.
- Allowing workers to impersonate human users.
- Moving business ownership into the worker runtime.
- Executing URL JavaScript or bypassing SSRF restrictions.
- Executing submitted email attachments.
- Storing raw submissions in queue payloads or analytics.
- Treating queue acknowledgement as proof of business completion.
- Overwriting historical assessments during reanalysis.
- Exposing an administrative dead-letter replay API before authorization requirements exist.

## 5. Existing Implementation Baseline

The repository currently contains infrastructure work for:

- `OutboxEvent` persistence.
- `InboxEvent` persistence.
- `WorkerDeadLetter` persistence.
- Outbox transaction helper.
- Outbox dispatcher and queue integration.
- Worker job-contract validation.
- Worker runtime and recovery primitives.
- An intentionally empty consumer registry.

The current consumer registry has no business handlers. The worker must not be treated as a completed scan processor.

The existing implementation must be re-inspected and verified against the acceptance criteria in this contract. The presence of source files or historical test results alone does not establish current verification.

The following are not established as complete:

- Scan domain persistence and lifecycle.
- Identity and authorization integration.
- Scan submission API.
- Versioned scan business event contract.
- Actual scan-processing consumers.
- Detection orchestration and result persistence.
- End-to-end database, Redis, dispatcher, and worker integration.
- Operational recovery through an authorized application interface.

## 6. Module Ownership Boundaries

| Responsibility                                                                     | Owning area                       |
| ---------------------------------------------------------------------------------- | --------------------------------- |
| Accounts, authentication, sessions, roles, permissions, consent                    | Identity and Access               |
| Scan submission, scan lifecycle, status history, retry and reanalysis coordination | Scan Management                   |
| URL, message, email and screenshot analysis                                        | Respective detection capabilities |
| Evidence provenance and protected evidence storage                                 | Evidence Management               |
| Risk assessment and assessment history                                             | Risk Assessment                   |
| Report snapshots                                                                   | Reporting                         |
| User-facing notification records and delivery                                      | Notifications                     |
| Outbox, inbox, queue dispatch and worker execution infrastructure                  | Platform infrastructure           |

The worker is execution infrastructure. It does not become the owner of scans, findings, evidence, assessments, or authorization decisions.

A consumer must call the owning module's application/service boundary rather than directly taking ownership of another module's business data.

## 7. Event and Transaction Requirements

### 7.1 Atomic publication intent

A business operation that requires asynchronous processing must persist its business state and its outbox event in the same PostgreSQL transaction.

A transaction must not commit a business operation that requires asynchronous work without its corresponding outbox record.

A queue job must not be published before the database transaction commits.

### 7.2 Event contract

Every event must have:

- A versioned event type.
- A stable event identifier.
- An aggregate type and aggregate identifier.
- An occurrence timestamp.
- A JSON-object payload with a documented schema.
- A defined consumer and idempotency strategy.

The backend architecture also requires correlation identifiers for traceability. The current worker event envelope must be checked for this requirement. The correlation identifier's location and propagation rules must be explicitly decided before the business event contract is frozen.

Event payloads must be minimal. They must not contain passwords, authentication tokens, credentials, or unnecessary personal data. Raw submitted content must not be copied into queue payloads.

Unsupported event versions must fail safely rather than being interpreted as a different version.

### 7.3 Delivery guarantees

The system provides at-least-once delivery, not exactly-once execution.

Consumers must tolerate duplicate delivery.

The stable event identifier must be used consistently across outbox publication, queue jobs, and inbox idempotency.

A duplicate event already committed to the inbox must not repeat its database-side business effects.

### 7.4 Transactional consumer behavior

The inbox marker and database-side business effects must be committed atomically.

External irreversible effects must not occur inside the inbox transaction. Such effects require an independently designed idempotent delivery mechanism or another outbox-backed operation.

Queue acknowledgement must occur only after the consumer operation has reached its defined terminal handling path.

## 8. Worker Runtime Requirements

The worker runtime must:

- Validate the job envelope before invoking a handler.
- Verify the queue job identity against the event identity.
- Resolve only explicitly registered, version-compatible handlers.
- Reject unknown event types safely.
- Apply bounded concurrency and execution timeouts.
- Support cancellation and graceful shutdown.
- Preserve idempotency under retries and duplicate delivery.
- Persist terminal failure information durably before treating dead-letter handling as successful.
- The current runtime only attempts this persistence for terminal failures with valid event metadata. Its database-upsert error is logged and suppressed; this is a known reliability gap, not verified durable handling.
- Avoid logging secrets or raw submitted content.
- Avoid claiming successful business completion when only queue publication succeeded.

A worker with no registered business handler must not silently start as if it can process business events.

## 9. Retry and Dead-Letter Requirements

Retries must be bounded and use backoff.

Permanent validation or policy failures must not be retried indefinitely.

Terminal failures must preserve sufficient safe diagnostic information for investigation.

Dead-letter persistence failures must not be silently treated as successful handling. The implementation must define how persistence failures are surfaced, alerted, and recovered without losing the failure evidence.

Malformed or incomplete event metadata must have an explicit failure-handling path. A terminal failure that cannot be represented by the current dead-letter schema must not be reported as durably recorded.

Dead-letter replay must be:

- Authorized by an explicit permission check.
- Auditable.
- Idempotent.
- Restricted to a defined event and consumer contract.
- Protected against accidental duplicate business effects.

The existence of a low-level replay helper does not authorize an administrative HTTP endpoint.

Retention periods, replay limits, operator permissions, and resolution procedures must be confirmed before production operational policies are considered complete.

## 10. Scan Workflow Integration Boundaries

The architecture describes four scan submission categories:

1. URL or website.
2. Suspicious message.
3. Email.
4. Screenshot or image.

The scan workflow must preserve the distinction between submission, processing state, findings, evidence, assessment, and review state.

The documented processing states are:

- `QUEUED`
- `VALIDATING`
- `PROCESSING`
- `COMPLETED`
- `FAILED`
- `CANCELLED`

The documented review states are:

- `UNREVIEWED`
- `PENDING_REVIEW`
- `ANALYST_REVIEWED`
- `CONFIRMED`
- `DISPUTED`

Risk levels are:

- `INFORMATIONAL`
- `LOW`
- `MEDIUM`
- `HIGH`
- `CRITICAL`

Risk score, confidence, evidence strength, and verification status remain distinct concepts. `INSUFFICIENT_DATA` is not a risk level.

Reanalysis must create a new immutable processing/assessment history rather than overwrite a previous assessment.

Partial results and provider failures must not be represented as a clean or safe verdict.

These requirements do not authorize creation of scan tables, actor references, submission endpoints, or state transitions without first defining their domain contracts.

## 11. Security and Privacy Constraints

All Phase 7 work must preserve the existing security baseline.

In particular:

- Authorization must be enforced at the service/resource boundary.
- Middleware authentication alone does not establish resource authorization.
- Access to private scan history must be ownership- or policy-checked.
- Analyst access must follow the approved assignment/sharing model.
- Administrative access must be explicitly scoped and authorized.
- System actors must use explicit service identities and must not impersonate human users.
- Frontend route guards are not security boundaries.
- Queue payloads must not expose raw submissions or credentials.
- Logs and telemetry must not leak sensitive submission content.
- Evidence objects remain private and subject to the established storage controls.

The system must not introduce anonymous submission behavior by inference.

## 12. Explicit Blockers and Unresolved Decisions

The following decisions are not sufficiently specified to implement safely:

| ID   | Unresolved area                             | Required resolution                                                                              |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| B-01 | Identity persistence and principal contract | Define trusted actor/principal representation and service identity contract.                     |
| B-02 | Scan submission authorization               | Define permitted actors, ownership, and whether any anonymous flow exists.                       |
| B-03 | Scan domain model                           | Define scan, submission, status history, processing run, and ownership relationships.            |
| B-04 | Scan API contract                           | Define routes, request schemas, response schemas, authorization, and rate limits.                |
| B-05 | Scan event contract                         | Define event names, versions, payload schemas, correlation propagation, and compatibility rules. |
| B-06 | Consumer orchestration                      | Define handler ownership, task dependencies, workflow completion, and partial-result semantics.  |
| B-07 | Retry and reanalysis policy                 | Define user/operator permissions, retry eligibility, limits, and audit behavior.                 |
| B-08 | Dead-letter operations                      | Define authorized operators, replay limits, retention, and resolution policy.                    |
| B-09 | Operational verification                    | Verify migrations and live PostgreSQL/Redis/BullMQ/worker behavior in the supported environment. |

No implementation may bypass these blockers by inventing defaults that affect identity, authorization, user-visible behavior, or persisted business semantics.

## 13. Phase 7 Work Breakdown

Task identifiers follow the repository convention `TL-R1-PXX-YYY`.

| Task          | Description                                                              | Initial status |
| ------------- | ------------------------------------------------------------------------ | -------------- |
| TL-R1-P07-001 | Establish and review this bounded implementation contract                | IN_REVIEW      |
| TL-R1-P07-002 | Audit and verify existing outbox/inbox/worker infrastructure             | NOT_STARTED    |
| TL-R1-P07-003 | Resolve event envelope, correlation, and versioning contract             | BLOCKED        |
| TL-R1-P07-004 | Define required Identity and Scan Management interfaces                  | BLOCKED        |
| TL-R1-P07-005 | Define scan persistence and lifecycle integration                        | BLOCKED        |
| TL-R1-P07-006 | Implement approved scan event producer and consumer                      | BLOCKED        |
| TL-R1-P07-007 | Implement approved workflow orchestration and result persistence         | BLOCKED        |
| TL-R1-P07-008 | Verify end-to-end database, Redis, queue, and worker behavior            | BLOCKED        |
| TL-R1-P07-009 | Verify failure recovery, idempotency, security, and operational behavior | BLOCKED        |

A blocked task must not be marked ready or implemented by silently assuming its unresolved requirements.

## 14. Acceptance Criteria

Phase 7 cannot be marked complete until all applicable criteria below are satisfied.

### Infrastructure

- [ ] Prisma schema and migrations are valid and consistent.
- [ ] Outbox transaction writes are atomic with business writes.
- [ ] Dispatcher claims events safely under concurrent execution.
- [ ] Lease expiry and retry behavior are verified.
- [ ] BullMQ publication uses stable event identifiers.
- [ ] Worker validates event and queue identity.
- [ ] Inbox deduplication is verified against a real database.
- [ ] Database-side consumer effects and inbox markers are atomic.
- [ ] Worker shutdown and cancellation are verified.
- [ ] Dead-letter persistence and controlled recovery are verified.
- [ ] Invalid or incomplete event metadata has a tested terminal-failure handling path.
- [ ] Dead-letter database-upsert failures are tested and surfaced without being silently treated as successful persistence.
- [ ] Shutdown behavior is tested when dead-letter persistence fails, including whether the failure is observable to the runtime operator.

### Business integration

- [ ] Identity and actor contracts are approved.
- [ ] Scan Management ownership and persistence contracts are approved.
- [ ] Scan API authorization and validation are approved.
- [ ] Versioned scan event contracts are documented.
- [ ] At least one approved end-to-end scan workflow is implemented.
- [ ] All supported scan categories have explicitly defined handling or documented deferral.
- [ ] Processing and review states follow approved transition rules.
- [ ] Findings, evidence, and assessments are persisted by their owning modules.
- [ ] Reanalysis preserves immutable history.
- [ ] Partial failures are represented accurately.

### Security and operations

- [ ] Unauthorized actors cannot submit, access, retry, reanalyse, or replay outside their permissions.
- [ ] No caller-supplied identity is trusted as authentication.
- [ ] No unapproved anonymous submission path exists.
- [ ] Queue payloads and logs do not expose prohibited sensitive content.
- [ ] Retry and dead-letter behavior is bounded and auditable.
- [ ] Live integration tests pass against the supported PostgreSQL and Redis environment.
- [ ] Relevant regression tests, lint, typecheck, formatting, and migration checks pass.
- [ ] Known limitations and operational procedures are documented.

A task may be marked `VERIFIED` only when its acceptance criteria have passed and completion evidence is recorded.

## 15. Verification Policy

Verification must distinguish:

1. Source inspection.
2. Unit tests.
3. Database integration tests.
4. Redis/BullMQ integration tests.
5. End-to-end workflow tests.
6. Security and authorization tests.
7. Operational recovery tests.

A mocked unit test does not prove live database or queue integration.

A successful migration validation does not prove that a migration was applied to the intended database.

A successful queue publication does not prove that business processing completed.

All verification must be performed against the intended environment without destructive resets, volume deletion, or modification of unrelated project data.

## 16. Change Control

This contract is a bounded implementation basis, not permission to change the approved architecture.

Any newly discovered requirement that affects identity, authorization, scan ownership, public APIs, data retention, or business semantics must be documented and reviewed before implementation.

If original module specifications are later recovered, they must be compared against this contract. Conflicts must be resolved explicitly; this document must not override an approved module specification.

Implementation changes must preserve existing uncommitted work and must be reviewed before staging or committing.

## 17. Current Phase Assessment

**Phase 7 status: INCOMPLETE.**

The repository contains asynchronous infrastructure implementation, but the business consumer registry is empty and the scan workflow is not established end to end.

The next engineering step is to audit and verify the existing infrastructure, then resolve the event contract and domain-interface blockers in dependency order.

No claim of end-to-end scan processing, production readiness, or full Phase 7 completion is made by this document.

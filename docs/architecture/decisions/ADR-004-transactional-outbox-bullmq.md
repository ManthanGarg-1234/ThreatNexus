# ADR-004: Transactional Outbox with Redis and BullMQ

## Status

Accepted

## Context

ThreatNexus performs asynchronous operations such as scan processing, detection, AI orchestration, report generation, notifications and external intelligence lookups.

These operations must not unnecessarily block API requests. They also require retries, failure handling, idempotency and operational visibility.

A direct database transaction followed by an independent queue publish introduces a dual-write failure problem. The database operation may succeed while queue publication fails, or queue publication may succeed while the database transaction rolls back.

## Decision

ThreatNexus will use a **PostgreSQL transactional outbox integrated with Redis and BullMQ**.

When a business operation requires asynchronous work, the originating database transaction will persist the business changes and corresponding outbox event atomically.

A dispatcher will publish eligible outbox events to the appropriate BullMQ queues.

Workers will consume jobs asynchronously and use idempotent processing to tolerate duplicate delivery and retries.

The architecture will support:

- Versioned event and job contracts.
- Bounded retries with appropriate backoff.
- Job timeouts.
- Idempotency controls.
- Dead-letter handling for exhausted jobs.
- Queue and worker health monitoring.
- Controlled replay or recovery where permitted.
- Correlation between API requests, outbox events and worker executions.

Socket.IO may communicate progress to connected clients but will not become the authoritative job state store.

## Alternatives considered

### Direct queue publishing inside business operations

Not selected as the authoritative approach.

It cannot guarantee atomic consistency between database changes and queue publication.

### Synchronous processing in API requests

Not selected for long-running operations.

It would increase request latency and make resource-intensive workloads harder to isolate.

### Database polling without a dedicated job queue

Not selected as the complete asynchronous processing solution.

The outbox remains database-backed, but Redis and BullMQ provide the approved worker execution and job-management infrastructure.

### Distributed event streaming platform

Not selected for Release 1.

A larger event-streaming platform would introduce additional operational complexity without an established requirement.

## Consequences and trade-offs

### Positive consequences

- Reliable persistence of events alongside business transactions.
- Reduced risk of lost asynchronous work.
- Controlled background execution.
- Retry and failure-management capabilities.
- Separation between request processing and long-running workloads.
- Better operational monitoring and recovery.

### Negative consequences

- Additional dispatcher and worker infrastructure.
- Eventual consistency between submission and completion.
- Duplicate delivery must be expected and handled.
- Outbox cleanup and retention require governance.
- Queue outages can delay processing.

### Required controls

- Atomic outbox writes.
- Idempotent consumers.
- Versioned event contracts.
- Bounded retries and timeouts.
- Dead-letter handling.
- Queue monitoring and alerts.
- No sensitive raw submission content in job payloads unless explicitly required and protected.
- Reconciliation and recovery procedures.

## Related decisions and documentation

- System Architecture: `docs/architecture/system-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- API Contracts Architecture: `docs/architecture/api-contracts-architecture.md`
- Infrastructure Architecture: `docs/architecture/infrastructure-deployment-architecture.md`
- Observability Architecture: `docs/architecture/observability-architecture.md`
- Module 14: Notifications and Alert Management.
- Module 18: Observability and Reliability.
- Module 26: Integration Architecture.

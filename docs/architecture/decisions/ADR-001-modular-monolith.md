# ADR-001: Modular Monolith Architecture

## Status

Accepted

## Context

ThreatNexus requires multiple interconnected capabilities, including identity and access management, scan submission, detection, AI orchestration, threat intelligence, investigations, evidence management, reporting, notifications and administration.

These capabilities have distinct responsibilities but share important workflows, data relationships, authorization requirements and transactional boundaries.

A distributed microservices architecture would introduce additional infrastructure, network communication, deployment complexity, service discovery, distributed tracing and consistency challenges.

The initial product must support a controlled Release 1 implementation without introducing unnecessary operational complexity.

## Decision

ThreatNexus will use a **modular monolith** for its backend.

The backend will be organized into clearly separated business modules within a single application architecture.

The API and background worker will run as separate processes where appropriate while sharing the approved application modules, contracts and infrastructure.

Modules must expose explicit interfaces and avoid uncontrolled dependencies on other modules' internal implementation details.

The architecture must preserve the ability to extract individual modules into independent services later if measurable requirements justify doing so.

## Alternatives considered

### Microservices

Not selected for Release 1.

Independent services would introduce distributed communication and operational overhead before the product has demonstrated a need for independent service deployment or scaling.

### Unstructured monolithic application

Not selected.

A monolith without enforced module boundaries would make ownership, testing, dependency management and future maintenance more difficult.

### Serverless-first architecture

Not selected as the primary backend architecture.

It would introduce a different execution and operational model that is not part of the approved initial architecture.

## Consequences and trade-offs

### Positive consequences

- Simpler initial development and deployment.
- Easier implementation of workflows requiring database transactions.
- Shared contracts and infrastructure without network calls between internal modules.
- Clear module ownership and testing boundaries.
- Lower operational complexity for Release 1.
- Future extraction remains possible when justified.

### Negative consequences

- Modules share a deployment lifecycle.
- Poorly enforced boundaries can lead to tight coupling.
- Independent scaling of individual modules is limited within a shared process.
- A defect in shared application infrastructure can affect multiple modules.

### Required controls

- Explicit module interfaces.
- Controlled dependency direction.
- Module-level tests.
- Integration tests for cross-module workflows.
- Architecture documentation and dependency review.
- Background processing for workloads that should not block API requests.

## Related decisions and documentation

- System Architecture: `docs/architecture/system-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- Integration Architecture: `docs/architecture/api-contracts-architecture.md`
- Module 26: Integration Architecture.
- Module 28: Roadmap and Implementation Strategy.

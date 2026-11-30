# Architecture Decision Records

This directory contains the Architecture Decision Records (ADRs) for ThreatNexus.

ADRs document significant architectural decisions, the context in which they were made, the alternatives considered, and their consequences. They provide a durable record of architectural reasoning and help prevent accidental changes to approved design choices.

## ADR format

Each ADR follows this structure:

1. Title and decision identifier.
2. Status.
3. Context and problem statement.
4. Decision.
5. Alternatives considered.
6. Consequences and trade-offs.
7. Related decisions and documentation.

## Status definitions

- **Proposed:** Under consideration; not yet approved.
- **Accepted:** Approved and adopted.
- **Deprecated:** No longer recommended or applicable.
- **Superseded:** Replaced by a later ADR.

## Accepted decisions

| ADR                                                           | Decision                                                     | Status   |
| ------------------------------------------------------------- | ------------------------------------------------------------ | -------- |
| [ADR-001](./ADR-001-modular-monolith.md)                      | Modular monolith instead of microservices                    | Accepted |
| [ADR-002](./ADR-002-pnpm-monorepo.md)                         | pnpm monorepo and workspace structure                        | Accepted |
| [ADR-003](./ADR-003-postgresql-prisma.md)                     | PostgreSQL and Prisma data foundation                        | Accepted |
| [ADR-004](./ADR-004-transactional-outbox-bullmq.md)           | Transactional outbox with Redis and BullMQ                   | Accepted |
| [ADR-005](./ADR-005-evidence-first-hybrid-detection.md)       | Evidence-first hybrid detection                              | Accepted |
| [ADR-006](./ADR-006-isolated-url-analysis.md)                 | SSRF-resistant isolated URL analysis                         | Accepted |
| [ADR-007](./ADR-007-evidence-storage-integrity.md)            | Private object storage and tamper-evident evidence integrity | Accepted |
| [ADR-008](./ADR-008-authentication-and-authorization.md)      | Session security, refresh rotation and RBAC                  | Accepted |
| [ADR-009](./ADR-009-threat-intelligence-provider-adapters.md) | Provider-independent threat intelligence integrations        | Accepted |
| [ADR-010](./ADR-010-immutable-assessments-and-reanalysis.md)  | Immutable assessments and versioned reanalysis               | Accepted |

## Governance

- ADRs document approved architectural decisions; they do not independently authorize implementation changes.
- Existing accepted decisions must not be silently modified.
- A material change to an accepted decision requires a new ADR explaining the replacement or superseding decision.
- ADRs must remain consistent with the architecture documentation and approved module specifications.
- Implementation details may evolve without creating a new ADR when the underlying architectural decision remains unchanged.
- Security, privacy, reliability and operational consequences must be documented where relevant.

## Scope

These ADRs record decisions for ThreatNexus Release 1 architecture. They do not imply that every planned Release 2 or Release 3 capability has been implemented.

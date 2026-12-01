# ThreatNexus Implementation Documentation

**Project:** ThreatNexus
**Release:** Release 1
**Status:** Index

## Purpose

This directory manages the engineering work required to implement approved ThreatNexus specifications.

It provides traceability between requirements, implementation tasks, dependencies, verification, and completed work.

## Backlog Standards

Implementation tasks use the identifier format:

`TL-R1-PXX-YYY`

Where:

- `TL` identifies ThreatNexus.
- `R1` identifies Release 1.
- `PXX` identifies the implementation phase.
- `YYY` is the task sequence within that phase.

## Priority Levels

| Priority | Meaning                                                    |
| -------- | ---------------------------------------------------------- |
| P0       | Critical; blocks the release or creates unacceptable risk. |
| P1       | High priority; required for core release functionality.    |
| P2       | Normal priority; important but not immediately blocking.   |
| P3       | Low priority; deferrable or quality improvement.           |

## Task Statuses

Use only the following standard statuses:

- `NOT_STARTED`
- `READY`
- `IN_PROGRESS`
- `BLOCKED`
- `IN_REVIEW`
- `VERIFIED`
- `DEFERRED`

A task is not `VERIFIED` merely because its code has been written.

Verification requires the task's defined acceptance criteria and relevant tests to pass.

## Task Definition Requirements

Each implementation task should include:

1. Task identifier and title.
2. Priority.
3. Current status.
4. Related module specifications.
5. Dependencies and blockers.
6. Scope and expected outcome.
7. Files or components affected, when known.
8. Implementation requirements.
9. Security and privacy considerations.
10. Acceptance criteria.
11. Verification commands or test requirements.
12. Completion evidence.

Effort estimates are approximate planning aids and must not replace technical inspection.

## Development Rules

- Follow approved module specifications.
- Preserve established API and event contracts.
- Avoid unrelated changes within focused tasks.
- Do not introduce unnecessary parallel work before dependencies and interfaces stabilize.
- Verify changes before marking tasks complete.
- Create a Git commit after each completed and verified development phase.
- Document blockers instead of silently bypassing requirements.

## Traceability

Every implementation task should reference the relevant module specification and, where applicable, an architecture decision record.

The backlog must distinguish between implemented, tested, verified, and deferred work.

## Related Documentation

- [Project Overview](../../README.md)
- [Architecture Documentation](../architecture/README.md)
- [Module Specifications](../modules/README.md)
- [Transactional Outbox and Worker Runtime](../architecture/transactional-outbox.md)
- [Phase 7 Implementation Contract](phase-7-implementation-contract.md)
- [Master Planning Blueprint](../planning/master-blueprint.md)
- [Gap and Open-Decision Register](../planning/gap-register.md)

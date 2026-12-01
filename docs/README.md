# ThreatNexus Documentation

This directory contains the technical documentation, approved specifications, architecture decisions, and implementation planning materials for ThreatNexus.

The repository documentation is the source of truth for approved project requirements and engineering decisions.

## Documentation Sections

| Directory                                     | Purpose                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| [`architecture/`](architecture/README.md)     | System architecture, technical design, infrastructure, and architecture decisions. |
| [`modules/`](modules/README.md)               | Functional and technical specifications for individual platform modules.           |
| [`implementation/`](implementation/README.md) | Development backlog, task dependencies, priorities, and acceptance criteria.       |
| [`planning/`](planning/master-blueprint.md)   | Consolidated planning baseline, gap register, and Phase 7 completion plan.         |

## Canonical Planning Documents

- [Master Planning Blueprint](planning/master-blueprint.md)
- [Gap and Open-Decision Register](planning/gap-register.md)
- [Phase 7 Completion Plan](planning/phase-7-plan.md)

## Documentation Principles

1. Approved architectural decisions must be documented and version-controlled.
2. Finalized specifications must not be silently changed during implementation.
3. Proposed changes must be explicitly identified and reviewed.
4. Implementation documentation must distinguish planned, in-progress, verified, and deferred work.
5. Documentation must describe actual implementation status accurately.
6. Security-sensitive decisions must include their rationale and relevant constraints.
7. Related documents should link to one another instead of duplicating large sections.

## Document Status

Documents should use one of the following statuses where applicable:

- **DRAFT** — Under preparation.
- **IN_REVIEW** — Awaiting review or approval.
- **APPROVED** — Formally approved.
- **LOCKED** — Finalized; changes require an explicit review.
- **SUPERSEDED** — Replaced by a newer approved document.

## Change Management

Changes to approved or locked specifications require:

- Identification of the affected decision or requirement.
- A clear explanation of why the change is necessary.
- Impact analysis covering dependent modules and interfaces.
- Explicit approval before implementation.
- Updated documentation and traceability.

## Related Documentation

- [Project Overview](../README.md)
- [Architecture Documentation](architecture/README.md)
- [Module Specifications](modules/README.md)
- [Implementation Planning](implementation/README.md)

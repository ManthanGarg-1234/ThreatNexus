# Architecture Documentation

**Project:** ThreatNexus  
**Documentation Area:** System Architecture  
**Status:** Documentation Index

## Purpose

This directory contains the technical architecture and engineering design documentation for ThreatNexus.

It explains how the platform is structured, how its components interact, and which technical constraints govern implementation.

## Architecture Scope

Architecture documentation covers:

1. System architecture and component boundaries.
2. Frontend application architecture and navigation.
3. Backend modular monolith and module ownership.
4. Database architecture and data ownership.
5. API contracts and integration patterns.
6. Background processing and event-driven workflows.
7. Detection, classification, and risk assessment architecture.
8. AI orchestration and evaluation.
9. Threat intelligence integrations.
10. Evidence storage and custody.
11. Authentication, authorization, and security.
12. Infrastructure, deployment, and observability.
13. Testing and quality engineering.
14. Architecture decisions and technical trade-offs.

## Approved Architectural Baseline

The current approved baseline includes:

- React, Vite, and JavaScript frontend.
- Node.js and Express modular monolith backend.
- PostgreSQL and Prisma ORM.
- Redis and BullMQ for asynchronous processing.
- Socket.IO for supported real-time delivery.
- S3-compatible object storage.
- pnpm monorepo.
- Docker-based local infrastructure.
- OpenAPI 3.1 API documentation.

Refer to the root [README](../../README.md) for the technology overview.

## Architecture Decision Records

Significant architectural decisions should be recorded as Architecture Decision Records (ADRs).

Each ADR should contain:

- ADR identifier and title.
- Status.
- Context and problem.
- Decision.
- Alternatives considered.
- Consequences and trade-offs.
- Related decisions and documentation.

Suggested naming convention:

`ADR-NNN-short-decision-title.md`

Example:

`ADR-001-modular-monolith.md`

ADR statuses:

- PROPOSED
- ACCEPTED
- REJECTED
- SUPERSEDED

## Change Control

Approved architecture decisions must not be changed implicitly.

A proposed change must identify affected modules, contracts, infrastructure, security requirements, and implementation tasks before approval.

This directory is the authoritative location for architecture decisions.

The [Transactional Outbox and Worker Runtime](transactional-outbox.md) document records the current asynchronous-delivery implementation and its limitations.

Planning consolidation and unresolved decisions are maintained in the [Master Planning Blueprint](../planning/master-blueprint.md), [Gap and Open-Decision Register](../planning/gap-register.md), and [Phase 7 Completion Plan](../planning/phase-7-plan.md).

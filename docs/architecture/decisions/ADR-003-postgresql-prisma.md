# ADR-003: PostgreSQL and Prisma Data Foundation

## Status

Accepted

## Context

ThreatNexus must manage structured and interconnected information, including:

- User identities, roles and permissions.
- Scan submissions and analysis histories.
- Detection findings and risk assessments.
- Threat intelligence indicators and provider observations.
- Investigations, tasks and conclusions.
- Evidence metadata and integrity records.
- Reports, notifications and audit events.
- Background job coordination and transactional outbox records.

The platform requires reliable transactions, relational integrity, indexing, controlled schema evolution and support for selected semi-structured data.

A consistent data access strategy is necessary across the API and worker applications.

## Decision

ThreatNexus will use:

- **PostgreSQL** as its primary relational database.
- **Prisma** as its ORM, schema management and migration foundation.
- One shared PostgreSQL database schema for the initial modular monolith, with clear module ownership of tables and data responsibilities.

The Prisma schema will be the source of truth for application data models and database migrations.

The data model will use UUIDv7 identifiers where approved.

JSONB will be used selectively when the data structure genuinely requires flexible representation. It must not replace relational modeling where structured relationships and constraints are appropriate.

Foreign keys and database constraints will be applied selectively according to documented ownership, lifecycle and integrity requirements.

Immutable histories and assessment records must preserve the historical state needed for investigation and auditability.

## Alternatives considered

### MongoDB as the primary database

Not selected.

The approved data architecture relies on relational relationships, transactional workflows, structured constraints and consistent data integrity.

### Multiple databases for individual modules

Not selected for Release 1.

The modular monolith uses one shared PostgreSQL database schema with module-owned data responsibilities. Separate databases would add unnecessary coordination and operational complexity at this stage.

### Raw SQL without an ORM as the primary data layer

Not selected.

Prisma provides the approved schema and migration workflow. Carefully controlled SQL may still be used where a documented database operation requires capabilities beyond the ORM abstraction.

### Multiple competing schema-management tools

Not selected.

Prisma remains the authoritative schema and migration workflow to avoid conflicting sources of truth.

## Consequences and trade-offs

### Positive consequences

- Strong relational modeling.
- Transactional consistency.
- Mature indexing and query capabilities.
- Structured schema evolution.
- Shared data foundation for API and worker processes.
- Support for relational and selectively semi-structured data.

### Negative consequences

- Shared database capacity can become a contention point.
- Poorly designed queries and indexes can affect multiple modules.
- A shared schema requires strict ownership boundaries.
- ORM abstractions may not cover every advanced database operation.

### Required controls

- Module-owned tables and documented data responsibilities.
- Reviewed and version-controlled Prisma migrations.
- Query and index performance monitoring.
- Transaction boundary review.
- Controlled use of JSONB.
- Backup and restoration procedures.
- Data retention and deletion policies.
- Tests for migration compatibility and data integrity.

## Related decisions and documentation

- Data Architecture: `docs/architecture/data-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- Infrastructure and Deployment Architecture: `docs/architecture/infrastructure-deployment-architecture.md`
- Module 25: Database Architecture.
- Module 26: Integration Architecture.

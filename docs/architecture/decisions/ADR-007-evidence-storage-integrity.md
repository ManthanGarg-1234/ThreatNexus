# ADR-007: Private Object Storage and Tamper-Evident Evidence Integrity

## Status

Accepted

## Context

ThreatNexus processes user-submitted screenshots, email files, reports and other investigation evidence.

Evidence must remain confidential, accessible only to authorized users, and protected against unauthorized modification or deletion.

Investigation workflows also require the ability to establish whether evidence has changed since ingestion and to preserve an auditable history of evidence access and handling.

Ordinary application database storage is not appropriate for all uploaded binary content, while unrestricted object storage would create confidentiality and integrity risks.

## Decision

ThreatNexus will use **private S3-compatible object storage** for uploaded evidence and generated artifacts where appropriate.

PostgreSQL will retain evidence metadata, ownership, authorization relationships, lifecycle information, cryptographic hashes and audit references.

Evidence storage must implement:

- Private-by-default object access.
- Authorization-controlled access through application services.
- File-type allowlisting and signature validation.
- File-size limits.
- Malware scanning and quarantine.
- Cryptographic integrity hashes.
- Controlled retention and deletion.
- Audited evidence access.
- Legal-hold support where applicable.
- Tamper-evident append-only evidence and audit records.

Evidence integrity will use a hash-chain approach with independent checkpoints.

Hash chains must not be treated as sufficient protection against an attacker who can rewrite the entire chain. Independent checkpoints and restricted administrative access are required to strengthen tamper detection.

Evidence content must remain distinct from analyst conclusions and assessment results.

## Alternatives considered

### Store all binary evidence directly in PostgreSQL

Not selected as the primary storage strategy.

Large binary objects would unnecessarily increase database storage and operational pressure.

### Public object storage

Not selected.

Investigation evidence and personal submissions must not be publicly accessible by default.

### Application-managed local filesystem as permanent storage

Not selected for the target architecture.

It would complicate durable storage, controlled access, backup and recovery across application instances.

### Hashing without audit history

Not selected.

A hash alone does not establish the history of access, custody or administrative actions.

## Consequences and trade-offs

### Positive consequences

- Separation of structured metadata and binary content.
- Private evidence storage.
- Better integrity verification.
- Auditable access history.
- Controlled retention and deletion.
- Support for evidence handling in investigations.

### Negative consequences

- Additional object-storage infrastructure.
- Storage lifecycle and backup management complexity.
- Malware scanning adds processing latency.
- Hash-chain maintenance and checkpointing require careful implementation.
- Recovery must coordinate database metadata and object storage.

### Required controls

- Private buckets and restricted credentials.
- Authorization checks for every evidence access.
- File signature and content validation.
- Malware quarantine.
- Integrity verification.
- Append-only audit records.
- Independent integrity checkpoints.
- Retention and legal-hold enforcement.
- Audited administrative access.
- Backup and restoration testing.

## Related decisions and documentation

- Data Architecture: `docs/architecture/data-architecture.md`
- Security Architecture: `docs/architecture/security-architecture.md`
- Infrastructure Architecture: `docs/architecture/infrastructure-deployment-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- Module 12: Evidence Management.
- Module 13: Reporting and Export Management.
- Module 16: Security and Privacy Architecture.

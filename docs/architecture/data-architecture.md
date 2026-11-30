# ThreatNexus Data Architecture and Persistence Design

| Metadata              | Value                                |
| --------------------- | ------------------------------------ |
| Document ID           | `TN-ARCH-DATA`                       |
| Project               | ThreatNexus                          |
| Brand descriptor      | DIGITAL INTELLIGENCE                 |
| Release               | 1                                    |
| Specification version | 1.0                                  |
| Status                | Proposed baseline for implementation |

**Parent documents:** `docs/architecture/system-architecture.md`, `docs/architecture/backend-architecture.md`

---

## 1. Purpose

This document defines the data architecture and persistence strategy for ThreatNexus.

It establishes:

- Database architecture and ownership boundaries.
- PostgreSQL and Prisma responsibilities.
- Core domain entities and relationships.
- Data modeling conventions.
- Referential and transactional integrity.
- Immutable assessment and audit records.
- Evidence metadata and object-storage references.
- Indexing and query-performance principles.
- Migration and schema-change management.
- Data retention, deletion and archival requirements.
- Backup, restoration and recovery expectations.

The purpose is to establish a consistent persistence foundation before implementing domain models and database migrations.

This document is subordinate to the approved system and backend architecture documents. Module specifications remain authoritative for feature-specific behavior.

## 2. Approved Persistence Baseline

### 2.1 Technology decisions

| Concern                   | Approved approach                    |
| ------------------------- | ------------------------------------ |
| Primary database          | PostgreSQL                           |
| ORM and schema management | Prisma                               |
| Database architecture     | One PostgreSQL database              |
| Database schema           | One shared application schema        |
| Logical ownership         | Module-owned tables                  |
| Primary identifiers       | UUIDv7                               |
| Structured flexible data  | JSONB only when justified            |
| Database migrations       | Version-controlled Prisma migrations |
| Background processing     | Redis and BullMQ                     |
| Object storage            | S3-compatible private storage        |
| Database access           | Backend API and worker processes     |

### 2.2 Single database architecture

Release 1 uses one PostgreSQL database for the platform's transactional and persistent business data.

All backend modules share the same database infrastructure.

Modules retain logical ownership of their respective tables and are responsible for the data rules associated with those tables.

A single database does not mean unrestricted access to every table from every module.

### 2.3 No premature database distribution

Release 1 does not introduce:

- Separate databases for individual modules.
- Database-per-service architecture.
- Distributed transactions.
- Sharding.
- Premature table partitioning.
- Independent databases for API and worker processes.

These approaches introduce operational and consistency complexity without an established need.

Any future change requires measurable scaling, isolation, regulatory or operational justification.

## 3. Database Architecture

### 3.1 Logical architecture

The PostgreSQL database contains module-owned tables within one shared application schema.

Conceptual ownership:

| Module                        | Data responsibility                                                          |
| ----------------------------- | ---------------------------------------------------------------------------- |
| Identity and Access           | Users, credentials, sessions, roles, permissions and authentication events   |
| Profile                       | Individual and analyst profile information and preferences                   |
| Scan Management               | Scan submissions, scan lifecycle and processing state                        |
| Detection Engine              | Evidence normalization, findings, assessments and detection versions         |
| AI Orchestration              | AI execution metadata, model configuration references and evaluation records |
| Threat Intelligence           | Indicators, provider observations and intelligence provenance                |
| Investigation and Cases       | Cases, assignments, tasks, comments and conclusions                          |
| Evidence                      | Evidence metadata, object references, integrity and custody records          |
| Reporting                     | Report records, snapshots and export metadata                                |
| Notifications                 | Notification records, preferences and delivery state                         |
| Administration and Governance | Administrative configuration and governance records                          |
| Audit                         | Security and business audit events                                           |
| Integration Infrastructure    | Transactional outbox and other explicitly shared infrastructure records      |

This table is a logical ownership map. It does not authorize unrestricted cross-module table access.

### 3.2 Shared infrastructure

Certain infrastructure tables support cross-module execution.

Examples include:

- Transactional outbox.
- Idempotency records where required.
- Controlled background-job metadata where persistence is needed.
- Schema migration metadata.

These records must have explicit ownership and documented access rules.

Redis and BullMQ remain the background-processing infrastructure. Redis is not the authoritative store for persistent business records.

### 3.3 Database naming

Database objects should use consistent, descriptive naming.

Recommended conventions:

- Table names: plural `snake_case`.
- Column names: `snake_case`.
- Index names: descriptive and predictable.
- Foreign keys: identify source and referenced table.
- Constraints: identify the enforced rule.
- Enum values: stable uppercase semantic identifiers where appropriate.

Naming must remain consistent across Prisma schema declarations and PostgreSQL objects.

## 4. Prisma Architecture

### 4.1 Prisma as schema source of truth

Prisma schema definitions and version-controlled migrations are the approved source of truth for application-managed database structure.

The team must not maintain an independent manually edited schema that silently diverges from Prisma.

Database changes must be represented in reviewed migration files.

### 4.2 Multi-file schema organization

The Prisma schema should be organized by domain ownership when supported by the selected Prisma version and configuration.

A proposed organization:

```text
apps/api/prisma/
├── schema/
│   ├── schema.prisma
│   ├── identity.prisma
│   ├── profiles.prisma
│   ├── scans.prisma
│   ├── detection.prisma
│   ├── ai-orchestration.prisma
│   ├── threat-intelligence.prisma
│   ├── investigations.prisma
│   ├── evidence.prisma
│   ├── reporting.prisma
│   ├── notifications.prisma
│   ├── administration.prisma
│   └── audit.prisma
└── migrations/
```

The exact Prisma schema-file organization must be verified against the pinned Prisma version during implementation.

If the selected Prisma setup requires a different layout, the logical module ownership boundaries must still be preserved.

### 4.3 Prisma client ownership

The API and worker processes may use the same approved Prisma client configuration and database access layer.

Database connection initialization, shutdown and transaction handling must be centralized.

Features must not independently create uncontrolled Prisma clients.

### 4.4 Database access boundaries

A module should access its own persistence models through its application and persistence interfaces.

Cross-module access must use documented interfaces or explicitly approved shared read models.

A module must not modify another module's tables directly merely because the tables exist in the same database.

### 4.5 Raw SQL

Prisma should be the default database access mechanism.

Raw SQL may be used when a demonstrated requirement cannot be handled appropriately through Prisma, such as:

- Specialized PostgreSQL features.
- Complex performance-sensitive queries.
- Advanced reporting queries.
- Carefully designed database constraints or operations.

Raw SQL must:

- Use parameterized values.
- Preserve authorization and ownership constraints.
- Be reviewed for injection risks.
- Be covered by tests.
- Remain compatible with migration management.

Unsafe string concatenation for SQL construction is prohibited.

## 5. Core Domain Data Model

The following entities describe conceptual data responsibilities. They are not a finalized list of Prisma models or a complete physical database schema.

Exact attributes, constraints and relationships must be refined during the corresponding implementation tasks.

### 5.1 Identity and access

Core entities may include:

- `User`
- `Credential`
- `ExternalIdentity`
- `UserRole`
- `Permission`
- `RolePermission`
- `UserSession`
- `RefreshTokenFamily`
- `EmailVerification`
- `PasswordReset`
- `MfaConfiguration`
- `AccountSecurityEvent`

Responsibilities:

- Identity and account lifecycle.
- Authentication credentials.
- External identity mappings.
- Role and permission assignments.
- Session and refresh-token lifecycle.
- Verification and recovery workflows.
- MFA configuration and security events.

Credentials, authentication secrets and recovery tokens must not be stored in plaintext.

Sensitive authentication data must follow the approved Identity and Access module specification.

### 5.2 Profile

Core entities may include:

- `IndividualProfile`
- `AnalystProfile`
- `UserPreference`
- `ConsentRecord`

Profile data must remain logically separate from authentication credentials.

Profile visibility and consent must be represented explicitly.

Private-by-default behavior is mandatory unless an approved sharing action changes the visibility of a specific resource.

### 5.3 Scan management

Core entities may include:

- `Scan`
- `ScanSubmission`
- `ScanStatusHistory`
- `ScanRetryRecord`

The scan record represents the accepted analysis request and its lifecycle.

Submission details must distinguish the input type and the relevant storage or protected content reference.

The database must preserve sufficient information to identify:

- Who submitted the scan.
- The scan type.
- Submission time.
- Processing state.
- Relevant processing version.
- Completion or failure information.
- Whether the scan is deleted from the user's ordinary history.

Scan lifecycle state must be validated through approved state transitions.

### 5.4 Detection and assessment

Core entities may include:

- `EvidenceFinding`
- `EvidenceObservation`
- `EvidenceCorrelation`
- `RiskAssessment`
- `DetectionRuleVersion`
- `AssessmentVersion`
- `AssessmentEvidenceLink`

The detection domain must preserve the difference between observations, findings, correlated evidence and final assessment.

Risk assessment records must preserve their source evidence and version information.

Historical assessments must not be overwritten by later reanalysis.

### 5.5 AI orchestration

Core entities may include:

- `AIExecution`
- `AIModelConfigurationVersion`
- `AIEvaluationRecord`
- `AIUsageRecord`

AI records should capture the execution metadata required for traceability and evaluation.

Where appropriate, metadata may include:

- Provider and model identifier.
- Configuration version.
- Prompt or workflow version reference.
- Execution status.
- Token or usage metadata.
- Latency.
- Error classification.
- Evaluation outcome.

Raw user-submitted content must not be duplicated unnecessarily in AI execution records.

### 5.6 Threat intelligence

Core entities may include:

- `ThreatIndicator`
- `IndicatorType`
- `Provider`
- `ProviderObservation`
- `IntelligenceSource`
- `IndicatorRelationship`
- `CommunitySubmission`
- `IntelligenceReview`

The internal intelligence repository is the canonical platform-managed intelligence store.

External provider observations must preserve their provider provenance and observation time.

Provider observations must not be silently converted into independently verified facts.

### 5.7 Investigations and cases

Core entities may include:

- `Case`
- `CaseAssignment`
- `CaseCollaborator`
- `CaseTask`
- `CaseComment`
- `CaseConclusion`
- `CaseStatusHistory`
- `CaseScanLink`
- `CaseReview`

Cases are distinct from individual scan records and community reports.

The database must preserve case ownership, assignments, collaborators, state transitions and relevant review history.

Case access must be enforced according to the approved case and resource-authorization rules.

### 5.8 Evidence

Core entities may include:

- `EvidenceRecord`
- `EvidenceObjectReference`
- `EvidenceHash`
- `EvidenceCustodyEvent`
- `EvidenceAccessEvent`
- `EvidenceRetentionRecord`

Evidence metadata is stored in PostgreSQL.

Binary evidence objects are stored in private S3-compatible object storage.

The database must not store large binary evidence files directly as ordinary relational columns.

### 5.9 Reporting

Core entities may include:

- `Report`
- `ReportSnapshot`
- `ReportExport`
- `ReportShare`
- `ReportReview`

Reports must reference the source resources and assessment versions used to produce them.

A report snapshot preserves the information used at generation time.

Later changes to underlying business records must not silently alter an already generated historical report.

### 5.10 Notifications

Core entities may include:

- `Notification`
- `NotificationPreference`
- `NotificationDelivery`
- `NotificationOutboxReference`

Notification records and delivery attempts must be distinct where necessary.

Delivery failure must not delete the underlying notification.

### 5.11 Administration and audit

Core entities may include:

- `AdministrativeConfiguration`
- `ConfigurationVersion`
- `AdministrativeAction`
- `AuditEvent`
- `AuditCheckpoint`

Administrative configuration changes must preserve version history.

Audit records must capture the relevant actor, action, target, time and outcome without unnecessarily storing sensitive payloads.

## 6. Entity Relationships and Referential Integrity

### 6.1 Relationship principles

Relationships must reflect actual domain ownership and lifecycle requirements.

Examples:

- One user may own multiple scans.
- One scan may have multiple processing attempts or status-history records.
- One scan may have multiple findings.
- One scan may have multiple immutable assessments over time.
- One assessment may reference multiple evidence findings.
- One case may link to multiple scans.
- One case may have multiple assignments, tasks, comments and reviews.
- One evidence record may reference one or more stored objects where the evidence model requires it.
- One report may reference a particular assessment and source snapshot.
- One provider may produce multiple provider observations.
- One user may have multiple sessions.

These relationships are conceptual. Exact cardinalities and optionality must be validated against the module specifications.

### 6.2 Foreign-key strategy

Use PostgreSQL foreign keys selectively and deliberately.

Foreign keys should be used where they provide meaningful referential integrity and are compatible with the module boundaries.

Do not introduce foreign keys solely because two records happen to reference one another.

For cross-module references, evaluate:

- Whether both entities share the same lifecycle.
- Whether deletion or retention requirements differ.
- Whether the relationship must be independently auditable.
- Whether the owning module can enforce the relationship.
- Whether a stable identifier reference is sufficient.

Where a physical foreign key is not appropriate, application-level validation and reconciliation requirements must be documented.

### 6.3 Delete behavior

Cascade deletion must not be used indiscriminately.

Before defining a cascade, evaluate:

- Audit requirements.
- Evidence custody.
- Legal holds.
- Historical reporting.
- Referential integrity.
- Retention requirements.
- Resource ownership.

Historical and audit records must not disappear merely because an associated user-facing resource is deleted.

### 6.4 Uniqueness

Unique constraints should enforce genuine business invariants.

Examples include:

- Canonical identity identifiers where uniqueness is required.
- External identity provider and subject combinations.
- Unique token hashes.
- Stable idempotency keys within their defined scope.
- Provider-specific observation identifiers where guaranteed by the provider.
- Version identifiers within the appropriate configuration scope.

Uniqueness rules must reflect case sensitivity and normalization requirements.

## 7. Identifier and Timestamp Standards

### 7.1 Primary identifiers

UUIDv7 is the approved primary identifier strategy.

UUIDv7 provides time-ordered identifiers while retaining UUID-based uniqueness.

Identifiers must be generated using a vetted implementation.

Do not assume that UUIDv7 generation is supported by every database default or Prisma version without verifying the selected implementation.

### 7.2 Identifier handling

Identifiers must not expose sensitive business information.

Do not encode:

- Email addresses.
- Phone numbers.
- Usernames.
- Internal secrets.
- Authorization information.

External identifiers should be stored separately from internal primary keys.

### 7.3 Timestamp conventions

Store timestamps using PostgreSQL `timestamptz` semantics.

All persisted event timestamps must represent an unambiguous point in time.

Application services should use UTC for persistence and processing.

User-facing date and time presentation may use the user's selected or detected timezone.

### 7.4 Required timestamp fields

Where appropriate, mutable business entities should include:

- `created_at`
- `updated_at`

Historical event records should include their occurrence or recording time.

Do not add meaningless update timestamps to immutable records that are never updated.

### 7.5 Clock consistency

Application processes and infrastructure must use synchronized clocks.

Timestamp-based ordering must account for the fact that two events may share the same timestamp.

Where strict ordering is required, use a deterministic sequence or other explicit ordering mechanism.

## 8. JSONB and Flexible Data

### 8.1 Controlled JSONB use

JSONB is allowed only where flexible structure provides a meaningful advantage.

Suitable candidates may include:

- Versioned provider-specific response metadata.
- Structured detection evidence attributes.
- Model-specific execution metadata.
- Carefully scoped configuration payloads.
- Versioned report rendering metadata.

JSONB must not become a general-purpose replacement for relational modeling.

### 8.2 Relational fields first

Frequently filtered, joined, authorized or constrained attributes should generally be represented as relational columns.

Examples include:

- Owner identifiers.
- Resource status.
- Risk level.
- Resource type.
- Creation timestamps.
- Provider identifiers.
- Version identifiers.
- Case assignment identifiers.

### 8.3 JSONB validation

JSONB payloads must have:

- A documented purpose.
- A versioned structure where the shape may evolve.
- Application-level validation.
- Defined size limits.
- Controlled query access.
- Appropriate privacy and retention rules.

Do not store arbitrary unvalidated user input in privileged configuration JSONB fields.

### 8.4 Indexing JSONB

GIN or expression indexes may be introduced only when supported query patterns justify them.

Avoid indexing every JSONB attribute preemptively.

## 9. Immutable and Historical Data

### 9.1 Immutable assessment records

Risk assessments are historical analytical records.

A new analysis or reanalysis must create a new assessment record rather than overwrite a previous assessment.

An assessment should preserve, where applicable:

- Assessment identifier.
- Associated scan identifier.
- Assessment time.
- Risk level.
- Calibrated numerical risk score, only when permitted.
- Confidence representation.
- Evidence strength.
- Verification status.
- Detection engine version.
- Rule-set version.
- Relevant model/configuration version.
- Evidence references.
- Assessment provenance.

### 9.2 Reanalysis

Reanalysis creates a new assessment linked to the same scan or relevant source resource.

The system must preserve the previous assessment and the conditions under which it was produced.

The UI should make historical versions distinguishable.

### 9.3 Immutable evidence observations

Provider observations and evidence findings must retain their original provenance.

Corrections or later observations should be recorded as new events or versioned records rather than silently rewriting historical facts.

### 9.4 Report snapshots

Reports must preserve a source snapshot sufficient to reproduce or explain the report at the time of generation.

Snapshot design must balance reproducibility, privacy and storage cost.

### 9.5 Immutability enforcement

Immutability must not rely solely on frontend conventions.

Application services, database permissions, constraints and append-only audit mechanisms should enforce the required behavior.

Any exceptional correction workflow must be explicitly authorized and auditable.

## 10. Transaction and Consistency Design

### 10.1 Transaction ownership

Transactions should be initiated by the application service responsible for the business operation.

The service must identify which changes must succeed or fail together.

Do not create unnecessarily large transactions spanning unrelated workflows.

### 10.2 Atomic business operations

Where an operation requires multiple related database changes, use a database transaction.

Examples include:

- Creating a scan and its initial status record.
- Updating a case and recording its state transition.
- Creating an administrative configuration version and its audit event.
- Creating a report record and its immutable source snapshot.
- Committing business data and the associated transactional outbox event.

### 10.3 Transactional outbox

The transactional outbox is required for reliable asynchronous processing.

The business change and its corresponding outbox record must be committed in the same PostgreSQL transaction.

Conceptual flow:

1. Application service validates the business operation.
2. PostgreSQL transaction creates or updates the business record.
3. The same transaction inserts a versioned outbox event.
4. Transaction commits.
5. Publisher reads committed outbox records.
6. Publisher dispatches corresponding jobs to Redis/BullMQ.
7. Worker consumes jobs and performs the required operation.
8. Outbox and processing metadata are updated according to the approved delivery lifecycle.

Redis/BullMQ must not be treated as a substitute for the transactional outbox.

### 10.4 Delivery semantics

The system must assume at-least-once delivery.

It must tolerate:

- Duplicate publication.
- Duplicate job delivery.
- Worker crashes.
- Network interruptions.
- Retry after partial execution.
- Delayed or reordered events where applicable.

Consumers must use stable event identifiers and idempotency controls.

### 10.5 Idempotency

Idempotency keys must have a defined scope and retention policy.

The same logical operation must not create unintended duplicate business effects when retried.

Idempotency records must not be retained indefinitely without a documented need.

### 10.6 Transaction duration

Transactions should remain short.

Do not hold database transactions open while:

- Calling external threat-intelligence providers.
- Calling AI providers.
- Fetching external websites.
- Uploading large files.
- Waiting for user interaction.
- Performing long-running CPU-intensive work.

External operations should occur outside database transactions, with their outcomes persisted through controlled application workflows.

## 11. Concurrency and Data Integrity

### 11.1 Concurrent updates

Concurrent updates must not silently overwrite one another.

Use appropriate mechanisms based on the business operation:

- Optimistic concurrency checks.
- Conditional updates.
- Database constraints.
- Explicit locking where justified.
- Version numbers where useful.

### 11.2 State transitions

Important business state transitions must be validated.

Examples include:

- Scan processing states.
- Account states.
- Case states.
- Evidence retention states.
- Report review states.
- Administrative configuration states.

Invalid transitions must be rejected.

### 11.3 Constraint enforcement

Use database constraints where appropriate for:

- Non-null requirements.
- Uniqueness.
- Valid numeric ranges.
- Referential integrity.
- Required relationships.
- Supported state values.

Application validation remains necessary for business rules that cannot be adequately expressed through database constraints.

### 11.4 Integrity reconciliation

Important cross-module relationships should have reconciliation procedures.

Examples include:

- Scans with incomplete processing metadata.
- Outbox events that remain undispatched.
- Evidence records whose object references cannot be resolved.
- Reports whose source snapshots are missing.
- Case references to unavailable resources.
- Provider observations that require reconciliation.

Reconciliation must be observable and auditable.

## 12. Indexing and Query Performance

### 12.1 Indexing principles

Indexes must be introduced based on known query patterns and measured performance.

Avoid creating indexes on every column.

Consider:

- Filter predicates.
- Join keys.
- Sorting requirements.
- Pagination patterns.
- Query frequency.
- Table growth.
- Write overhead.
- Index storage cost.

### 12.2 Initial index candidates

Likely index candidates include:

| Data area             | Potential index                              |
| --------------------- | -------------------------------------------- |
| Users                 | Normalized unique identity fields            |
| Sessions              | User identifier, session status and expiry   |
| Scans                 | Owner identifier and creation time           |
| Scans                 | Processing status and creation time          |
| Findings              | Scan identifier and finding category         |
| Assessments           | Scan identifier and assessment time          |
| Cases                 | Case status and update time                  |
| Case assignments      | Analyst identifier and assignment status     |
| Evidence              | Parent resource identifier and creation time |
| Notifications         | Recipient identifier and unread status       |
| Outbox                | Dispatch status and creation time            |
| Audit                 | Actor identifier and occurrence time         |
| Provider observations | Provider identifier and observation time     |

These are candidates, not mandatory index definitions.

The final index design must follow actual query plans and workload measurements.

### 12.3 Composite indexes

Composite indexes should reflect real filter and sort combinations.

Column order must be selected based on expected query predicates and selectivity.

Do not assume that a composite index supports every permutation of its columns.

### 12.4 Pagination

Large record collections must use server-side pagination.

Offset pagination may be acceptable for small administrative datasets.

Cursor-based pagination should be considered for large or frequently changing datasets.

Cursor ordering must be deterministic, usually using a timestamp combined with a unique identifier.

### 12.5 Full-text search

PostgreSQL full-text search may be used for suitable internal search requirements.

Specialized search infrastructure is not required merely because future search requirements may grow.

Sensitive scan content must not be indexed indiscriminately.

## 13. Data Access, Ownership and Isolation

### 13.1 Resource ownership

User-owned resources must include sufficient ownership information to enforce authorization.

Ownership must be checked on the server for every relevant operation.

A frontend-supplied owner identifier is not authoritative.

### 13.2 Module ownership

Each module owns its tables and associated persistence behavior.

A module must not bypass another module's application interface to mutate its records.

Cross-module workflows should use documented application interfaces and versioned events where asynchronous communication is required.

### 13.3 Tenant and organizational boundaries

Release 1 uses the approved individual, analyst and administrator access model.

Future organization workspaces must not be assumed to exist in Release 1.

Where organizational ownership is introduced in a later release, its tenant boundaries and access model must be designed explicitly rather than added as an informal nullable field across every table.

### 13.4 Sensitive data access

Database access must follow least privilege.

The API and worker processes must use controlled database credentials.

Administrative and operational access must be restricted, logged and reviewed.

Production database access must not be available to ordinary end users.

### 13.5 Read models

A module may expose a purpose-built read model for another module or workflow when justified.

Read models must:

- Have documented ownership.
- Preserve authorization requirements.
- Avoid exposing unnecessary fields.
- Have defined consistency expectations.
- Avoid creating uncontrolled duplicated business logic.

## 14. Data Classification and Protection

### 14.1 Data classification

The platform must classify stored data according to sensitivity.

A practical classification includes:

- Public.
- Internal.
- Confidential.
- Restricted.

Examples:

| Classification | Examples                                                      |
| -------------- | ------------------------------------------------------------- |
| Public         | Approved public product information                           |
| Internal       | Non-sensitive operational metadata                            |
| Confidential   | User profile details, private case metadata                   |
| Restricted     | Credentials, tokens, private scan content, sensitive evidence |

Classification must be refined against the security and privacy requirements of the relevant module.

### 14.2 Encryption

Protect data:

- In transit using approved secure transport.
- At rest through the approved infrastructure and storage configuration.
- Through managed encryption keys where supported.

Sensitive fields may require application-level encryption based on their threat model.

Encryption key material must not be stored alongside encrypted data without appropriate separation.

### 14.3 Secret handling

Never store provider API keys, signing secrets, database passwords or storage credentials as ordinary application records unless the approved secret-management design explicitly requires a protected reference.

Secrets must be managed through the approved configuration and secret-management infrastructure.

### 14.4 Data minimization

Persist only the data required for:

- Product functionality.
- Security.
- Auditability.
- Detection traceability.
- Legal and operational obligations.
- Approved analytics.

Avoid unnecessary duplication of raw messages, email content, HTML, OCR output or evidence binaries.

### 14.5 Analytics separation

Product analytics must remain separate from ordinary operational and business records where practical.

Analytics events must not contain raw user submissions or sensitive evidence.

Use privacy-minimized event attributes and controlled aggregation.

## 15. Evidence and Object Storage References

### 15.1 Storage separation

Binary evidence is stored in private S3-compatible object storage.

PostgreSQL stores the metadata and controlled references needed to locate and manage evidence objects.

The database must not become a general-purpose binary file repository.

### 15.2 Object metadata

An evidence record may contain:

- Evidence identifier.
- Parent resource reference.
- Object-storage key.
- Original filename where permitted.
- Detected media type.
- File size.
- Cryptographic hash.
- Upload and ingestion timestamps.
- Malware scanning status.
- Quarantine state.
- Retention state.
- Access classification.

Sensitive original filenames must not be exposed unnecessarily.

### 15.3 Object references

Object-storage keys must not be treated as publicly accessible URLs.

Access must be authorized through backend-controlled workflows.

Expiring signed URLs may be used where appropriate, with short lifetimes and controlled scope.

### 15.4 Integrity

Evidence integrity must be supported by cryptographic hashes and controlled custody events.

The system must preserve the relationship between:

- Evidence metadata.
- Stored object.
- Hash value.
- Custody history.
- Access history.
- Relevant case or scan.

### 15.5 Object/database consistency

Object storage and PostgreSQL do not share a distributed transaction.

The application must use a controlled upload and persistence workflow.

It must account for:

- Upload success followed by database failure.
- Database record creation followed by upload failure.
- Partial or interrupted uploads.
- Quarantine and malware-scan outcomes.
- Orphaned objects.
- Missing object references.

Reconciliation and safe cleanup must be designed without deleting evidence subject to retention or legal hold.

## 16. Audit and Traceability

### 16.1 Audit records

Security-sensitive and important business actions must generate audit records.

Relevant events may include:

- Authentication and session events.
- Permission changes.
- Administrative actions.
- Analyst approvals.
- Case assignment and state transitions.
- Evidence access and export.
- Report generation and sharing.
- Provider configuration changes.
- Detection configuration changes.
- AI model configuration changes.
- Retention and deletion operations.

### 16.2 Audit event content

An audit record should contain, where appropriate:

- Event identifier.
- Actor or service identity.
- Action.
- Target resource type and identifier.
- Event timestamp.
- Outcome.
- Correlation identifier.
- Relevant request context.
- Reason or justification for privileged operations.

Do not record passwords, raw authentication tokens or unnecessary sensitive submission content.

### 16.3 Append-only behavior

Audit history must be protected against ordinary modification and deletion.

The approved tamper-evident design uses append-only records, hash chaining and independent checkpoints.

A hash chain alone does not protect against an attacker who can rewrite the entire chain and its verification state.

Independent checkpoints and restricted administrative access are required.

### 16.4 Audit access

Audit records must be accessible only to authorized roles and operational processes.

Audit viewing and export must themselves be auditable where required.

## 17. Retention, Deletion and Archival

### 17.1 Retention principles

Retention must be defined by data category and legal or operational purpose.

Do not apply one global retention period to every record.

Retention requirements must consider:

- Privacy.
- User deletion requests.
- Security investigation requirements.
- Evidence custody.
- Legal holds.
- Reporting reproducibility.
- Regulatory obligations.
- Storage cost.

### 17.2 User deletion

The approved account deletion process includes a 30-day grace period.

Deletion workflows must distinguish:

- User access revocation.
- Account state transition.
- Ordinary profile and resource visibility.
- Data scheduled for deletion.
- Records retained for legitimate audit or legal purposes.
- Evidence under a legal hold.

A deletion request must not automatically destroy records that must be retained under an applicable legal or security requirement.

### 17.3 Soft deletion

Soft deletion may be used for user-facing records where the approved module specification requires recoverability or controlled history behavior.

Soft deletion must not be treated as permanent erasure.

The application must define which records are hidden, which remain accessible to authorized reviewers and which are eligible for eventual deletion.

### 17.4 Physical deletion

Physical deletion must occur through controlled, auditable retention workflows.

Deletion must consider:

- Related database records.
- Object-storage objects.
- Derived exports.
- Cached data.
- Search indexes if introduced.
- Backups and backup-expiry policies.
- Legal holds.
- Audit obligations.

### 17.5 Archival

Archival may be introduced where record volume or retention requirements justify it.

Release 1 must not introduce an elaborate archival subsystem without demonstrated need.

Archived records must preserve required integrity, authorization and traceability.

### 17.6 Backup retention

Deletion from the primary database does not immediately imply deletion from every backup.

Backup expiration and restoration procedures must account for deletion and retention obligations.

Restoration must not silently reintroduce deleted data into ordinary application access without applying the approved reconciliation process.

## 18. Database Migrations and Schema Evolution

### 18.1 Migration authority

All production schema changes must be version-controlled Prisma migrations.

Manual production schema modifications outside an approved emergency procedure are prohibited.

### 18.2 Migration review

Each migration must be reviewed for:

- Data correctness.
- Referential integrity.
- Locking behavior.
- Execution duration.
- Index creation impact.
- Rollout compatibility.
- Rollback or forward-recovery strategy.
- Backup and restoration implications.

### 18.3 Expand-and-contract approach

For changes that affect live application compatibility, prefer an expand-and-contract migration strategy.

Typical sequence:

1. Add backward-compatible schema elements.
2. Deploy application code that supports the transitional schema.
3. Backfill existing data in controlled batches where required.
4. Verify data correctness.
5. Switch application behavior.
6. Remove obsolete schema elements in a later reviewed migration.

Avoid combining risky destructive schema changes with unrelated feature changes.

### 18.4 Destructive migrations

Destructive migrations require explicit review and approval.

Examples include:

- Dropping tables or columns.
- Narrowing column types.
- Removing constraints.
- Changing primary identifiers.
- Removing historical records.
- Rewriting sensitive data.

Do not assume that a database migration can be safely rolled back after data has been modified.

### 18.5 Migration execution

Migrations must run through controlled deployment processes.

Production migration execution must not occur independently from application release planning.

The migration process must prevent concurrent uncoordinated migration execution.

### 18.6 Schema compatibility

API and worker processes may run different application versions during controlled deployments.

Schema changes must account for the compatibility window required by deployment and worker-draining behavior.

## 19. Backup and Recovery

### 19.1 Backup strategy

The production database must have automated backups and an appropriate point-in-time recovery capability where supported by the selected hosting infrastructure.

Backups must be encrypted and access-controlled.

### 19.2 Recovery targets

The approved recovery objectives are:

| Metric                         | Target  |
| ------------------------------ | ------- |
| Recovery Point Objective (RPO) | 1 hour  |
| Recovery Time Objective (RTO)  | 8 hours |

These are engineering targets, not claims of achieved production availability.

### 19.3 Restoration testing

Backup success must not be inferred solely from a successful backup job.

Restoration tests must verify:

- Backup integrity.
- Database consistency.
- Migration compatibility.
- Application connectivity.
- Object-storage reference consistency.
- Audit integrity.
- Recovery procedure correctness.

### 19.4 Recovery coordination

Database recovery must be coordinated with:

- Object storage.
- Redis/BullMQ processing state.
- Transactional outbox records.
- Application deployments.
- Audit checkpoints.
- External provider observations.

After recovery, background jobs and outbox records must be reconciled to prevent missing or duplicated business effects.

## 20. Operational Monitoring

Database monitoring must include:

- Connection utilization.
- Connection pool saturation.
- Query latency.
- Slow queries.
- Transaction duration.
- Lock waits.
- Deadlocks.
- Table and index growth.
- Disk utilization.
- Replication or backup health where applicable.
- Migration execution.
- Database error rates.

Monitoring must follow the approved observability architecture.

Logs and metrics must not expose credentials, private submissions or unnecessary personal information.

### 20.1 Connection management

The API and worker processes must use controlled connection pools.

Connection limits must account for the total number of application instances and other database clients.

Unbounded connection creation is prohibited.

### 20.2 Operational maintenance

Database maintenance procedures must be documented and reviewed.

Do not run destructive cleanup, vacuum-related operations or schema modifications without understanding their operational impact.

## 21. Testing and Data Quality

### 21.1 Database tests

Persistence tests must cover:

- Model constraints.
- Unique constraints.
- Foreign-key behavior.
- Transaction rollback.
- State transitions.
- Immutable assessment creation.
- Ownership enforcement.
- Outbox atomicity.
- Idempotency.
- Retention and deletion behavior.

### 21.2 Migration tests

Migration validation must cover:

- Fresh database initialization.
- Upgrade from the previous supported schema.
- Data preservation.
- Constraint correctness.
- Migration failure handling.
- Compatibility with application code.

### 21.3 Data quality

Important persisted data must be validated for:

- Required fields.
- Supported enumerations.
- Referential consistency.
- Valid state transitions.
- Timestamp correctness.
- Provenance.
- Version information.
- Retention state.

### 21.4 Test data

Tests must use controlled synthetic data or approved fixtures.

Production user submissions and sensitive evidence must not be copied into ordinary development or test environments.

## 22. Explicitly Excluded from Release 1

The following are not part of the approved Release 1 persistence baseline:

- Database-per-module architecture.
- Distributed database transactions.
- Sharding.
- Premature partitioning.
- Mandatory event sourcing for every domain.
- A separate analytical warehouse.
- A dedicated search cluster without demonstrated need.
- An independently managed data lake.
- Unrestricted cross-module table access.
- Storing large evidence binaries directly in PostgreSQL.
- Permanent retention of all user submissions.
- Destructive hard deletion as the default lifecycle.
- Unversioned arbitrary JSONB as a substitute for relational models.

Future adoption requires documented requirements, cost analysis, security review and architectural approval.

## 23. Related Documents

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/README.md`
- `docs/modules/README.md`
- `docs/implementation/README.md`
- `docs/README.md`

The system architecture defines the platform-wide persistence and integration baseline.

The backend architecture defines database access, transactions, application services and worker responsibilities.

Module specifications define feature-specific entities, lifecycle behavior, permissions and retention requirements.

## 24. Change Management

This document is a version-controlled architectural baseline.

Any proposed change must:

1. Identify the requirement motivating the change.
2. Identify affected modules, entities and data relationships.
3. Explain integrity, privacy, security and operational implications.
4. Evaluate migration and backward-compatibility requirements.
5. Consider retention, audit and recovery implications.
6. Avoid contradicting locked architecture decisions without explicit review.
7. Be documented and committed as a coherent change.

Implementation details may evolve without changing this baseline when they remain consistent with approved architecture and module specifications.

**End of document.**

# ThreatNexus Backend Architecture

| Metadata                                                        | Value                                |
| --------------------------------------------------------------- | ------------------------------------ |
| Document ID                                                     | TN-ARCH-BACKEND                      |
| Project                                                         | ThreatNexus                          |
| Brand descriptor                                                | DIGITAL INTELLIGENCE                 |
| Release                                                         | 1                                    |
| Specification version                                           | 1.0                                  |
| Status                                                          | Proposed baseline for implementation |
| **Parent document:** `docs/architecture/system-architecture.md` |

---

## 1. Purpose

This document defines the backend architecture, internal module boundaries, request-processing lifecycle, persistence rules, asynchronous processing model, security enforcement, testing strategy and operational requirements for ThreatNexus.

It translates the approved system architecture into backend implementation guidance.

This document does not authorize a change to the approved technology stack, product scope, release boundaries or module specifications. Where a detailed module specification defines a stricter requirement, that specification remains authoritative for the module's behavior.

## 2. Architectural Baseline

### 2.1 Backend technology

The Release 1 backend uses:

| Concern                        | Approved technology or approach                           |
| ------------------------------ | --------------------------------------------------------- |
| Runtime                        | Node.js                                                   |
| Language                       | JavaScript with JSDoc and TypeScript-based checking       |
| HTTP framework                 | Express                                                   |
| Database                       | PostgreSQL                                                |
| Database access                | Prisma ORM                                                |
| Background processing          | BullMQ                                                    |
| Queue and cache infrastructure | Redis                                                     |
| Real-time delivery             | Socket.IO where required                                  |
| API contract                   | OpenAPI 3.1                                               |
| Validation                     | Shared validation package using Zod                       |
| Authentication                 | Secure HTTP-only cookie-based sessions and token rotation |
| File storage                   | S3-compatible private object storage                      |
| Testing                        | Vitest, Supertest and Playwright                          |
| API documentation              | OpenAPI specification and Swagger UI                      |

The exact versions of runtime libraries and infrastructure images are maintained in repository manifests and deployment configuration. This document does not independently pin package versions.

### 2.2 Architectural style

The backend is a **modular monolith**.

The API and worker are separately executable applications, but Release 1 business capabilities remain organized as cohesive modules rather than independently deployed microservices.

The architecture must provide:

- Explicit module ownership.
- Stable internal interfaces.
- Controlled data access.
- Shared transaction boundaries where required.
- Independent background execution.
- Versioned external contracts.
- Testable business logic without requiring an HTTP server.

Microservices, service meshes, distributed databases and cross-service network communication are not Release 1 requirements.

### 2.3 Runtime applications

The backend workspace contains two applications:

- `apps/api`: Express HTTP API and real-time connection entry point.
- `apps/worker`: asynchronous job processing and scheduled background execution where approved.

Both applications use the same approved business rules and shared contracts. The worker must not start an Express server merely to execute internal business operations.

## 3. Backend Responsibilities and Boundaries

### 3.1 API application

The API application is responsible for:

- Receiving and validating HTTP requests.
- Authentication and session handling.
- Authorization and resource ownership enforcement.
- Invoking application services.
- Managing synchronous database transactions.
- Accepting scan submissions and creating durable asynchronous work records.
- Returning standardized API responses.
- Exposing versioned REST endpoints.
- Managing authorized real-time connections.
- Applying rate limits and request-level security controls.
- Recording operational and security audit events.

The API must not perform long-running OCR, AI inference, large-scale intelligence lookups or other work that belongs in background processing.

### 3.2 Worker application

The worker application is responsible for:

- Publishing eligible transactional outbox records to Redis/BullMQ.
- Processing versioned jobs.
- Coordinating scan workflows.
- Running independent and dependency-aware detection tasks.
- Performing OCR, parsing, deterministic checks and intelligence lookups through approved adapters.
- Coordinating evidence normalization and correlation.
- Invoking contextual AI interpretation and risk assessment workflows.
- Generating reports and processing notification jobs.
- Handling retries, terminal failures and dead-letter workflows.
- Recording job execution and relevant operational telemetry.

The worker must not bypass module authorization, validation, data ownership or audit requirements merely because it is running internally.

### 3.3 Shared packages

Existing shared packages have the following responsibilities:

- `packages/contracts`: shared API, event and job contract definitions.
- `packages/validation`: reusable input schemas and validation rules.
- `packages/config`: centralized environment configuration parsing and validation.
- `packages/tooling`: shared development and tooling configuration.

Shared packages must not become a dumping ground for business logic. Module-specific rules remain owned by their respective backend modules.

## 4. Backend Module Boundaries

The backend follows the approved Release 1 module decomposition.

| Module                        | Primary responsibility                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| Identity and Access           | Accounts, authentication, sessions, roles, permissions and consent                          |
| Scan Management               | Scan submission, lifecycle, status, retry and history                                       |
| Detection and Classification  | Evidence evaluation, risk assessment and assessment history                                 |
| AI Orchestration              | AI provider abstraction, prompt/version management, model execution and evaluation metadata |
| Threat Intelligence           | Internal indicators, provider adapters, reputation observations and intelligence provenance |
| Investigation and Cases       | Case lifecycle, assignment, collaboration, tasks, conclusions and review                    |
| Evidence Management           | Private file storage, evidence metadata, integrity, custody and access history              |
| Reporting                     | Report generation, immutable source snapshots and controlled exports                        |
| Notifications                 | Notification preferences, outbox-driven delivery and delivery status                        |
| Administration and Governance | Administrative operations, policy configuration, moderation and operational controls        |
| Audit                         | Security and business audit records with controlled access                                  |

The table identifies logical ownership. It does not require every module to have a separate database, process or deployment.

### 4.1 Module ownership

Each module must own:

- Its domain rules.
- Its application services.
- Its data-access operations.
- Its validation requirements.
- Its internal interfaces.
- Its relevant events and job contracts.
- Its module-specific tests.

A module must not directly modify another module's tables or bypass that module's business rules.

Cross-module operations must use an explicitly defined application interface or workflow orchestration boundary.

### 4.2 Dependency direction

Dependencies should point toward stable business abstractions rather than transport or infrastructure details.

Controllers must not contain domain logic. Domain rules must not depend on Express request or response objects. Business logic must not directly depend on a specific external AI or intelligence provider.

Infrastructure adapters implement interfaces used by application services.

Circular module dependencies are prohibited. If two modules require each other's implementation details, the boundary must be redesigned around a stable contract or an explicit workflow orchestrator.

## 5. Recommended API Application Structure

The following is the target logical structure for `apps/api`. It is an implementation guide, not a requirement to create empty placeholder files immediately.

```text
apps/api/
├── package.json
└── src/
    ├── app.js
    ├── server.js
    ├── config/
    ├── bootstrap/
    ├── routes/
    │   └── v1/
    ├── middleware/
    │   ├── authentication/
    │   ├── authorization/
    │   ├── validation/
    │   ├── rate-limiting/
    │   └── errors/
    ├── modules/
    │   ├── identity-access/
    │   ├── scan-management/
    │   ├── detection/
    │   ├── ai-orchestration/
    │   ├── threat-intelligence/
    │   ├── investigation/
    │   ├── evidence/
    │   ├── reporting/
    │   ├── notifications/
    │   ├── administration/
    │   └── audit/
    ├── infrastructure/
    │   ├── database/
    │   ├── redis/
    │   ├── storage/
    │   ├── providers/
    │   └── observability/
    └── shared/
        ├── errors/
        ├── http/
        └── utilities/
```

A module may use a consistent internal structure such as:

```text
scan-management/
├── routes/
├── controllers/
├── services/
├── domain/
├── repositories/
├── validators/
├── events/
└── tests/
```

Not every module needs every directory. Create files and abstractions when they serve an actual responsibility.

## 6. HTTP Request Lifecycle

### 6.1 Standard request flow

A typical authenticated request follows this sequence:

1. The request reaches the Express application.
2. Request ID and trusted request metadata are established.
3. Security headers, CORS policy and body-size limits are applied.
4. Rate limiting is evaluated.
5. The route is matched under the supported API version.
6. Authentication middleware validates the session or access credentials.
7. Authorization checks the required permission and resource scope.
8. Request data is validated against the appropriate shared or module-owned schema.
9. The controller invokes the relevant application service.
10. The application service applies business rules and coordinates repositories or other module interfaces.
11. Database work is performed within the appropriate transaction boundary.
12. The response is serialized using the standard API response contract.
13. Relevant audit and operational records are emitted without exposing sensitive data.

Not every endpoint requires authentication. Public endpoints must be explicitly classified and protected with suitable abuse controls.

### 6.2 Controller responsibilities

Controllers are transport adapters. They may:

- Read validated request values.
- Obtain authenticated principal information from trusted middleware context.
- Invoke an application service.
- Translate known application results into HTTP responses.
- Pass unexpected errors to centralized error handling.

Controllers must not:

- Contain complex business rules.
- Perform direct multi-table business workflows.
- Construct Prisma queries for unrelated modules.
- Trust user-supplied role, owner or company identifiers without authorization checks.
- Expose raw database errors or provider responses.

### 6.3 Application service responsibilities

Application services coordinate a use case.

They are responsible for:

- Applying business invariants.
- Enforcing resource and workflow constraints.
- Calling module-owned repositories.
- Coordinating module interfaces.
- Establishing transaction boundaries where necessary.
- Creating outbox records for durable asynchronous work.
- Returning predictable application-level results.

Application services must remain independent of Express request and response objects.

## 7. API Versioning and Contracts

### 7.1 Versioning

Release 1 public REST endpoints use the `/api/v1` prefix.

Breaking API contract changes require a planned versioning decision. Additive changes must still be assessed for compatibility with existing clients.

Internal module interfaces and asynchronous event/job contracts must also be versioned where their structure is persisted, exchanged or consumed across application boundaries.

### 7.2 Contract-first workflow

OpenAPI 3.1 is the authoritative description of public HTTP contracts.

The development workflow is hybrid contract-first:

- Important API contracts are defined before implementation.
- Implementation follows the approved contract.
- Contract validation checks implementation consistency in CI.
- Generated documentation reflects the version-controlled specification.
- Breaking changes require review and an explicit compatibility plan.

Prisma schema definitions remain the source of truth for database structure, not OpenAPI.

### 7.3 Response conventions

All endpoints must follow the standard success, error and pagination envelopes defined by the version-controlled API contracts.

The conventions must provide:

- A predictable success structure.
- A predictable machine-readable error structure.
- Stable error codes.
- Safe human-readable messages.
- A consistent pagination structure.
- Request or correlation identifiers where appropriate.

Do not create endpoint-specific response formats without an approved reason.

Validation errors may identify invalid fields, but must not echo passwords, tokens, secrets or unnecessarily sensitive submitted content.

### 7.4 HTTP semantics

Endpoints must use appropriate HTTP methods and status codes.

- `GET` reads resources and must not mutate business state.
- `POST` creates resources or initiates actions.
- `PUT` replaces a resource where full replacement semantics apply.
- `PATCH` performs supported partial updates.
- `DELETE` follows the resource's approved deletion policy.

Long-running scan submission returns an accepted response with a stable resource identifier and a status that allows the client to retrieve progress.

The API must not claim a scan has completed merely because its job was accepted.

## 8. Authentication and Authorization

### 8.1 Authentication

Authentication follows the approved Identity and Access specification.

Required controls include:

- Email verification.
- Google authentication where enabled.
- Argon2id password hashing.
- Secure HTTP-only cookies.
- Access-token and refresh-token lifecycle management.
- Refresh rotation and reuse detection.
- Server-side session tracking and revocation.
- CSRF protection for cookie-authenticated state-changing requests.
- MFA enforcement for security analysts and administrators.

Authentication middleware establishes a trusted principal context. It does not, by itself, authorize access to every resource.

### 8.2 Authorization

Authorization is deny-by-default.

The backend must enforce authorization at the service or policy boundary for every protected operation.

The authorization decision must consider the relevant dimensions:

- Authenticated account.
- Account state.
- Active role and permissions.
- Resource ownership.
- Organization or company membership where applicable.
- Resource visibility and sharing settings.
- Consent state.
- Requested action.
- Workflow state and transition rules.

Frontend route guards are usability controls, not security boundaries.

A user must never gain access by changing an identifier in a URL, request body or query parameter.

### 8.3 Role and account boundaries

The primary account roles are:

- `INDIVIDUAL` — the standard individual-user account role.
- `ANALYST`.
- `ADMIN`.
- `SYSTEM` for explicitly authorized internal operations.

Analyst access is subject to the approved analyst approval process. Administrative privileges must not be granted through public registration.

Account states and transitions must follow the Identity and Access module specification. Suspended, deleted or otherwise restricted accounts must not retain ordinary authenticated access.

Internal `SYSTEM` operations must use explicit service identities or controlled execution context. They must not impersonate a human user.

### 8.4 Resource-level authorization

Resource access must be checked at the point of use.

Examples include:

- A user accessing only their own private scan history.
- An analyst accessing cases assigned to them or explicitly shared with them.
- An administrator accessing resources only within their authorized administrative scope.
- A case collaborator accessing only permitted case operations.
- An evidence download requiring an authorized relationship to the parent resource.

Sensitive access and administrative overrides must be auditable.

## 9. Validation and Error Handling

### 9.1 Validation

All untrusted input must be validated at the API boundary.

Use the shared validation package for reusable contracts and module-owned schemas for domain-specific constraints.

Validation must cover:

- Request body.
- Route parameters.
- Query parameters.
- Uploaded file metadata and content.
- Pagination and sorting inputs.
- Enum and state-transition constraints.
- Length, format and range restrictions.
- Nested object shape and unexpected fields where appropriate.

Validation is not a replacement for authorization or business-rule enforcement.

The backend must not trust frontend validation.

### 9.2 Error architecture

Errors must be classified into predictable categories, including:

- Validation errors.
- Authentication errors.
- Authorization errors.
- Missing-resource errors.
- Conflict and invalid-state errors.
- Rate-limit errors.
- External-provider failures.
- Internal infrastructure failures.
- Unexpected application errors.

A centralized error handler maps known application errors to safe HTTP responses.

Unexpected errors must be logged with a correlation identifier and relevant diagnostic context. Sensitive data, secrets, tokens and complete user submissions must not be written to ordinary application logs.

Production responses must not expose stack traces, SQL statements, internal paths or provider credentials.

## 10. Database Architecture and Persistence

### 10.1 Database ownership

PostgreSQL is the authoritative persistent store for business records.

The platform uses one PostgreSQL database with module-owned tables and a shared Prisma schema organized into maintainable module-level files.

Modules own their tables and repository operations. Shared database infrastructure provides connection management, transaction support and approved common utilities.

A shared database does not imply unrestricted cross-module table access.

### 10.2 Prisma access

Prisma is the approved database access layer.

Rules:

- Database access occurs through module-owned repositories or approved persistence services.
- Controllers must not issue direct Prisma queries.
- Modules must not modify another module's records outside an explicitly defined interface.
- Database transactions must be used for operations requiring atomic consistency.
- Raw SQL is permitted only when justified, reviewed and safely parameterized.
- Schema changes must be represented by version-controlled Prisma migrations.
- Production migrations require review and a controlled deployment procedure.

### 10.3 Transaction boundaries

A transaction must cover all database changes that must succeed or fail together.

Examples include:

- Creating a scan record and its initial outbox event.
- Updating a workflow state and recording the corresponding audit event where atomicity is required.
- Persisting an immutable assessment and its version/provenance metadata.
- Applying a controlled administrative state transition.

Do not hold database transactions open while waiting for AI providers, intelligence services, file scanning or other network operations.

### 10.4 Identifiers and history

The approved data model uses UUIDv7 identifiers where supported by the selected implementation.

Records requiring historical traceability must preserve relevant version and provenance information.

Immutable assessment history, audit records, evidence custody records and report snapshots must not be silently overwritten by ordinary update operations.

Soft deletion, retention and legal-hold behavior must follow the owning module specification.

## 11. Asynchronous Processing Architecture

### 11.1 Transactional outbox

The transactional outbox is the durable boundary between committed business changes and asynchronous job publication.

For a scan submission:

1. The API validates the submission.
2. A database transaction creates the scan record and its outbox record.
3. Both records commit atomically.
4. The outbox publisher reads eligible committed records.
5. The publisher creates versioned BullMQ jobs in Redis.
6. Publication state is updated according to the outbox processing protocol.
7. Workers consume and validate jobs.
8. Results are persisted through the responsible module's application and persistence interfaces.

A queue job must not be published as the only record of an accepted business operation.

### 11.2 Delivery guarantees

Delivery is treated as at least once.

Publishers and consumers must tolerate duplicate publication and delivery through stable event/job identifiers and idempotency keys.

A successful queue acknowledgement must not be interpreted as proof that all business processing is complete.

### 11.3 Job contracts

Every durable job contract must define:

- Job name and version.
- Stable job or event identifier.
- Relevant resource identifier.
- Minimal required payload.
- Correlation identifier.
- Idempotency strategy.
- Retry classification.
- Timeout or execution limit.
- Expected terminal states.
- Safe failure metadata.

Jobs must not contain unnecessary personal data, complete raw submissions or credentials.

Consumers must validate job payloads before processing. Unsupported versions must fail safely and visibly rather than being interpreted using an incompatible schema.

### 11.4 Retry and dead-letter handling

Retries must be bounded and use backoff.

Transient failures may be retried. Permanent validation, authorization or unsupported-contract failures must not be retried indefinitely.

Exhausted or non-retryable jobs must enter a dead-letter queue with appropriate alerting and controlled replay procedures.

Replay must preserve idempotency and must not create duplicate business outcomes.

Outbox records must retain publication status, attempt metadata and timestamps. Cleanup and retention rules must preserve required auditability.

### 11.5 Worker execution

Workers must:

- Apply job-level timeouts.
- Respect provider rate limits and concurrency limits.
- Avoid unbounded memory or payload growth.
- Use idempotent state transitions.
- Record structured execution outcomes.
- Handle shutdown gracefully.
- Avoid acknowledging work before required durable state changes are complete.

Concurrency must be configurable and bounded. AI and external-provider workloads must not exhaust database connections or starve other job categories.

### 11.6 Workflow orchestration

The scan workflow orchestrator coordinates detection tasks.

The approved Release 1 detection flow is hybrid:

- Independent URL analysis, OCR/parsing, deterministic checks and intelligence lookups may run concurrently where their inputs allow.
- Dependent tasks wait for required outputs.
- Evidence is normalized and correlated with provenance.
- Contextual AI interpretation contributes supporting analysis.
- Risk assessment evaluates the available evidence separately.
- Immutable assessment results preserve the applicable rule, model, prompt, configuration and dataset versions.

Partial results, bounded retries and terminal failures must be represented explicitly. A failed subtask must not be silently treated as a clean result.

## 12. External Provider and AI Integration

### 12.1 Provider adapters

External services must be accessed through provider-independent adapters.

A module must not spread provider-specific request formats, response fields or SDK calls throughout its business logic.

Adapters must handle:

- Credential retrieval from managed configuration.
- Request timeouts.
- Rate limits and quotas.
- Retry classification.
- Circuit-breaker behavior where appropriate.
- Response normalization.
- Provider provenance.
- Safe error mapping.
- Health and operational telemetry.

Provider failure must not silently become a positive or negative threat verdict.

### 12.2 AI orchestration

AI execution belongs behind the AI Orchestration module.

The module must maintain controlled model and prompt configuration, record relevant versions and apply input/output safeguards.

LLM output is contextual evidence, not ground truth.

The LLM must not independently establish factual verification or generate an authoritative risk score without the approved evidence-based assessment process.

User submissions are untrusted data. Prompt-injection content must be isolated from system instructions and tool permissions.

User-submitted content must not be used for model training by default.

### 12.3 SSRF and URL inspection boundary

URL fetching is a high-risk security boundary.

The URL analysis implementation must follow the approved Scan and URL Analysis module requirements, including:

- HTTP and HTTPS only.
- Ports 80 and 443 only.
- Static HTML inspection; no browser execution in Release 1.
- Maximum five redirects.
- Validation of every redirect destination.
- Blocking loopback, private, link-local, reserved and internal destinations.
- DNS resolution and actual connection validation to mitigate DNS rebinding and time-of-check/time-of-use gaps.
- Egress restrictions.
- Request size and time limits.
- No access to cloud metadata services or internal credentials.

A URL supplied by a user must never be fetched through an unrestricted server-side HTTP client.

## 13. File and Evidence Handling

File uploads are untrusted.

The backend must enforce:

- Explicit file-type allowlists.
- File size limits.
- Signature/content validation rather than trusting extensions or MIME headers.
- Safe generated storage keys.
- Malware scanning and quarantine.
- Private object storage.
- Authorized access checks before download or preview.
- Integrity hashes and custody records where required.
- Controlled retention, legal holds and disposal.

Files must not be stored in publicly accessible object-storage locations.

Temporary upload and processing paths must not expose files to unrelated users or applications.

## 14. Real-Time Communication

Socket.IO is used only for appropriate real-time delivery, such as in-app notifications and supported scan-status updates.

It is not the authoritative persistence mechanism.

Every connection must be authenticated and authorized. Room membership must be derived from server-validated resource permissions, not arbitrary client-provided room names.

Important events must be persisted or recoverable through the underlying business record. Clients must be able to retrieve current state through the REST API after reconnecting.

Polling remains the initial fallback where real-time delivery is unavailable.

## 15. Security and Privacy Requirements

Backend implementation must follow the approved security and privacy baseline.

Mandatory controls include:

- Deny-by-default authorization.
- Secure session and token handling.
- CSRF protection where applicable.
- Rate limiting and abuse controls.
- Input validation and output encoding.
- SSRF-resistant URL processing.
- Safe file handling and malware quarantine.
- Secret isolation and rotation procedures.
- Encryption in transit and at rest through the approved infrastructure.
- Resource ownership and consent checks.
- Redacted structured logging.
- Auditable privileged operations.
- Dependency and container security checks.
- Protection against injection, broken access control and insecure direct object references.

Security controls must be enforced on the server. Hiding a frontend button or route is not an authorization mechanism.

The target is OWASP ASVS Level 2 alignment, subject to security review and verification. Do not claim certification or compliance without independent evidence.

## 16. Observability and Operational Behavior

The backend must support structured logs, metrics and distributed tracing through the approved observability architecture.

Important operational signals include:

- Request volume, latency and error rates.
- Authentication and authorization failures.
- Rate-limit activity.
- Database connection and query health.
- Outbox backlog and publication failures.
- Queue depth, job age and processing latency.
- Retry and dead-letter counts.
- Worker concurrency and execution failures.
- AI/provider latency, errors, quota and circuit-breaker state.
- Scan completion, partial-result and failure rates.
- Detection quality and version-level evaluation results.
- Report and notification delivery outcomes.

Logs must avoid raw passwords, tokens, secrets and unnecessary copies of user submissions.

The approved recovery objectives are targets: RPO of one hour and RTO of eight hours. They require tested backup and restoration procedures and must not be represented as achieved guarantees until verified.

## 17. Testing Architecture

### 17.1 Unit tests

Unit tests cover isolated business rules, validators, authorization policies, state transitions, risk calculations and pure utility functions.

They should not require a live external provider.

### 17.2 Integration tests

Integration tests verify module behavior against real or controlled infrastructure dependencies where appropriate.

They cover:

- Prisma repositories and transaction behavior.
- Authorization and resource ownership.
- Outbox creation and publication.
- Job validation and idempotency.
- Retry and dead-letter behavior.
- Provider adapter failure handling.
- File access controls.
- Audit and immutable history requirements.

### 17.3 API tests

Supertest-based API tests verify:

- HTTP status and response contracts.
- Authentication and session lifecycle.
- Authorization boundaries.
- Request validation.
- Rate limiting.
- Error mapping.
- Pagination.
- Resource ownership and consent enforcement.

### 17.4 Worker tests

Worker tests verify:

- Job contract validation.
- Duplicate delivery behavior.
- Idempotent processing.
- Retry classification.
- Timeout behavior.
- Dead-letter routing.
- Partial workflow results.
- Safe shutdown and recovery.

### 17.5 Quality gates

The approved QA targets are:

- At least 80% backend test coverage.
- At least 90% coverage for critical logic.
- Blocking CI checks for required tests, linting, type checking and contract validation.
- Versioned detection evaluation datasets and quality gates.

Coverage percentages alone do not prove correctness. Critical security, authorization and detection paths require explicit scenario-based tests.

## 18. Configuration and Environment Management

Runtime configuration must be centralized and validated at application startup.

Configuration includes:

- Database connection.
- Redis connection.
- Cookie and session settings.
- Object-storage settings.
- Provider credentials and endpoints.
- Rate limits and concurrency.
- Logging and telemetry.
- Environment-specific feature flags.

Secrets must not be committed to Git or embedded in frontend bundles.

Development, test, staging and production configuration must remain isolated.

Missing mandatory configuration must produce a clear startup failure. Production code must not silently substitute insecure defaults.

The root `.env.example` documents required variable names and safe placeholders only. It must never contain real credentials.

## 19. Startup, Shutdown and Health

The API and worker must have controlled startup and shutdown procedures.

Startup must validate configuration and establish required infrastructure connections before accepting work.

Shutdown must:

- Stop accepting new work.
- Allow bounded completion of in-flight requests or jobs.
- Stop queue consumption safely.
- Close database and Redis connections.
- Flush supported telemetry.
- Exit with an appropriate status.

Health endpoints must distinguish basic process liveness from readiness to serve traffic.

Health responses must not disclose secrets, internal topology or sensitive infrastructure details.

## 20. Database Migration and Deployment Rules

Database migrations are version-controlled and reviewed.

Rules:

- Never edit an already-applied production migration to change historical behavior.
- Prefer backward-compatible expand-and-contract changes for changes that span deployments.
- Review data migration cost and locking implications.
- Back up before risky production schema changes.
- Verify migration behavior in staging.
- Keep application and worker compatibility with the expected schema and job-contract versions.
- Do not run uncontrolled production migrations from multiple application instances.

Deployment sequencing must account for API, worker, database and job-contract compatibility.

## 21. Explicitly Excluded from Release 1

The following are not required by this architecture baseline:

- Microservices.
- Kubernetes.
- Service mesh.
- GraphQL.
- Multiple independently managed business databases.
- Unrestricted browser-based URL execution.
- Arbitrary server-side URL fetching.
- AI-generated authoritative verdicts without evidence-based assessment.
- Unbounded queue retries.
- Public evidence storage.
- Unreviewed production schema changes.

Any proposal to introduce these capabilities requires a documented technical justification and approval against the product roadmap.

## 22. Related Documents

- `docs/architecture/system-architecture.md`
- `docs/architecture/README.md`
- `docs/modules/README.md`
- `docs/implementation/README.md`
- `docs/README.md`

The detailed module specifications remain authoritative for module-specific behavior. The OpenAPI specification is authoritative for public API contracts. Prisma schema and migrations are authoritative for database structure.

## 23. Change Management

This document is a version-controlled architectural baseline.

Changes must:

1. Identify the requirement or implementation issue motivating the change.
2. Identify affected modules, contracts and dependent documents.
3. Explain security, privacy, reliability and migration implications.
4. Avoid contradicting locked architecture decisions without explicit review.
5. Be reviewed and committed as a coherent change.

Implementation details may evolve without changing the architectural baseline, provided they remain consistent with the approved requirements.

**End of document.**

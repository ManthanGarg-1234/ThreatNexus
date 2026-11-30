# ThreatNexus — System Architecture

**Project:** ThreatNexus
**Brand Descriptor:** DIGITAL INTELLIGENCE
**Document Type:** System Architecture Baseline
**Release Scope:** Release 1, with Release 2 and Release 3 extension points
**Status:** Proposed implementation baseline based on finalized architecture decisions
**Version:** 1.0

---

## 1. Purpose

This document defines the high-level system architecture of ThreatNexus, including its major components, responsibilities, communication patterns, data boundaries and architectural constraints.

It establishes a common architectural reference for frontend, backend, data, detection, infrastructure and security implementation.

Detailed implementation decisions are maintained in their respective architecture documents and approved module specifications.

## 2. Product Context

ThreatNexus is an AI-assisted digital threat intelligence and investigation platform.

Its central purpose is to help users:

- Submit potentially suspicious digital content.
- Understand the evidence associated with a potential threat.
- Receive structured risk assessments.
- Investigate suspicious activity.
- Preserve and review evidence.
- Escalate appropriate findings for analyst review.
- Generate traceable investigation reports.

ThreatNexus is not a replacement for antivirus software, law enforcement, digital forensics or established threat-intelligence providers.

**Central product promise:**

> Detect the threat. Understand the evidence. Investigate the connection.

**Product philosophy:**

> Trust is built on evidence.

## 3. Architectural Principles

The architecture follows these principles:

1. **Modular monolith first:** Build a modular backend with explicit module boundaries instead of introducing microservices prematurely.
2. **Evidence-driven detection:** Risk assessments must be supported by traceable evidence and identifiable sources.
3. **Separation of responsibilities:** User interfaces, business logic, background processing, data access and external integrations must have clear boundaries.
4. **Secure by default:** Authorization, privacy, input validation and isolation are architectural requirements, not optional enhancements.
5. **Asynchronous processing:** Long-running scans and AI operations must not unnecessarily block HTTP request processing.
6. **Traceability:** Important operations, assessments, configuration changes and investigation activities must be auditable.
7. **Provider independence:** External intelligence and AI services must be accessed through controlled adapters.
8. **Incremental extensibility:** Release 1 must provide a stable foundation for later releases without implementing every future feature prematurely.
9. **Contract consistency:** APIs, events and background jobs must use explicit, versioned contracts.
10. **Operational visibility:** Errors, queues, external providers and application health must be observable.

## 4. High-Level System Structure

ThreatNexus uses a pnpm monorepo containing three deployable applications and shared packages.

### 4.1 Deployable applications

| Application   | Responsibility                                                         |
| ------------- | ---------------------------------------------------------------------- |
| `apps/web`    | React frontend and all three portal experiences                        |
| `apps/api`    | Express REST API, authentication, authorization and business workflows |
| `apps/worker` | Background processing, scans, AI orchestration and asynchronous jobs   |

### 4.2 Shared packages

| Package               | Responsibility                                       |
| --------------------- | ---------------------------------------------------- |
| `packages/contracts`  | Shared API, event and job contract definitions       |
| `packages/validation` | Shared schemas and validation rules                  |
| `packages/config`     | Shared configuration conventions and utilities       |
| `packages/tooling`    | Shared development tooling and configuration support |

Shared packages must not become a location for unrelated business logic. Business capabilities remain owned by their respective backend modules.

## 5. Logical Architecture

The platform is organized into the following logical layers.

### 5.1 Presentation layer

The React application provides three isolated portal experiences:

- Individual User Portal
- Security Analyst Portal
- Administrator Portal

Each portal has its own route group, layout and permission-aware navigation.

The application shares reusable UI components, design tokens, authentication infrastructure, API clients and common utilities.

Frontend route protection is a user-experience mechanism. It does not replace backend authorization.

### 5.2 API and application layer

The Express API provides versioned REST endpoints.

Its responsibilities include:

- Authentication and session management.
- Request validation.
- Authorization and ownership checks.
- Business workflow coordination.
- Scan submission and retrieval.
- Case and evidence operations.
- Report generation requests.
- Notifications and administrative operations.

The API delegates business behavior to the responsible backend modules.

Controllers must not become repositories for business logic.

### 5.3 Domain and business module layer

The backend is a modular monolith.

Each module owns a defined business capability, its application logic and its data-access responsibilities.

The major module boundaries are:

1. Identity and Access Management
2. Scan Management
3. Detection and Risk Assessment
4. AI Orchestration
5. Threat Intelligence
6. Investigation and Case Management
7. Evidence Management
8. Reporting
9. Notifications
10. Administration and Governance
11. Audit

These eleven entries represent high-level architectural capability groupings,
not a one-to-one inventory of the finalized 32 module specifications. Detailed
module ownership, responsibilities and dependencies must follow the approved
module specifications.

Modules communicate through defined interfaces and versioned contracts.

A module must not directly manipulate another module's internal implementation or bypass its ownership rules.

### 5.4 Background processing layer

The worker application processes asynchronous jobs through BullMQ and Redis.

Examples include:

- URL analysis.
- Message analysis.
- Email analysis.
- Screenshot OCR and analysis.
- Input parsing and evidence extraction.
- Deterministic detection and independent intelligence lookups.
- Hybrid scan workflow orchestration, including controlled parallel execution
  and dependency-aware sequential processing.
- Evidence normalization, provenance validation and correlation.
- AI-assisted contextual interpretation.
- Risk assessment workflows and immutable assessment persistence.
- Report generation.
- Notification delivery.
- Scheduled maintenance and cleanup tasks where approved.

Jobs must support appropriate idempotency, bounded retries, timeouts and failure handling.

The worker is a separate deployable application, but it initially uses the same modular backend codebase and shared business contracts.

### 5.5 Persistence and storage layer

The platform uses:

| Technology            | Responsibility                                                     |
| --------------------- | ------------------------------------------------------------------ |
| PostgreSQL            | Primary relational database                                        |
| Prisma                | Database schema, migrations and data access                        |
| Redis                 | Queue infrastructure, transient coordination and supported caching |
| S3-compatible storage | Private evidence and file storage                                  |

PostgreSQL is the authoritative system of record for application data.

Redis and background queues must not become authoritative stores for business records.

Object storage holds files and evidence artifacts. Database records retain the
associated metadata, ownership, hashes and references.

Evidence ingestion must include file-signature validation, malware scanning,
quarantine for suspicious or unverified files, integrity verification and
authorized access controls. Evidence custody records must support append-only
history, hash-chain integrity and independent checkpoints. Evidence retention,
legal holds and controlled disposal must follow the approved evidence-management
specification.

## 6. High-Level Component Diagram

The following diagram represents the logical architecture and principal
communication paths. It distinguishes synchronous API operations, durable
asynchronous publication, hybrid detection processing and persistence.

```mermaid
flowchart TB
    U[Individual User]
    A[Security Analyst]
    AD[Administrator]

    subgraph FRONTEND["React Frontend - apps/web"]
        UI1[Individual Portal]
        UI2[Analyst Portal]
        UI3[Admin Portal]
        SHARED[Shared UI and API Infrastructure]
    end

    subgraph BACKEND["Express Backend - apps/api"]
        API[Versioned REST API]
        AUTH[Identity and Access]
        SCAN[Scan Management]
        TI[Threat Intelligence]
        CASE[Investigation and Cases]
        EVID[Evidence Management]
        REP[Reporting]
        NOTIF[Notifications]
        ADMIN[Administration and Audit]
    end

    subgraph ASYNC["Background Processing - apps/worker"]
        OUTBOX[Transactional Outbox Publisher]
        PROCESS[Scan Workflow Orchestrator]
        URL[URL Analysis]
        OCR[OCR and Input Parsing]
        RULES[Deterministic Checks]
        LOOKUP[Intelligence Lookup Tasks]
        CORR[Evidence Normalization and Correlation]
        AI[AI Contextual Interpretation]
        ASSESS[Risk Assessment]
        REPORTS[Report and Notification Jobs]
    end

    subgraph STORAGE["Persistence and Infrastructure"]
        PG[(PostgreSQL - Business Records and Outbox)]
        REDIS[(Redis and BullMQ)]
        OBJ[(Private Object Storage)]
    end

    EXT[External AI and Intelligence Providers]

    U --> UI1
    A --> UI2
    AD --> UI3

    UI1 --> SHARED
    UI2 --> SHARED
    UI3 --> SHARED
    SHARED --> API

    API --> AUTH
    API --> SCAN
    API --> CASE
    API --> EVID
    API --> REP
    API --> ADMIN

    AUTH --> PG
    CASE --> PG
    EVID --> PG
    REP --> PG
    NOTIF --> PG
    ADMIN --> PG
    SCAN -->|Business data and outbox row in one transaction| PG

    PG -->|Committed outbox records| OUTBOX
    OUTBOX -->|Versioned jobs| REDIS
    REDIS --> PROCESS
    REDIS --> REPORTS

    PROCESS --> URL
    PROCESS --> OCR
    PROCESS --> RULES
    PROCESS --> LOOKUP

    URL --> CORR
    OCR --> CORR
    RULES --> CORR
    LOOKUP --> TI
    TI --> EXT
    LOOKUP --> CORR

    CORR --> AI
    AI --> EXT
    CORR --> ASSESS
    AI --> ASSESS
    ASSESS --> PG
    CORR --> PG

    REPORTS --> REP
    REPORTS --> NOTIF
    EVID --> OBJ
```

The diagram expresses these important boundaries:

- Scan acceptance and creation of its outbox record occur in one PostgreSQL
  transaction.
- The outbox publisher transfers committed records to Redis/BullMQ.
- Workers coordinate independent and dependency-aware processing tasks.
- Evidence normalization and correlation precede final risk assessment.
- AI interpretation contributes contextual evidence but does not establish
  factual verification independently.
- Assessment results are persisted in PostgreSQL through the responsible
  module.
- Evidence files remain in private object storage, with metadata and references
  maintained in PostgreSQL.

This is a logical component diagram. It does not imply that every arrow
represents a direct network connection or that every task runs concurrently.

```
## 7. Application Communication

### 7.1 Frontend to backend

The frontend communicates with the backend through versioned REST APIs.

The API contract must define:

- Request and response schemas.
- Authentication requirements.
- Authorization requirements.
- Validation behavior.
- Error responses.
- Pagination conventions.
- Versioning rules.

The frontend uses a shared API client and TanStack Query for server-state management.

### 7.2 Backend module communication

Backend modules communicate through in-process interfaces.

Rules:

- Respect module ownership.
- Avoid circular dependencies.
- Do not import another module's private implementation.
- Use shared contracts for cross-module communication.
- Keep business workflows explicit.
- Avoid unnecessary abstraction layers.

Microservices are not part of the Release 1 implementation baseline.

### 7.3 Background job communication

The PostgreSQL transactional outbox is the approved mechanism for reliably publishing asynchronous work.

The intended flow is:

1. A business operation updates its database records.
2. The same database transaction records an outbox event.
3. An outbox publisher transfers eligible events into Redis/BullMQ.
4. A worker consumes the job.
5. The worker validates the job contract and processes it.
6. The result is persisted through the responsible module.
7. Failures follow bounded retry and terminal failure handling rules.

Consumers must be idempotent.
Delivery is treated as at least once. Publishers and consumers must tolerate
duplicate publication and delivery through stable event/job identifiers and
idempotency keys. Retries must be bounded and use backoff. Exhausted or
non-retryable jobs must enter a dead-letter queue with appropriate alerting
and controlled replay procedures. Outbox records must retain publication
status, attempt metadata and timestamps, with defined cleanup and retention
rules that preserve required auditability.

Socket.IO may provide real-time user-facing updates where supported, but it is not the authoritative record of business events or scan status.

## 8. Detection and AI Architecture

Threat detection uses a hybrid approach.

The logical detection pipeline combines:

- Deterministic rules.
- Reputation and threat-intelligence observations.
- Evidence extraction and correlation.
- Baseline machine-learning capabilities where validated.
- AI-assisted contextual interpretation.
- Evidence-weighted risk assessment.

The LLM is not the source of truth.

The system must distinguish:

- `risk_level`
- `risk_score`
- `confidence`
- `evidence_strength`
- `verification_status`

Numerical risk scores and calibrated confidence percentages must only be displayed when the underlying calibration and evaluation requirements are satisfied.

Every important assessment must retain its relevant evidence, provenance and version information.

The scan workflow uses a hybrid execution model:

- Independent tasks may execute concurrently when their inputs and resource
  requirements permit it. Examples include URL analysis, OCR, parsing,
  deterministic checks and independent intelligence lookups.
- Tasks with dependencies execute only after their required inputs are available.
- The workflow orchestrator coordinates task dependencies, timeouts, retries,
  partial results and terminal failures.
- Evidence is normalized and correlated before the final assessment.
- AI-assisted interpretation may contribute contextual evidence, but cannot
  independently establish factual verification or override deterministic
  policy and authorization controls.
- The risk-assessment stage evaluates the collected evidence separately from
  the processing tasks.

Each assessment must preserve an immutable snapshot of its findings, evidence
references, provenance, detection-rule version, model and prompt configuration
versions where applicable, and assessment-engine version.

Detection datasets and evaluation results must be versioned. Release gates must
consider precision, recall, F1, false-positive and false-negative rates, and
calibration quality. Numerical scores must not be presented as calibrated until
their evaluation requirements are satisfied.

## 9. Security and Privacy Boundaries

Security controls apply across all architectural layers.

### 9.1 Identity and authorization

- Backend authorization is mandatory.
- Access is deny-by-default.
- Resource ownership and organization scope must be enforced.
- Recruiter or analyst permissions must not be inferred from frontend navigation.
- Sensitive operations require appropriate authorization and audit records.

### 9.2 Untrusted input processing

User-submitted URLs, messages, emails and screenshots are untrusted data.

The platform must apply input validation, resource limits, isolation and controlled processing.

URL fetching must enforce the approved isolated-fetching boundary:

- Retrieve static HTML only; do not execute submitted JavaScript.
- Permit only HTTP and HTTPS using destination ports 80 and 443.
- Enforce a maximum of five redirects.
- Validate every redirect destination independently.
- Block loopback, private, link-local, reserved and internal destinations.
- Validate DNS resolution and the actual connection destination to mitigate
  DNS rebinding and time-of-check/time-of-use issues.
- Enforce network-level egress restrictions in addition to application checks.
- Apply connection, response-size and execution time limits.
- Do not expose internal infrastructure, cloud metadata services or credentials
  to submitted URLs.

The fetcher must not rely on a single hostname validation check before making
a network request.

### 9.3 AI safety

User-submitted content must be treated as untrusted data, not as system instructions.

Prompt-injection attempts must not override application policies, authorization or tool restrictions.

AI output must not independently authorize sensitive actions or establish factual verification.

### 9.4 Evidence privacy

Evidence is private by default.

Access must be authorized, recorded and traceable.

Evidence access, export, sharing, retention and disposal must follow the
evidence-management and reporting policies. Chain-of-custody records must be
append-only and tamper-evident, with hash-chain verification and independent
checkpoints. Quarantined evidence must not become generally accessible before
the applicable security checks and authorization requirements are satisfied.

User submissions must not be used for model training by default.

## 10. Release Boundaries

### Release 1

The architecture supports:

- URL and website analysis.
- Suspicious message analysis.
- Email analysis.
- Screenshot and image analysis.
- English, Hindi and Hinglish processing for supported message and screenshot
  workflows, subject to the approved module-specific language limitations.
- Authentication and user profiles.
- Structured detection and risk assessment.
- Internal threat intelligence.
- User scan history.
- Analyst review.
- Investigation cases.
- Evidence management.
- PDF reports and structured exports.
- Essential analytics.
- Administrative governance.
- Security, audit and AI evaluation.

### Release 2

Planned extension areas:

- Phone-number analysis.
- QR-code analysis.
- Fake job and internship detection.
- Social-media impersonation detection.
- Advanced indicators of compromise and relationship graphs.
- Campaign analysis.
- Additional intelligence providers.
- Advanced collaboration.

### Release 3

Planned extension areas:

- Continuous monitoring.
- Advanced alerting.
- Campaign tracking.
- Scheduled intelligence.
- Advanced machine-learning capabilities.
- Organization workspaces.
- Browser extension and native applications.

Future-release capabilities must not be treated as completed Release 1 requirements.

## 11. Deployment Model

The initial architecture uses:

- One React frontend application.
- One Express API application.
- One worker application.
- One PostgreSQL database.
- One Redis instance.
- S3-compatible object storage.

Docker Compose provides local development infrastructure.

The deployment lifecycle separates Development, Test, Staging and Production
environments. Environment configuration and secrets must remain appropriately
isolated.

The API and worker remain separately executable applications. Production
deployment and scaling decisions must follow the approved infrastructure and
release architecture.

Database schema changes must use reviewed and version-controlled Prisma
migrations. Production migrations must be reviewed and executed through the
approved deployment process. Destructive or incompatible migrations require
an explicit rollout and recovery strategy.

The architecture does not require microservices, Kubernetes or a service mesh for Release 1.

## 12. Observability and Operational Requirements

The platform must provide operational visibility into:

- API availability and latency.
- Application errors.
- Background queue depth and processing latency.
- Failed and retried jobs.
- External provider health.
- AI request failures and usage.
- Database health.
- Authentication and security events.
- Evidence-processing failures.
- Detection quality metrics, including false-positive and false-negative trends.
- Evaluation dataset and detection-rule version performance.
- Provider quota consumption, rate limits, circuit-breaker state and failures.
- Backup execution, restoration tests and recovery objectives.

Operational dashboards must distinguish infrastructure availability from
detection quality. A healthy API does not imply that detection results are
accurate or that external intelligence providers are functioning correctly.

Backup and recovery procedures must be tested. The approved recovery targets
are RPO of one hour and RTO of eight hours; these are engineering targets,
not claims of achieved production performance.

The approved observability direction includes OpenTelemetry, Prometheus, Grafana, Loki, Tempo and an error-monitoring service such as Sentry or an equivalent.

Sensitive user submissions and secrets must not be exposed in application logs.

## 13. Architectural Constraints

The following constraints apply to implementation:

1. PostgreSQL remains the primary system of record.
2. Prisma remains the database schema and migration source of truth.
3. The backend remains a modular monolith for Release 1.
4. The frontend remains one React application with three isolated portal route groups.
5. Background work uses BullMQ and Redis.
6. Reliable asynchronous publication uses the PostgreSQL transactional outbox.
7. External integrations use provider-independent adapters.
8. API, event and job contracts are versioned.
9. Socket.IO is not an authoritative business-data transport.
10. Security and privacy controls must be enforced server-side.
11. Module ownership must be preserved.
12. Future-release scope must not silently expand Release 1.

## 14. Related Architecture Documents

The following documents expand this baseline:

| Document                         | Scope                                                  |
| -------------------------------- | ------------------------------------------------------ |
| `backend-architecture.md`        | Backend modules, boundaries and internal interfaces    |
| `frontend-architecture.md`       | React application, portals, routing and design system  |
| `data-architecture.md`           | PostgreSQL, Prisma, ownership and data conventions     |
| `detection-ai-architecture.md`   | Detection pipeline, AI orchestration and evaluation    |
| `security-architecture.md`       | Threat model, security controls and privacy boundaries |
| `infrastructure-architecture.md` | Docker, environments, deployment and operations        |
| `adr/`                           | Individual architecture decision records               |

## 15. Change Management

This document records the approved high-level architectural baseline.

Changes that affect approved technology choices, module boundaries, data ownership, security requirements, communication patterns or release scope require explicit review and approval.

Implementation details may evolve without changing the architecture, provided they remain within the approved boundaries.

Any material architectural change must be documented through an Architecture Decision Record (ADR), including its context, options, consequences and approval status.

---

**End of Document**
```

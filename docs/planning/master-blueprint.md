# ThreatNexus Master Planning Blueprint

**Status:** CONSOLIDATED DRAFT — evidence-audited
**Scope:** Repository planning baseline for Release 1
**Source authority:** Existing architecture documents and ADRs; implementation status is based on source and test evidence

## 1. Audit result

ThreatNexus is a modular monolith using Node.js, Express, PostgreSQL, Prisma, Redis, BullMQ, a React/Vite frontend, and S3-compatible object storage. The repository is a pnpm monorepo with:

- `apps/api`
- `apps/worker`
- `apps/web`
- `packages/contracts`
- `packages/validation`
- `packages/config`
- `packages/tooling`
- `packages/database`
- `packages/redis`
- `packages/outbox`

Planning is not fully complete. Infrastructure foundations exist, but Release 1 cannot begin as a complete end-to-end product implementation until the 32 claimed module specifications, domain contracts, identity model, and approved scan workflows are reconciled.

The project is **BLOCKED for complete MVP implementation** but **READY WITH TRACKED DECISIONS for independent Phase 7 infrastructure hardening**.

## 2. Repository inventory

| Area                    | Responsibility                                             | Current state                                 | Dependencies                                            | Evidence                                  |
| ----------------------- | ---------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------- | ----------------------------------------- |
| `apps/api`              | Express REST application, health and request middleware    | Implemented foundation only                   | Contracts, validation, database, Redis, config          | `/health`, `/api/v1` root route           |
| `apps/worker`           | Outbox dispatch, BullMQ processing, lifecycle and recovery | Infrastructure implemented; no consumers      | Database, outbox, Redis, BullMQ                         | `jobHandlers = []`                        |
| `apps/web`              | Three-portal React frontend                                | No application source or build entry          | React/Vite dependencies not yet declared beyond package | Build fails: missing `index.html`         |
| `packages/database`     | Prisma client and infrastructure models                    | Implemented for outbox/inbox/dead-letter only | PostgreSQL                                              | Schema valid; live migration not verified |
| `packages/outbox`       | Transactions, dispatcher, inbox, queue                     | Implemented and unit-tested                   | PostgreSQL, Redis, BullMQ                               | 53 outbox tests pass                      |
| `packages/redis`        | Redis URL parsing and clients                              | Implemented and unit-tested                   | ioredis/BullMQ                                          | 26 Redis tests pass                       |
| `packages/contracts`    | API success/error envelope                                 | Implemented and unit-tested                   | None                                                    | 17 contract tests pass                    |
| `packages/validation`   | Shared validation                                          | Pagination only                               | Zod currently not present                               | 15 validation tests pass                  |
| `packages/config`       | Configuration loading                                      | Implemented foundation                        | dotenv                                                  | Source exists                             |
| `infrastructure/docker` | PostgreSQL, Redis and RustFS local services                | Compose defined                               | Docker Desktop and environment values                   | Live services not verified                |
| `docs/`                 | Architecture, module index and Phase 7 contract            | Architecture extensive; module specs absent   | Repository source                                       | 27 Markdown files                         |

Existing uncommitted changes are preserved. The Git worktree contains Phase 7 implementation and documentation changes; this audit did not stage, reset, delete, commit, or push them.

## 3. Approved product scope

### 3.1 Release 1

Approved architecture and README scope includes:

- URL and website analysis
- Suspicious message analysis
- Email analysis
- Screenshot and image analysis
- Authentication and access control
- Hybrid deterministic, threat-intelligence, and AI-assisted detection
- Internal threat intelligence repository
- Scan history and findings
- Investigation cases and evidence management
- Analyst review workflows
- PDF reports and structured exports
- Essential analytics
- Notifications and audit trails
- AI evaluation and governance
- Security, privacy, and operational monitoring

Release 1 detection is evidence-oriented:

- Static URL/HTML analysis only; no browser JavaScript execution
- HTTP and HTTPS URL analysis with restricted ports and redirect limits
- Suspicious messages support English, Hindi, and Hinglish
- Pasted email or one `.eml` file up to 10 MB
- Screenshot/image analysis
- AI output is supporting evidence, not ground truth
- Reanalysis creates immutable history
- Partial failures must not be presented as clean/safe verdicts

### 3.2 Release 2

Explicitly deferred:

- Phone-number analysis
- QR-code analysis
- Fake job and internship detection
- Social-media impersonation detection
- Advanced indicators and campaign relationships
- Additional threat-intelligence providers
- Advanced evidence/case collaboration

### 3.3 Release 3

Explicitly deferred:

- Continuous monitoring
- Campaign tracking
- Scheduled intelligence collection
- Advanced machine-learning capabilities
- Organization workspaces
- Browser extensions
- Native applications

No later-release feature is to be treated as Release 1 implementation.

## 4. Architecture consolidation

### 4.1 Containers and boundaries

```mermaid
flowchart LR
  U[Browser] --> W[React Web]
  W --> A[Express API]
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A --> O[S3-compatible storage]
  A --> X[External providers]
  A -->|outbox event| P
  P --> D[Outbox dispatcher]
  D --> R
  R --> WK[BullMQ worker]
  WK --> P
  WK --> O
```

The modular-monolith rule remains authoritative: API and worker are separate executable applications, but business modules remain cohesive and share one PostgreSQL database. Microservices, Kubernetes, and service meshes are not approved for this baseline.

### 4.2 Backend modules

Approved logical modules:

1. Identity and Access
2. Scan Management
3. Detection and Classification
4. AI Orchestration
5. Threat Intelligence
6. Investigation and Cases
7. Evidence Management
8. Reporting
9. Notifications
10. Administration and Governance
11. Audit

Module ownership and dependencies must follow backend architecture. Modules must not directly mutate another module's tables or bypass service boundaries.

### 4.3 Request and data lifecycle

1. Middleware assigns request identity and request logging context.
2. Authentication validates the principal.
3. Authorization checks permission and resource scope.
4. Validation validates the request.
5. An application service applies business rules.
6. Module repositories perform persistence within an approved transaction.
7. Durable asynchronous work is represented by PostgreSQL outbox records.
8. API responses use the shared success/error envelope.
9. Audit and operational records avoid sensitive raw content.

PostgreSQL is authoritative. Redis/BullMQ is delivery infrastructure, not business state.

### 4.4 Event and worker lifecycle

The approved pattern is at-least-once delivery:

- business write and outbox write in one PostgreSQL transaction
- dispatcher claims due events with PostgreSQL leases
- BullMQ publication uses the stable outbox event UUID as job ID
- worker validates versioned envelopes
- inbox marker and business effects commit atomically
- transient failures retry with bounded backoff
- terminal failures persist controlled dead-letter records
- queue acknowledgement is not proof of business completion

There are currently no registered business consumers.

## 5. Database reference

The only existing application models are infrastructure records:

| Model              | Responsibility                      | Key constraints                                                               |
| ------------------ | ----------------------------------- | ----------------------------------------------------------------------------- |
| `OutboxEvent`      | Durable publication intent          | UUID7 ID, event/aggregate metadata, JSON payload, status/attempt/lease fields |
| `InboxEvent`       | Consumer deduplication              | Unique `(consumerName, eventId)`, processed/created timestamps                |
| `WorkerDeadLetter` | Terminal worker failure persistence | Unique `(consumerName, eventId)`, status and replay metadata                  |

Indexes cover outbox dispatch and aggregate lookup, inbox processing time, and dead-letter status/time. No identity, scan, evidence, case, assessment, notification, report, or audit models exist yet.

Database and migration decisions still missing:

- identity/principal persistence
- scan and processing-run ownership
- findings/evidence/assessment relationships
- immutable assessment and report-history behavior
- retention and deletion/archival policy
- legal-hold policy
- tenant or organization boundaries
- live migration deployment procedure

The existing migrations must not be expanded or replaced without an approved data contract.

## 6. API and contract reference

Existing HTTP surface:

| Method | Route         | Purpose                        | Auth   | Implementation         |
| ------ | ------------- | ------------------------------ | ------ | ---------------------- |
| GET    | `/health`     | Liveness/readiness inputs      | Public | Implemented foundation |
| GET    | `/api/v1`     | API version/status             | Public | Implemented            |
| GET    | `/api/v1/...` | No approved product routes yet | TBD    | Not implemented        |

The public API contract has not been frozen beyond health and root responses. OpenAPI is expected to become authoritative, but no OpenAPI document or product route inventory exists. Proposed endpoints must not be invented until module specifications and approval are present.

## 7. Security and authorization

Approved constraints include:

- deny-by-default authorization
- authentication and resource ownership enforced on the server
- private-by-default submissions and evidence
- secure session and password handling
- role and permission enforcement
- no caller-supplied identity trust
- no anonymous submission by inference
- CSRF/CORS protections as configured
- input validation and bounded request bodies
- SSRF protection for URL fetching
- static URL analysis only in Release 1
- private-IP and internal-network restrictions
- HTTP/HTTPS and ports 80/443 for URL fetches
- maximum five redirects
- file upload validation, malware/quarantine, and private storage
- private evidence access and custody records
- worker service identity, never human impersonation
- secret-safe logs and queue payloads
- auditable administrative operations
- worker, queue, replay, and dead-letter recovery authorization

No identity implementation or authorization policy implementation is present. Frontend route guards will not constitute security.

Security decisions requiring module-specific approval:

- principal/session model
- role and permission matrix
- analyst approval and assignment model
- administrator permissions
- dead-letter replay permission
- submission ownership and anonymous-flow policy
- evidence retention and sharing consent
- provider credential and secret policy

## 8. Scan and detection workflow

Approved lifecycle:

`submission -> validation -> normalization -> queued processing -> analysis -> detection -> risk/assessment -> persistence -> notification -> report`

The architecture distinguishes:

- deterministic detection
- internal/external threat intelligence
- heuristic analysis
- AI-assisted contextual interpretation
- evidence correlation
- separate risk score, confidence, evidence strength, and verification status

`INSUFFICIENT_DATA` is not a risk level. The platform must not turn partial provider failures into a clean/safe verdict. Reanalysis must preserve prior immutable assessments.

Missing approval blocks implementation:

- scan domain model and state transitions
- submission API and ownership
- exact event names and payload schemas
- duplicate/idempotency policy beyond infrastructure deduplication
- retry eligibility and limits
- timeout and partial-result semantics
- exact risk formula and calibration dataset
- confidence/evidence thresholds
- result expiration and retention
- notification and report generation contracts

## 9. Frontend and UX baseline

The React application must use one app with three portal route groups:

- `/app`: Individual User
- `/analyst`: Approved Security Analyst
- `/admin`: Authorized Administrator

Frontend architecture requires permission-aware route guards, dedicated layouts, shared infrastructure, TanStack Query, controlled loading/error/empty states, accessibility, responsive behavior, and backend-independent authorization enforcement.

Current implementation:

- no `index.html`
- no Vite configuration
- no React application source
- no routes or pages
- no authentication UI
- no scan submission UI

The build is currently failing because of the missing entry module.

## 10. Phase 7 status

P07-002 is not yet a verified live completion. Evidence is split as follows:

| Workstream                                 | Evidence-based status                                             |
| ------------------------------------------ | ----------------------------------------------------------------- |
| A Static checks                            | Completed locally                                                 |
| B Dispatcher hardening                     | Completed locally                                                 |
| C Inbox transaction/concurrency            | Completed at unit-test level                                      |
| D DLQ persistence/shutdown observability   | Implemented locally; live and failure semantics remain incomplete |
| E Replay concurrency/recoverability        | Completed at local verification level                             |
| F Worker startup cleanup/lifecycle         | Source exists; live lifecycle verification remains                |
| G Live PostgreSQL/Redis/BullMQ integration | Blocked; live environment unavailable                             |
| H Audit evidence/acceptance update         | Partially complete; canonical planning now needed                 |

Current implementation:

- 162 workspace tests pass across 13 test files
- lint passes
- typecheck passes
- format check passes
- Prisma schema validation passes
- `git diff --check` passes
- web build fails on missing `index.html`
- live PostgreSQL migration/application has not been verified
- live Redis/BullMQ integration has not been verified
- Docker engine and TCP endpoint are unavailable

Phase 7 business integration remains incomplete because the consumer registry is empty and no Identity or Scan Management contract exists.

## 11. Non-functional requirements

Preserved approved targets include:

- modular monolith
- ASVS Level 2 as a design target, not certification
- evidence-first and immutable assessment history
- at-least-once asynchronous delivery
- bounded retry and queue work
- private-by-default data
- API `/api/v1` versioning
- OpenAPI 3.1 as public contract authority
- Vitest, Supertest, and Playwright testing baseline
- Docker-based local environment
- S3-compatible object storage

Targets not documented numerically remain TBD, including performance latency, throughput, availability, recovery objectives, retention periods, backup frequency, and resource scaling targets.

## 12. Testing and quality baseline

Existing automated verification:

- unit tests
- mocked dispatcher and inbox tests
- API middleware and route tests
- Redis and contracts tests
- worker lifecycle/recovery tests

Required but missing:

- live PostgreSQL migration and locking tests
- live Redis/BullMQ publication and worker tests
- real consumer duplicate-effect tests
- database transaction/concurrency tests
- API authorization/resource-ownership tests
- frontend unit, integration, and Playwright tests
- security tests for SSRF, injection, upload, and access control
- failure injection and recovery tests
- migration rollback/restore tests
- end-to-end scan workflows

Mocked queue/database behavior must not be presented as live infrastructure verification.

## 13. Deployment and operations baseline

Docker Compose defines PostgreSQL, Redis, and RustFS. The Compose environment is configured to require secrets from `.env`; actual values must not be recorded in documentation.

Verified local build/setup state:

- Node.js and pnpm workspace dependencies exist
- configuration package exists
- Docker engine is unavailable in the audited session
- PostgreSQL TCP endpoint at `127.0.0.1:5433` refused connections
- Redis/BullMQ live verification not performed
- migrations not applied
- no service was started or data volume changed

No backup, restore, rollback, or disaster-recovery procedure is yet documented with measured objectives.

## 14. Implementation roadmap

The repository has no reconciled numbered module roadmap. The following is a dependency-ordered implementation sequence, not fabricated phase IDs.

| Sequence | Work item                                                  | Current status               | Blocking dependency                      |
| -------- | ---------------------------------------------------------- | ---------------------------- | ---------------------------------------- |
| 1        | Recover/approve module specifications and OpenAPI contract | BLOCKED                      | Missing 32-spec baseline                 |
| 2        | Identity and principal contract                            | BLOCKED                      | Specification approval                   |
| 3        | Shared data access and foundation                          | READY WITH TRACKED DECISIONS | Identity and database conventions        |
| 4        | Scan domain model and API contract                         | BLOCKED                      | Identity, ownership, API approval        |
| 5        | Live Phase 7 infrastructure verification                   | BLOCKED ON ENVIRONMENT       | Docker/PostgreSQL/Redis availability     |
| 6        | One approved end-to-end scan workflow                      | BLOCKED                      | Domain, event, worker consumer contracts |
| 7        | Detection/capability modules                               | BLOCKED                      | Scan workflow contract                   |
| 8        | Evidence, assessment, and history                          | BLOCKED                      | Domain and retention contracts           |
| 9        | Notifications and reporting                                | BLOCKED                      | Persistence and event contracts          |
| 10       | Analyst and administration workflows                       | BLOCKED                      | Identity, permissions, scan contracts    |
| 11       | Web portals                                                | NOT_STARTED                  | API contracts and identity               |
| 12       | Operational monitoring and hardening                       | NOT_STARTED                  | Live runtime and workload                |

No existing approved phase numbering supports a complete replacement roadmap. Missing module specifications must not be invented.

## 15. First implementation milestone

Before product feature implementation, establish the approved contracts:

1. Identity and principal contract
2. Identity and resource permission matrix
3. Scan submission domain model
4. Scan API and event contracts
5. One minimum end-to-end URL submission workflow

The first code milestone should verify the infrastructure foundation with live PostgreSQL and Redis, then implement one approved scan submission and status workflow. Required evidence:

- migration applies successfully
- submitted scan is persisted atomically with an outbox event
- dispatcher publishes exactly the stable event identity
- worker consumes one approved handler
- inbox dedupe prevents duplicate business effects
- API exposes authoritative status/result
- unauthorized submission/access is rejected
- live and unit test evidence are recorded separately

## 16. Readiness gate

| Module/area                     | Status                       | Reason                                                                            |
| ------------------------------- | ---------------------------- | --------------------------------------------------------------------------------- |
| Shared API foundation           | READY WITH TRACKED DECISIONS | Health/version routes and middleware exist; product contract must follow approval |
| Database infrastructure         | READY WITH TRACKED DECISIONS | Infrastructure models and migrations exist; live verification remains             |
| Outbox/inbox/worker scaffolding | READY WITH TRACKED DECISIONS | Unit evidence strong; live infrastructure and business consumers remain           |
| Identity and Access             | BLOCKED                      | No principal/domain/authorization contract                                        |
| Scan Management                 | BLOCKED                      | No domain/API/event contract                                                      |
| Detection and Classification    | BLOCKED                      | No implementation contract and unresolved scoring/calibration decisions           |
| Evidence Management             | BLOCKED                      | No data model, storage policy, or retention contract                              |
| Investigation/Cases             | BLOCKED                      | No module specification                                                           |
| Reporting                       | BLOCKED                      | No snapshot/export contract                                                       |
| Notifications                   | BLOCKED                      | No delivery and preference contract                                               |
| Administration/Governance       | BLOCKED                      | No permissions or operations contract                                             |
| Audit                           | BLOCKED                      | No audit schema/retention/access contract                                         |
| Threat Intelligence             | BLOCKED                      | Provider selections and contracts require approval                                |
| AI Orchestration                | BLOCKED                      | Provider/model/prompt and evaluation governance require approval                  |
| Web application                 | BLOCKED                      | No source, and no product API contracts                                           |

## 17. Definition of Done

A module is not complete until:

- approved requirements and ownership exist
- public/internal contracts are defined
- implementation matches approved behavior
- database migrations are reviewed and verified
- unit and integration tests pass
- authorization and security tests pass
- live required dependencies are verified when applicable
- acceptance evidence is recorded
- documentation and indexes are updated
- no unresolved secret or destructive-operation risk remains

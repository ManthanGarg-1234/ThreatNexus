# ThreatNexus — Infrastructure, Deployment and DevOps Architecture

| Document attribute    | Value                                              |
| --------------------- | -------------------------------------------------- |
| Project               | ThreatNexus                                        |
| Document type         | Infrastructure, Deployment and DevOps Architecture |
| Release               | Release 1                                          |
| Specification version | 1.0                                                |
| Status                | Target architecture; provider not selected         |
| Classification        | Internal engineering documentation                 |
| Primary reference     | Approved ThreatNexus architecture and Module 20    |

## 1. Purpose

This document defines the infrastructure, deployment and DevOps architecture for ThreatNexus.

It establishes:

- Deployment environments and their responsibilities.
- Local development infrastructure.
- Docker and container architecture.
- Application runtime topology.
- Database, Redis and object-storage deployment.
- Environment and secret management.
- CI/CD architecture.
- Build and release processes.
- Database migration strategy.
- Deployment and rollback procedures.
- Backup and restoration strategy.
- Infrastructure security.
- Operational readiness and release requirements.

The objective is to provide a repeatable, secure and maintainable deployment foundation without introducing unnecessary infrastructure complexity during Release 1.

## 1.1 Current implementation status

This document describes the target architecture, not a deployed environment. The repository currently contains local Docker Compose infrastructure for PostgreSQL, Redis and RustFS only. It has no production hosting provider, application container images, reverse-proxy configuration or CI/CD workflows, and no deployment has been attempted. Compose uses Windows-specific `D:/ThreatNexusData/...` bind mounts and requires local environment configuration.

The local API, worker and web application can run from the workspace. Production routing, trusted-proxy behavior, externalized secrets, object-storage integration, migration rollout, monitoring and backup/restore still require a provider-specific implementation and verification. See [Release Readiness](../release-readiness.md).

## 2. Infrastructure Design Principles

### 2.1 Reproducibility

Infrastructure and application environments must be reproducible through version-controlled configuration.

Manual configuration must not become the only record of how an environment operates.

### 2.2 Environment isolation

Development, test, staging and production must remain logically separated.

Production credentials and data must not be reused in ordinary development or testing.

### 2.3 Infrastructure as code

Infrastructure configuration should be version-controlled and reproducible.

Production infrastructure provisioning should use an appropriate infrastructure-as-code solution when the deployment platform is selected.

### 2.4 Least privilege

Every process, container, service account and deployment workflow must receive only the permissions it requires.

### 2.5 Immutable application artifacts

Application builds should produce versioned artifacts.

Production deployments should promote the same tested artifact rather than rebuilding different application code for each environment.

### 2.6 Operational simplicity

Release 1 should use a manageable deployment architecture.

Avoid introducing Kubernetes, service meshes or distributed microservice infrastructure without a demonstrated requirement.

### 2.7 Failure isolation

Failure of one application process or external provider should not unnecessarily bring down unrelated application capabilities.

### 2.8 Observability

Infrastructure and application components must expose sufficient health, performance and operational signals.

## 3. Approved Technology Baseline

| Area                     | Technology                         |
| ------------------------ | ---------------------------------- |
| Frontend                 | React + Vite                       |
| Backend                  | Node.js + Express                  |
| Worker                   | Node.js                            |
| Database                 | PostgreSQL                         |
| ORM and migrations       | Prisma                             |
| Cache and queue          | Redis + BullMQ                     |
| Object storage           | S3-compatible storage              |
| Real-time communication  | Socket.IO                          |
| Containerization         | Docker                             |
| Local orchestration      | Docker Compose                     |
| Monorepo                 | pnpm workspaces                    |
| Source control           | Git                                |
| CI/CD                    | GitHub Actions                     |
| API documentation        | OpenAPI 3.1                        |
| Monitoring and telemetry | OpenTelemetry, Prometheus, Grafana |
| Logs                     | Loki or equivalent                 |
| Distributed tracing      | Tempo or equivalent                |
| Error monitoring         | Sentry or equivalent               |
| Automated testing        | Vitest, Supertest and Playwright   |

The exact production hosting provider and managed service products remain subject to deployment evaluation.

## 4. Deployment Architecture Overview

ThreatNexus uses one modular application repository with independently executable application processes.

The Release 1 runtime consists of:

1. React frontend.
2. Express API process.
3. Background worker process.
4. PostgreSQL database.
5. Redis.
6. S3-compatible object storage.
7. Supporting observability services.

The API and worker share backend modules and application logic but execute as separate processes.

The frontend communicates with the API through the versioned REST interface.

The worker consumes asynchronous jobs published through the transactional outbox and Redis/BullMQ.

### 4.1 Logical deployment topology

```text
                       USERS
                         |
                      HTTPS
                         |
                 Reverse Proxy / Edge
                         |
             +-----------+-----------+
             |                       |
         Web Frontend            API Process
             |                       |
             |                 Express REST API
             |                       |
             +-----------------------+
                                     |
                         +-----------+-----------+
                         |           |           |
                     PostgreSQL    Redis     Object Storage
                         |           |
                   Transactional   BullMQ
                      Outbox        Queue
                                     |
                                Worker Process
                                     |
                         +-----------+-----------+
                         |           |           |
                    URL Analysis  AI Services  Threat Intel
                         |
                   External Network
                   (Restricted Egress)

               Observability and Monitoring
                         |
              Metrics / Logs / Traces
```

This is a logical architecture. Actual network placement, routing and service exposure must follow the selected production platform.

### 4.2 Runtime separation

The following processes must remain independently executable:

- `apps/web`
- `apps/api`
- `apps/worker`

A failure or restart of the worker must not automatically require restarting the frontend.

A frontend deployment must not require a database migration unless an explicit application compatibility dependency exists.

## 5. Repository and Deployment Boundaries

The approved pnpm monorepo contains:

```text
ThreatNexus/
├── apps/
│   ├── web/
│   ├── api/
│   └── worker/
├── packages/
│   ├── config/
│   ├── contracts/
│   ├── tooling/
│   └── validation/
├── infrastructure/
│   └── docker/
├── docs/
├── scripts/
├── .github/
│   └── workflows/
├── .env.example
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

### 5.1 Application ownership

| Directory               | Responsibility                             |
| ----------------------- | ------------------------------------------ |
| `apps/web`              | Frontend application                       |
| `apps/api`              | HTTP API and application services          |
| `apps/worker`           | Background processing                      |
| `packages/contracts`    | Shared API and event contracts             |
| `packages/validation`   | Shared validation schemas                  |
| `packages/config`       | Shared configuration utilities             |
| `packages/tooling`      | Shared development tooling                 |
| `infrastructure/docker` | Container and infrastructure configuration |
| `scripts`               | Repository automation                      |
| `.github/workflows`     | CI/CD workflows                            |

### 5.2 Build boundaries

Each executable application must have a clearly defined build and startup process.

Shared packages must be built or consumed according to their workspace dependency requirements.

A deployment artifact must include the required runtime dependencies without relying on the developer's local machine.

## 6. Deployment Environments

ThreatNexus uses four environments.

| Environment | Purpose                           | Data characteristics                |
| ----------- | --------------------------------- | ----------------------------------- |
| Development | Local feature development         | Synthetic or developer-created data |
| Test        | Automated and integration testing | Disposable test data                |
| Staging     | Production-like validation        | Controlled non-production data      |
| Production  | Real application operation        | Protected production data           |

### 6.1 Development

Development is intended for individual developers.

Requirements:

- Local application execution.
- Docker-based infrastructure dependencies.
- Local environment configuration.
- Fast feedback and debugging.
- Synthetic test data.
- No production secrets.

The frontend, API and worker should run directly through Node.js development commands where practical.

PostgreSQL, Redis and MinIO should run through Docker Compose in the approved local infrastructure setup.

### 6.2 Test

The test environment supports:

- Automated unit tests.
- Integration tests.
- Database integration tests.
- Queue and worker tests.
- API contract tests.
- Security tests.
- End-to-end tests.

Test data must be isolated and disposable.

### 6.3 Staging

Staging should resemble production in architecture and configuration.

It is used for:

- Deployment verification.
- Migration validation.
- End-to-end workflows.
- Authentication and authorization checks.
- Performance testing.
- Security verification.
- Release-candidate acceptance.

Staging must not use unrestricted production data.

### 6.4 Production

Production hosts the real platform.

Requirements:

- Managed or securely operated database.
- Managed or securely operated Redis.
- Private object storage.
- HTTPS.
- Managed secrets.
- Restricted network access.
- Monitoring and alerting.
- Backup and restoration.
- Controlled deployments.
- Documented incident procedures.

Production configuration must not depend on local development assumptions.

## 7. Local Development Infrastructure

### 7.1 Docker Compose

Docker Compose is the approved local infrastructure orchestration mechanism.

It should provide the required infrastructure dependencies:

- PostgreSQL.
- Redis.
- MinIO.

The application processes should run directly through Node.js during normal development.

### 7.2 Infrastructure-only containers

The local Compose configuration should focus on infrastructure dependencies rather than unnecessarily containerizing the entire development workflow.

This preserves:

- Fast source-code changes.
- Debugger compatibility.
- Hot reload.
- Easier application troubleshooting.
- Independent process startup.

### 7.3 Local service boundaries

The following local services are expected:

| Service    | Responsibility                     |
| ---------- | ---------------------------------- |
| PostgreSQL | Application persistence            |
| Redis      | Queue and cache                    |
| MinIO      | Local S3-compatible object storage |

### 7.4 Port configuration

Local services must use explicit and documented host-to-container port mappings.

Port assignments must be configurable where appropriate.

Before starting local infrastructure:

- Inspect existing host port listeners.
- Check Docker container port mappings.
- Check existing Docker Compose projects.
- Avoid collisions with unrelated services.
- Avoid modifying or stopping unrelated containers.

The application must not assume that a default host port is available.

### 7.5 Local data persistence

Named Docker volumes should persist local infrastructure data across container restarts.

Development data must remain separate from production data.

Developers must understand which operations preserve volumes and which operations delete them.

### 7.6 Local infrastructure lifecycle

The documented local lifecycle should support:

- Starting infrastructure.
- Checking container health.
- Viewing logs.
- Restarting individual services.
- Stopping the ThreatNexus Compose project.
- Backing up or resetting local development data when explicitly intended.

Do not use global Docker cleanup commands as part of routine project setup.

## 8. Docker Architecture

### 8.1 Container responsibilities

Docker images should be created for deployable application processes where required:

- Web frontend.
- API.
- Worker.

Infrastructure services should use appropriately maintained upstream images or approved managed services.

### 8.2 Image requirements

Application images should:

- Use trusted base images.
- Pin appropriate dependency versions.
- Install only required runtime packages.
- Avoid unnecessary build tools in production images.
- Run as non-root users where practical.
- Use appropriate filesystem permissions.
- Avoid embedding secrets.
- Include health-check support where useful.

### 8.3 Multi-stage builds

Use multi-stage Docker builds where they reduce image size or separate build-time and runtime dependencies.

Frontend build dependencies should not unnecessarily remain in the production runtime image.

### 8.4 Image tagging

Application images must use identifiable tags.

Recommended tagging information includes:

- Semantic release version.
- Git commit SHA.
- Build identifier.

Avoid relying exclusively on mutable `latest` tags for production deployments.

### 8.5 Container health

Health checks must distinguish:

- Process liveness.
- Service readiness.
- Dependency availability.

A temporary external provider failure should not necessarily mark the entire API process unhealthy.

### 8.6 Resource constraints

Containers must have appropriate resource limits and requests where supported.

Workers performing expensive URL, OCR or AI operations require particular attention to:

- Memory consumption.
- CPU consumption.
- Processing concurrency.
- Execution time.
- Queue depth.

## 9. Frontend Deployment

### 9.1 Build process

The React frontend is built using Vite.

Production output should consist of static assets served through an appropriate web server, CDN or hosting service.

### 9.2 Configuration

Frontend build-time configuration must contain only public information.

Never expose:

- Database credentials.
- Redis credentials.
- Provider API keys.
- Object-storage secrets.
- Signing secrets.
- Private service credentials.

Vite environment variables exposed to browser code are public.

### 9.3 Routing

The deployment must support the application's route groups:

- `/app`
- `/analyst`
- `/admin`

The hosting layer must support SPA route fallback where required.

### 9.4 Caching

Static assets should use content-hashed filenames and appropriate long-lived caching.

HTML entry documents and runtime configuration must use caching rules that allow safe release updates.

### 9.5 Frontend rollback

Frontend releases should be independently replaceable with a previously approved build when backend compatibility permits.

## 10. API Deployment

### 10.1 Runtime

The API runs as a Node.js process using Express.

It exposes the versioned REST API under:

`/api/v1`

### 10.2 Process management

The production environment must manage API process startup, health and restart behavior.

The API should handle:

- Graceful startup.
- Dependency initialization.
- Readiness checks.
- Graceful shutdown.
- In-flight request handling.
- Database connection cleanup.
- Error reporting.

### 10.3 Horizontal scaling

The API should be designed to support multiple instances where required.

Shared state must not depend on one process's local memory.

Sessions, queues and other shared infrastructure state must use the approved persistent services.

### 10.4 API health endpoints

The API should expose separate health endpoints or equivalent checks for:

- Liveness.
- Readiness.
- Operational diagnostics.

Public health responses must not disclose sensitive infrastructure details.

### 10.5 API version compatibility

The API must preserve the approved URL-based major versioning strategy.

Breaking changes require a documented compatibility and migration strategy.

## 11. Worker Deployment

### 11.1 Runtime

The worker runs independently from the API.

It consumes jobs from Redis/BullMQ and coordinates background processing.

### 11.2 Worker responsibilities

Worker responsibilities include:

- URL analysis.
- OCR processing.
- Message and email analysis.
- Threat intelligence lookups.
- AI orchestration.
- Risk assessment.
- Report generation.
- Notification delivery.
- Other approved asynchronous workflows.

### 11.3 Worker scaling

Worker concurrency must be configurable.

Different workload categories may require separate queues or worker concurrency settings.

Do not allow expensive jobs to starve time-sensitive or operationally important jobs.

### 11.4 Worker failure handling

Workers must support:

- Graceful shutdown.
- Job interruption handling.
- Bounded retries.
- Backoff.
- Idempotent processing.
- Dead-letter handling.
- Controlled replay.

### 11.5 Worker isolation

URL-analysis workers require restricted outbound network access.

Other worker capabilities must not automatically inherit unrestricted network permissions.

### 11.6 Worker observability

Monitor:

- Queue depth.
- Waiting jobs.
- Active jobs.
- Failed jobs.
- Retry counts.
- Dead-letter records.
- Job duration.
- Processing throughput.
- Worker health.

## 12. Database Infrastructure

### 12.1 PostgreSQL deployment

PostgreSQL is the primary relational database.

Production should use a managed PostgreSQL service or an appropriately operated database deployment.

### 12.2 Database responsibilities

The database stores:

- User and identity records.
- Profiles.
- Scans.
- Assessments.
- Threat intelligence observations.
- Cases.
- Evidence metadata.
- Reports.
- Notifications.
- Administrative configuration.
- Audit records.
- Transactional outbox records.

### 12.3 Database isolation

Production database access must be restricted to authorized application and operational services.

The database must not be publicly exposed without an explicitly approved architecture and appropriate controls.

### 12.4 Connection management

Application processes must use bounded connection pools.

Total possible connections must account for:

- API instances.
- Worker instances.
- Migration processes.
- Administrative connections.
- Monitoring connections.

Scaling application instances must not unintentionally exhaust database connections.

### 12.5 Database backups

Production backups must follow the approved backup policy.

The backup strategy must support recovery to the agreed recovery objectives.

### 12.6 Database maintenance

Maintenance activities must include:

- PostgreSQL version review.
- Security updates.
- Capacity monitoring.
- Index and query monitoring.
- Storage monitoring.
- Backup verification.
- Restoration exercises.

## 13. Database Migration Strategy

### 13.1 Prisma source of truth

Prisma schema definitions and version-controlled migrations are the approved database schema-management mechanism.

### 13.2 Migration ownership

Database migrations must be committed to the repository.

Schema changes must be reviewed before deployment.

### 13.3 Migration execution

Production migrations must run through a controlled deployment step.

Application instances must not independently attempt to perform production migrations during ordinary startup.

### 13.4 Migration safety

Before a production migration:

- Review schema changes.
- Identify destructive operations.
- Check data compatibility.
- Verify backup availability.
- Estimate migration impact.
- Define rollback or forward-fix procedures.

### 13.5 Expand-and-contract approach

For changes requiring compatibility across application versions, prefer an expand-and-contract migration strategy:

1. Introduce backward-compatible schema additions.
2. Deploy code that supports old and new representations.
3. Migrate existing data where necessary.
4. Deploy code that uses the new representation.
5. Remove obsolete schema elements only after compatibility is established.

### 13.6 Migration failure

A failed migration must not be silently ignored.

The deployment must stop or enter a documented recovery process.

Do not assume that every database migration can be safely reversed automatically.

## 14. Redis and Queue Infrastructure

### 14.1 Redis responsibilities

Redis supports:

- BullMQ queues.
- Queue coordination.
- Job state.
- Cache functionality where approved.
- Other explicitly approved transient state.

PostgreSQL remains the durable source of business truth.

### 14.2 Redis persistence

Production Redis configuration must be selected according to the required queue durability and recovery behavior.

The system must not rely on Redis as the sole authoritative store for business records.

### 14.3 Queue reliability

The approved asynchronous architecture uses:

PostgreSQL transaction → transactional outbox → publisher → Redis/BullMQ → worker.

The outbox ensures that business changes and their corresponding event records are committed atomically.

### 14.4 Retry behavior

Queue processing must support:

- Bounded retries.
- Backoff.
- Idempotent consumers.
- Dead-letter handling.
- Controlled replay.
- Failure observability.

### 14.5 Redis security

Redis must:

- Require appropriate authentication.
- Use restricted network access.
- Avoid public exposure.
- Use managed secrets.
- Have appropriate persistence and recovery configuration.

## 15. Object Storage Infrastructure

### 15.1 Storage architecture

The platform uses S3-compatible object storage for private evidence and other approved binary objects.

MinIO provides local development compatibility.

Production storage may use a managed S3-compatible service after provider evaluation.

### 15.2 Bucket security

Production buckets must:

- Remain private by default.
- Block unintended public access.
- Use restricted service credentials.
- Apply appropriate encryption.
- Follow retention and deletion requirements.
- Support required integrity checks.

### 15.3 Object access

Object access must be mediated through authorized application workflows.

Signed URLs, where used, must be short-lived and restricted to the intended object and operation.

### 15.4 Storage lifecycle

Object storage lifecycle policies must respect:

- Evidence retention.
- Legal holds.
- Account deletion.
- Backup requirements.
- Audit obligations.
- Controlled disposal.

### 15.5 Storage reconciliation

The application must be able to identify discrepancies between database evidence metadata and stored objects.

Orphaned objects and missing objects must be handled through controlled reconciliation procedures.

## 16. Environment Configuration

### 16.1 Configuration principles

Configuration must be environment-specific and validated at application startup.

The application must fail clearly when mandatory configuration is missing or invalid.

### 16.2 Configuration categories

Configuration includes:

- Application environment.
- HTTP server settings.
- Database connection.
- Redis connection.
- Object-storage configuration.
- Authentication settings.
- Session and cookie settings.
- CSRF settings.
- CORS allowlists.
- AI provider settings.
- Threat intelligence provider settings.
- Queue settings.
- Logging and observability.
- File-size and processing limits.
- External service timeouts.

### 16.3 Environment variable naming

Environment variables should use consistent, descriptive names.

Examples include:

- `NODE_ENV`
- `PORT`
- `DATABASE_URL`
- `REDIS_URL`
- `WEB_ORIGIN`
- `API_BASE_URL`
- `SESSION_SECRET`
- `CSRF_SECRET`
- `S3_ENDPOINT`
- `S3_BUCKET`
- `S3_ACCESS_KEY`
- `S3_SECRET_KEY`

These are naming examples, not a finalized exhaustive environment contract.

### 16.4 Example configuration

`.env.example` must contain:

- Required variable names.
- Safe placeholder values.
- Short descriptions where useful.
- No real credentials.
- No production secrets.

### 16.5 Configuration validation

Configuration must be validated before the application accepts traffic or processes jobs.

Invalid production configuration must not silently fall back to insecure development defaults.

### 16.6 Secret separation

Production secrets must be supplied through an appropriate secret-management mechanism.

Do not commit real `.env` files or credentials.

## 17. Secret Management

### 17.1 Secret categories

Secrets include:

- Database credentials.
- Redis credentials.
- Session and CSRF secrets.
- Encryption keys.
- Object-storage credentials.
- AI provider credentials.
- Threat intelligence provider credentials.
- Email service credentials.
- Deployment credentials.

### 17.2 Secret storage

Use an appropriate managed secret store or secure environment-specific secret injection mechanism.

The repository must not contain real secrets.

### 17.3 Secret rotation

Sensitive credentials must support rotation according to operational requirements.

Rotation procedures must account for active sessions, running jobs and external provider integrations.

### 17.4 Secret access

Secret access must be limited to authorized processes and administrators.

CI/CD workflows must receive only the secrets required for their specific operation.

### 17.5 Secret exposure response

If a secret is exposed:

1. Identify the affected credential.
2. Revoke or rotate it.
3. Determine the potential exposure window.
4. Inspect relevant audit and access records.
5. Assess affected systems and data.
6. Record remediation.

## 18. CI/CD Architecture

### 18.1 Platform

GitHub Actions is the approved CI/CD platform.

### 18.2 Pipeline objectives

CI/CD must provide:

- Consistent validation.
- Automated testing.
- Build verification.
- Dependency checks.
- Security checks.
- Artifact creation.
- Deployment traceability.
- Controlled release promotion.

### 18.3 Pull-request validation

Pull requests should trigger appropriate validation:

- Repository formatting.
- ESLint.
- Type checking where configured.
- Unit tests.
- Integration tests where applicable.
- API contract validation.
- Build verification.
- Dependency and security checks.

Required checks must pass before protected changes are merged.

### 18.4 Main branch protection

The main branch should be protected through GitHub repository settings.

Production-ready changes should be merged through reviewed pull requests.

### 18.5 Build artifacts

Successful CI builds should produce identifiable artifacts.

Artifact metadata should record:

- Git commit SHA.
- Release version where applicable.
- Build identifier.
- Build timestamp.
- Dependency lockfile state.

### 18.6 Workflow permissions

GitHub Actions workflows must use least-privilege permissions.

Avoid granting broad repository write permissions to every workflow.

### 18.7 Untrusted pull requests

Workflows that execute untrusted pull-request code must not expose privileged deployment secrets.

### 18.8 Workflow separation

Separate workflows may be used for:

- Pull-request validation.
- Main-branch integration.
- Release creation.
- Container image publishing.
- Deployment.
- Scheduled maintenance checks.

Do not combine unrelated privileged operations into an unnecessarily broad workflow.

## 19. Build and Artifact Management

### 19.1 Reproducible builds

Use the committed pnpm lockfile and consistent Node.js and pnpm versions.

Builds must not silently resolve a different dependency graph.

### 19.2 Dependency installation

CI should use the frozen lockfile installation mode.

Dependency changes must be reflected in the lockfile and reviewed.

### 19.3 Artifact integrity

Build artifacts should have verifiable identity and integrity metadata.

Container images should be traceable to their source commit.

### 19.4 Artifact promotion

The same approved artifact should be promoted between environments when practical.

Avoid rebuilding application code independently for staging and production without a documented reason.

### 19.5 Artifact retention

Artifact retention must follow operational and storage policies.

Keep sufficient release history to support rollback and investigation.

## 20. Deployment Strategy

### 20.1 Deployment process

A production deployment should follow this sequence:

1. Identify the approved release artifact.
2. Verify required CI checks.
3. Review release notes and known issues.
4. Confirm environment configuration.
5. Confirm backup readiness.
6. Evaluate database migration requirements.
7. Execute reviewed migrations.
8. Deploy compatible application processes.
9. Verify health and readiness.
10. Run critical smoke tests.
11. Monitor operational signals.
12. Mark the release successful or initiate recovery.

### 20.2 Deployment ordering

The deployment order must preserve compatibility.

Where schema changes are involved, use the approved migration strategy before deploying code that depends on the new schema.

### 20.3 Deployment approval

Production deployments must require an authorized approval mechanism.

Critical production changes must follow the approved governance and change-management requirements.

### 20.4 Deployment windows

Deployment windows should be selected based on expected user impact, operational capacity and recovery readiness.

No fixed deployment frequency is assumed at this stage.

### 20.5 Deployment verification

A deployment is not successful merely because containers start.

Verification must include application health, database connectivity, queue processing and representative business workflows.

## 21. Rollback and Recovery

### 21.1 Rollback principles

Rollback must restore a known-good application state without creating data inconsistency.

### 21.2 Application rollback

Frontend, API and worker artifacts should be independently replaceable where compatibility permits.

### 21.3 Database compatibility

Database schema changes may prevent simple application rollback.

Use expand-and-contract migrations where required.

### 21.4 Migration recovery

For irreversible or partially completed migrations, use a reviewed forward-fix or restoration strategy.

Do not automatically execute destructive rollback SQL.

### 21.5 Recovery triggers

Recovery may be required when:

- Application startup fails.
- Critical smoke tests fail.
- Authentication is unavailable.
- Data access is inconsistent.
- Queue processing is broken.
- A critical security regression is detected.
- Production error rates exceed approved thresholds.

### 21.6 Recovery verification

After recovery, verify:

- Application readiness.
- Database consistency.
- Queue health.
- Evidence access.
- Authentication and authorization.
- Critical business workflows.
- Monitoring and alerts.

## 22. Backup and Disaster Recovery

### 22.1 Recovery objectives

The approved targets are:

| Objective                      | Target  |
| ------------------------------ | ------- |
| Recovery Point Objective (RPO) | 1 hour  |
| Recovery Time Objective (RTO)  | 8 hours |

These are planning and engineering targets, not demonstrated service guarantees.

They must be validated through actual backup and restoration exercises.

### 22.2 Database backup

The production PostgreSQL backup strategy must support:

- Automated backups.
- Appropriate backup frequency.
- Point-in-time recovery where supported.
- Retention management.
- Integrity verification.
- Controlled restoration.

### 22.3 Object-storage protection

Evidence objects require appropriate durability, backup or replication and integrity verification.

Database backups alone are insufficient because evidence binaries may be stored separately.

### 22.4 Redis recovery

Redis recovery must account for queue persistence and job reconstruction.

The PostgreSQL transactional outbox provides the durable mechanism for republishing eligible work.

### 22.5 Backup security

Backups must:

- Be encrypted where appropriate.
- Have restricted access.
- Be protected from unauthorized deletion.
- Have defined retention.
- Avoid public exposure.
- Be included in recovery exercises.

### 22.6 Restoration exercises

Restoration must be tested periodically.

A successful backup job does not prove that a usable recovery is possible.

### 22.7 Post-restoration reconciliation

After restoration, reconcile:

- Database records.
- Object-storage objects.
- Queue state.
- Transactional outbox records.
- Retention and deletion state.
- Audit integrity.

## 23. Observability and Operational Monitoring

### 23.1 Observability architecture

The approved observability baseline includes:

- OpenTelemetry.
- Prometheus.
- Grafana.
- Loki.
- Tempo.
- Sentry or equivalent.

### 23.2 Metrics

Monitor:

- API request rate.
- API latency.
- Error rates.
- Database connection usage.
- Database query performance.
- Redis health.
- Queue depth.
- Job execution time.
- Worker failure rate.
- Storage utilization.
- External provider health.
- AI request usage and cost.
- Detection pipeline performance.

### 23.3 Logs

Logs should be structured and correlated.

They must not contain passwords, authentication tokens, raw private submissions or unnecessary personal information.

### 23.4 Traces

Distributed traces should connect related operations across:

- API requests.
- Transactional outbox publication.
- Queue processing.
- Worker execution.
- External provider calls.
- Report and notification workflows.

### 23.5 Health checks

Health checks should distinguish application process health from dependency health.

A single unavailable external provider should not necessarily mark the whole platform unhealthy.

### 23.6 Alerts

Alerts should be created for actionable failures, including:

- API unavailability.
- Elevated error rates.
- Database connectivity failure.
- Redis or queue failure.
- Excessive queue backlog.
- Worker crash loops.
- Storage capacity issues.
- Provider outage.
- Backup failure.
- Audit-integrity failure.
- Security-sensitive anomalies.

### 23.7 Service-level objectives

The approved architecture includes a 99.9% API availability target.

This is a target for engineering and operational planning, not a public availability guarantee or demonstrated achievement.

Actual service-level indicators and objectives must be measured before any service-level commitment is made.

## 24. Capacity and Resource Planning

### 24.1 Capacity dimensions

Infrastructure planning must consider:

- Concurrent API users.
- Concurrent scan submissions.
- Worker concurrency.
- OCR processing cost.
- URL-fetching cost.
- AI provider latency and quotas.
- Database connection capacity.
- Redis memory.
- Object-storage growth.
- Report generation load.

### 24.2 Horizontal scaling

The API and worker should be independently scalable.

Scale decisions must be driven by measured workload and resource utilization.

### 24.3 Backpressure

When processing capacity is exhausted, the system must apply controlled backpressure.

Do not allow unlimited job accumulation or uncontrolled memory growth.

### 24.4 External dependency limits

AI and threat intelligence provider limits must be considered when setting worker concurrency and retry behavior.

### 24.5 Capacity alerts

Monitor resource saturation and establish operational thresholds based on observed workloads.

Avoid inventing production capacity guarantees before load testing.

## 25. Infrastructure Security

### 25.1 Network isolation

Production services must use explicit network boundaries.

Databases, Redis and object storage must not be exposed publicly without an approved security design.

### 25.2 Container security

Use:

- Trusted base images.
- Dependency review.
- Non-root execution where practical.
- Minimal images.
- Restricted permissions.
- Resource limits.
- Controlled network access.
- Secure secret injection.

### 25.3 Deployment security

- Restrict production deployment permissions.
- Audit deployment activity.
- Protect CI/CD credentials.
- Require review for critical changes.
- Preserve artifact provenance.
- Avoid privileged execution of untrusted code.

### 25.4 Infrastructure updates

Infrastructure and dependency updates must be reviewed and tested.

Production updates must have a recovery strategy.

### 25.5 SSRF network boundary

URL-analysis workers must have restricted outbound network access.

They must not have unrestricted access to:

- Internal databases.
- Redis.
- Cloud metadata endpoints.
- Internal administration interfaces.
- Other private infrastructure.

### 25.6 Security incident readiness

Infrastructure operations must support containment actions such as disabling a compromised integration, restricting a worker, rotating credentials and preserving relevant logs.

## 26. Release Management

### 26.1 Versioning

Use semantic versioning for application releases.

The release process must identify:

- Version.
- Source commit.
- Build artifact.
- Database migration changes.
- Configuration changes.
- Known limitations.
- Deployment notes.

### 26.2 Release approval

A release must pass required quality, security and operational checks.

### 26.3 Feature flags

Feature flags may be used for controlled activation of functionality.

Flags must not replace backend authorization or security controls.

### 26.4 Release notes

Release notes should document:

- New capabilities.
- Fixes.
- Security changes.
- Migration requirements.
- Operational changes.
- Known issues.

### 26.5 Rollout

Production rollout should be staged when the hosting architecture supports it.

A feature must not be enabled merely because its code has been deployed.

## 27. Operational Runbooks

Operational runbooks should be maintained for common failure scenarios.

Required initial runbooks include:

- Application startup failure.
- API health failure.
- Worker failure.
- Redis outage.
- PostgreSQL outage.
- Queue backlog.
- Failed job and dead-letter investigation.
- Object-storage failure.
- Provider outage.
- Secret rotation.
- Failed migration.
- Production rollback.
- Backup verification.
- Database restoration.
- Security incident containment.

Each runbook should document:

- Symptoms.
- Impact.
- Diagnostic checks.
- Authorized actions.
- Recovery procedure.
- Verification steps.
- Escalation conditions.

Destructive operational commands must require explicit impact review.

## 28. Infrastructure Cost Management

### 28.1 Cost categories

Infrastructure costs include:

- Application hosting.
- PostgreSQL.
- Redis.
- Object storage.
- Bandwidth.
- AI provider usage.
- Threat intelligence provider usage.
- Monitoring and logging.
- Backup storage.
- Build and CI/CD execution.

### 28.2 Cost controls

Use:

- Resource limits.
- Storage retention policies.
- Queue concurrency limits.
- AI usage limits.
- Provider quotas.
- Log retention controls.
- Monitoring of recurring infrastructure costs.

### 28.3 Cost visibility

Production cost monitoring should distinguish fixed infrastructure cost from variable usage cost.

Do not select a hosting provider based solely on its initial advertised price.

### 28.4 Provider selection

Final hosting and managed-service providers must be evaluated for:

- Reliability.
- Security capabilities.
- Data residency requirements.
- Operational complexity.
- Pricing.
- Backup and recovery.
- Scaling characteristics.
- Integration compatibility.
- Exit and migration options.

## 29. Infrastructure Acceptance Criteria

Infrastructure and deployment implementation must satisfy applicable criteria:

- Local infrastructure is reproducible through documented configuration.
- Application processes can run independently.
- Development, test, staging and production are separated.
- Environment configuration is validated.
- Real secrets are not committed.
- Docker images use controlled dependencies and permissions.
- Database migrations are version-controlled and reviewed.
- Queue processing supports idempotency and bounded retries.
- Object storage is private.
- CI validates required quality and security checks.
- Build artifacts are identifiable.
- Production deployment requires authorization.
- Deployment verification includes health and business checks.
- Rollback and recovery procedures are documented.
- Backup and restoration are tested.
- Observability covers application and infrastructure components.
- Operational runbooks exist for critical failure scenarios.

## 30. Explicitly Excluded from Release 1

The following are not mandatory Release 1 infrastructure requirements unless separately approved:

- Kubernetes.
- Service mesh.
- Multi-cloud active-active deployment.
- Complex multi-region orchestration.
- Dedicated enterprise platform engineering team.
- Autonomous infrastructure remediation.
- Unnecessary microservice decomposition.
- Premature database sharding.
- Custom container orchestration.
- Advanced global traffic management.
- Unverified high-availability guarantees.

The architecture should remain extensible without introducing these systems before a real requirement exists.

## 31. Related Documents

This document must be interpreted with:

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/architecture/security-architecture.md`
- `docs/modules/`
- `docs/implementation/`

Module 20 remains authoritative for release and deployment decisions.

Module 18 remains authoritative for observability requirements.

Module 16 remains authoritative for security and recovery objectives.

## 32. Change Management

Changes to this document must be reviewed against approved architecture and module decisions.

A proposed infrastructure change must identify:

1. The problem or requirement.
2. The affected application components.
3. The infrastructure and deployment impact.
4. Security and privacy implications.
5. Availability and recovery implications.
6. Operational complexity.
7. Cost implications.
8. Testing requirements.
9. Rollback or migration strategy.

Changes that contradict approved architecture decisions require explicit review and approval.

Implementation details may evolve without changing this baseline when they preserve the approved architecture and operational requirements.

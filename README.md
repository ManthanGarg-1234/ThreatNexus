# ThreatNexus

### DIGITAL INTELLIGENCE

**Clarity in a world of digital threats.**

> Detect the threat. Understand the evidence. Investigate the connection.

ThreatNexus is an AI-assisted digital threat intelligence and investigation platform designed to help individuals and security analysts identify, understand, assess, and investigate potential digital threats using structured evidence and multiple detection techniques.

**Trust is built on evidence.**

---

## 1. Project Overview

Digital threats increasingly appear through malicious websites, phishing messages, fraudulent emails, manipulated screenshots, and other deceptive online content.

ThreatNexus aims to provide a unified platform for analyzing suspicious digital content, presenting understandable findings, preserving relevant evidence, and supporting structured investigations.

The platform combines:

- Deterministic detection rules.
- Threat intelligence and reputation data.
- AI-assisted contextual analysis.
- Evidence correlation.
- Risk assessment.
- Analyst review and investigation workflows.

ThreatNexus is an evidence-oriented decision-support platform. AI-generated conclusions are not treated as verified facts.

## 2. Product Objectives

1. Help individuals assess suspicious digital content.
2. Provide understandable findings supported by identifiable evidence.
3. Help security analysts investigate and manage reported threats.
4. Maintain traceability between submissions, observations, assessments, and investigation conclusions.
5. Reduce false confidence through evidence provenance, corroboration, and independent verification.
6. Provide administrators with security, governance, and platform-management capabilities.

## 3. Portals

ThreatNexus has three primary portals.

| Portal           | Purpose                                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Individual User  | Submit suspicious content, review findings, manage scan history, and report potential threats. |
| Security Analyst | Review submissions, investigate threats, manage cases, and produce reports.                    |
| Administrator    | Manage platform users, analyst access, governance, configurations, security, and operations.   |

Each portal has dedicated route groups and layouts while sharing common application infrastructure.

## 4. Release Roadmap

### Release 1 — Core Threat Analysis and Investigation

The initial release focuses on:

- URL and website analysis.
- Suspicious message analysis.
- Email analysis.
- Screenshot and image analysis.
- Authentication and access control.
- Hybrid detection and risk assessment.
- Internal threat intelligence repository.
- Scan history and findings.
- Investigation cases and evidence management.
- Analyst review workflows.
- PDF reports and structured exports.
- Essential analytics.
- Notifications and audit trails.
- AI evaluation and governance.
- Security, privacy, and operational monitoring.

### Release 2 — Extended Threat Intelligence

Planned capabilities include:

- Phone number analysis.
- QR code analysis.
- Fake job and internship detection.
- Social media impersonation analysis.
- Advanced indicators of compromise.
- Relationship graphs and campaign analysis.
- Additional threat intelligence providers.
- Advanced evidence and case collaboration.

### Release 3 — Advanced Intelligence and Monitoring

Planned capabilities include:

- Continuous monitoring.
- Advanced threat alerts.
- Campaign tracking.
- Scheduled intelligence collection.
- Advanced machine learning capabilities.
- Organization workspaces.
- Browser extensions and native applications.

Release boundaries are intentional. Features planned for later releases must not be treated as implemented Release 1 functionality.

## 5. Technology Stack

### Frontend

- React
- Vite
- JavaScript
- Tailwind CSS
- shadcn/ui
- Radix UI
- Framer Motion
- Lucide
- Recharts
- Cytoscape.js
- React Router
- Axios
- TanStack Query
- React Hook Form
- Zod

### Backend

- Node.js
- Express.js
- PostgreSQL
- Prisma ORM
- Redis
- BullMQ
- Socket.IO

### Infrastructure and Engineering

- pnpm workspaces
- Docker and Docker Compose
- MinIO or compatible S3 object storage
- Git and GitHub
- GitHub Actions
- OpenAPI 3.1
- Vitest
- Supertest
- Playwright
- OpenTelemetry and supporting observability tools

This is the target stack, not a claim that every listed integration is implemented. See [Project Status](#13-project-status) for the current implemented scope.

## 6. Architecture Overview

ThreatNexus follows a modular monolith architecture.

The initial repository separates the platform into three applications:

| Application   | Responsibility                                     |
| ------------- | -------------------------------------------------- |
| `apps/web`    | React-based user interface and portal experiences. |
| `apps/api`    | Express REST API and business logic.               |
| `apps/worker` | Background processing and asynchronous jobs.       |

Shared packages provide reusable infrastructure and contracts.

| Package               | Responsibility                  |
| --------------------- | ------------------------------- |
| `packages/contracts`  | Shared API and event contracts. |
| `packages/validation` | Shared validation schemas.      |
| `packages/config`     | Shared configuration utilities. |
| `packages/tooling`    | Shared development tooling.     |

### Core Backend Modules

These are planned module boundaries; see [Project Status](#13-project-status) for the subset implemented today.

- Identity and access management.
- Scan submission and management.
- Detection and classification engine.
- AI orchestration.
- Threat intelligence.
- Investigation and case management.
- Evidence management.
- Reporting.
- Notifications.
- Administration and governance.
- Audit.

### Processing Architecture

The platform uses asynchronous processing for workloads that should not block API requests.

PostgreSQL acts as the primary application database. Redis and BullMQ support background jobs. A transactional outbox pattern is used for reliable event publication.

Socket.IO may deliver real-time updates, but it is not the authoritative source of application state.

### Detection Architecture

The target threat-assessment architecture uses a hybrid approach:

1. Deterministic detection rules.
2. Reputation and threat intelligence.
3. Baseline machine learning.
4. AI-assisted contextual analysis.
5. Evidence correlation and risk assessment.

Risk score, risk level, confidence, evidence strength, and verification status are separate concepts.

Numerical scores and confidence percentages must only be presented when appropriately calibrated and validated.
The current scan consumer performs static URL analysis with deterministic rules; the other detection approaches remain roadmap capabilities.

## 7. Repository Structure

```text
ThreatNexus/
│
├── apps/
│   ├── web/
│   ├── api/
│   └── worker/
│
├── packages/
│   ├── contracts/
│   ├── validation/
│   ├── config/
│   └── tooling/
│
├── infrastructure/
│   └── docker/
│
├── docs/
│   ├── architecture/
│   ├── modules/
│   └── implementation/
│
├── scripts/
│
├── .github/
│   └── workflows/
│
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .prettierrc.json
├── .prettierignore
├── eslint.config.js
├── tsconfig.json
├── .env.example
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
└── README.md
```

The repository is organized as a pnpm monorepo. Applications and shared packages are maintained within one version-controlled repository.

## 8. Development Environment

### Prerequisites

The development environment targets:

- Windows 11.
- Node.js 24 or later.
- pnpm 12 or later.
- Git.
- Visual Studio Code.
- Docker Desktop.
- WSL2.

The currently configured development environment uses Node.js `v26.13.1` and pnpm `12.23.0`.

### Initial Setup

Clone the repository after its private GitHub remote has been established:

```powershell
git clone <PRIVATE_REPOSITORY_URL>
cd ThreatNexus
```

Install workspace dependencies:

```powershell
pnpm install --frozen-lockfile
```

### Environment Configuration

The root `.env.example` documents the expected environment variables.

Create a local environment file before starting the API and worker:

```powershell
Copy-Item .env.example .env
```

Set the required local application, PostgreSQL, Redis and S3-compatible storage values. The Compose file also requires RustFS credentials and currently uses Windows bind mounts under `D:/ThreatNexusData`; confirm those paths and preserve existing data before starting or changing local services.

Never commit `.env`, credentials, API keys, private keys, or other secrets.

### Current Development Commands

Run commands from the repository root.

| Command                 | Purpose                                                        |
| ----------------------- | -------------------------------------------------------------- |
| `pnpm run format`       | Format repository files.                                       |
| `pnpm run format:check` | Verify formatting.                                             |
| `pnpm run lint`         | Run ESLint.                                                    |
| `pnpm run typecheck`    | Typecheck the workspace's JavaScript and TypeScript sources.   |
| `pnpm run test`         | Run available workspace tests.                                 |
| `pnpm run build`        | Build applications that have build scripts.                    |
| `pnpm run dev`          | Run the web, API and worker development processes in parallel. |

For local infrastructure, use `docker compose -f infrastructure/docker/compose.yaml up -d postgres redis rustfs` after configuring the required variables. Apply checked-in database migrations with `pnpm --filter @threatnexus/database prisma:migrate:deploy`. Review [Release Readiness](docs/release-readiness.md) before demos or deployments.

## 9. Security and Privacy Principles

Security is a core architectural requirement.

ThreatNexus follows these principles:

- Deny-by-default authorization.
- Role-based and resource-level access control.
- Private-by-default user submissions and reports.
- Explicit consent before sharing private user information.
- Secure session and authentication management.
- Protection against server-side request forgery (SSRF).
- File validation, malware scanning, and quarantine.
- Isolation of untrusted content and AI prompt inputs.
- Encryption in transit and at rest.
- Auditable administrative and investigative actions.
- Controlled evidence access and retention.
- Secure secret management.
- Backup and recovery planning.

The security design targets OWASP Application Security Verification Standard Level 2. This is a design target, not a certification or claim of achieved compliance.

## 10. Detection Integrity and Limitations

ThreatNexus must distinguish between an observation, an assessment, and a verified conclusion.

Important principles:

- AI output is not ground truth.
- External intelligence observations retain their source and provenance.
- Risk thresholds must be calibrated against evaluation datasets.
- False positives and false negatives must be measured.
- Reanalysis must preserve historical assessment records.
- Evidence and investigation conclusions must remain distinguishable.
- Inconclusive results must be presented honestly.

ThreatNexus is not a replacement for antivirus software, professional digital forensics, law enforcement, or established threat intelligence providers.

A scan result should not be interpreted as a guarantee that content is safe or malicious.

## 11. Engineering Standards

The project follows these development practices:

- Modular architecture with clear ownership boundaries.
- Version-controlled API contracts.
- Consistent API success and error envelopes.
- Input validation at system boundaries.
- Centralized configuration and secret handling.
- Automated formatting and linting.
- Unit, integration, and end-to-end testing.
- Version-controlled database migrations.
- Auditable changes to sensitive configurations.
- Small, verifiable implementation tasks.
- Git commits after every completed and verified development phase.

The main branch should remain stable. Substantial changes should be developed through focused feature branches once the remote repository and CI workflow are established.

## 12. Documentation

Detailed project documentation will be maintained inside `docs/`.

| Directory                   | Documentation                                                                   |
| --------------------------- | ------------------------------------------------------------------------------- |
| `docs/architecture/`        | System architecture, design decisions, infrastructure, and technical standards. |
| `docs/modules/`             | Detailed module specifications and functional requirements.                     |
| `docs/implementation/`      | Development backlog, task identifiers, dependencies, and acceptance criteria.   |
| `docs/release-readiness.md` | Verified local evidence, demo steps, and production blockers.                   |

The repository documentation is the source of truth for approved technical decisions and implementation requirements.

## 13. Project Status

**Current stage: Local functional baseline; not production-release ready.**

Implemented in this checkout:

- React/Vite web application, Express API and background worker.
- Individual login, email verification and logout endpoints. Registration exists as an internal module but is not exposed as an HTTP route.
- URL scan submission, history/detail retrieval, a transactional outbox, BullMQ delivery and an idempotent scan consumer.
- SSRF-conscious HTTP(S) fetching, static observations, deterministic findings and persisted risk assessment.
- PostgreSQL schema/migrations, Redis integration and local Docker Compose infrastructure.

Release blockers and limitations:

- No production hosting provider, deployment, application container images, reverse-proxy configuration or CI/CD workflow is selected or present.
- Public registration and production email delivery are not wired; a verified account must already exist for a login demo.
- S3-compatible storage settings are required by configuration, but no application storage client or feature is currently wired.
- The Compose file is local infrastructure only and uses machine-specific Windows data paths.
- Browser E2E, fresh-database initialization, production backup/restore and deployment smoke tests remain unverified.

See [Release Readiness](docs/release-readiness.md) for the verified local evidence, safe demo steps and deployment blockers.

## 14. License and Project Usage

ThreatNexus is currently a private development project.

No public open-source license or redistribution permission is declared at this stage. Do not assume the project is open source.

---

**ThreatNexus — Digital Intelligence**

_Trust is built on evidence._

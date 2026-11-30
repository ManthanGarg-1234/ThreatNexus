# ADR-002: pnpm Monorepo and Workspace Structure

## Status

Accepted

## Context

ThreatNexus contains multiple applications and shared packages:

- React web application.
- Express API.
- Background worker.
- Shared API contracts.
- Shared validation.
- Shared configuration.
- Shared development tooling.

Maintaining these components in independent repositories would introduce additional version coordination, duplicated configuration and integration overhead.

The project also requires consistent dependency management, reproducible installation and coordinated development across shared packages.

## Decision

ThreatNexus will use a **pnpm monorepo** with pnpm workspaces.

The repository will contain the following primary workspace areas:

- `apps/web`
- `apps/api`
- `apps/worker`
- `packages/contracts`
- `packages/validation`
- `packages/config`
- `packages/tooling`

A root workspace configuration will coordinate dependency installation and workspace commands.

Shared packages will provide reusable contracts, validation rules, configuration and development tooling.

Applications will retain clear ownership of their application-specific implementation.

The monorepo will use one version-controlled lockfile to provide consistent dependency resolution across workspaces.

## Alternatives considered

### Multiple independent repositories

Not selected for the initial architecture.

Separate repositories would require additional coordination for shared contracts, dependency versions and cross-application changes.

### npm workspaces

Not selected.

pnpm was approved as the package manager and workspace solution for the project.

### Yarn workspaces

Not selected.

Introducing another package-management tool would conflict with the approved pnpm-based development environment.

## Consequences and trade-offs

### Positive consequences

- Centralized dependency management.
- Consistent workspace installation.
- Easier sharing of contracts and validation logic.
- Coordinated changes across applications and packages.
- One repository history for the initial product.
- Simplified local development and CI configuration.

### Negative consequences

- The repository requires clear workspace boundaries.
- A root-level dependency change can affect multiple applications.
- CI must avoid unnecessary work when only unrelated packages change.
- Shared packages can become sources of coupling if responsibilities are not controlled.

### Required controls

- Maintain explicit workspace manifests.
- Keep shared packages focused on reusable responsibilities.
- Avoid circular workspace dependencies.
- Commit the pnpm lockfile.
- Use consistent formatting, linting and type-checking configuration.
- Validate cross-workspace changes through automated checks.

## Related decisions and documentation

- Infrastructure and Deployment Architecture: `docs/architecture/infrastructure-deployment-architecture.md`
- Frontend Architecture: `docs/architecture/frontend-architecture.md`
- Module 28: Roadmap and Implementation Strategy.
- Module 30: Development Environment.
- Module 31: Development Workflow and Tooling.

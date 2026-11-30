# ADR-008: Secure Sessions, Refresh Rotation and Role-Based Access Control

## Status

Accepted

## Context

ThreatNexus has three distinct portals:

- Individual User.
- Security Analyst.
- Administrator.

These portals expose different data, workflows and privileges.

Authentication alone is insufficient because every protected operation must also enforce role permissions, resource ownership, company or investigation scope where applicable, account state and consent requirements.

The platform handles sensitive submissions and investigation evidence, making token security, session revocation and authorization enforcement critical.

Frontend route protection cannot be treated as a security boundary.

## Decision

ThreatNexus will use a **secure cookie-based authentication and server-authoritative authorization architecture**.

Approved authentication and session controls include:

- Email verification.
- Google authentication.
- Argon2id password hashing.
- Secure HTTP-only cookies.
- Short-lived access tokens.
- Refresh-token rotation.
- Server-side session management.
- Session revocation.
- CSRF protection.
- Multi-factor authentication mandatory for analysts and administrators.
- Optional MFA for individual users.
- Controlled administrator provisioning.
- Analyst approval before privileged analyst access.

The authorization model will use deny-by-default RBAC.

Application roles are:

- `INDIVIDUAL`
- `ANALYST`
- `ADMIN`
- `SYSTEM`

Every protected backend operation must enforce authorization independently of frontend visibility or route guards.

Authorization decisions must account for:

- Account state.
- Active role and permissions.
- Resource ownership.
- Relevant organizational or investigation scope.
- Consent requirements.
- Permitted state transitions.

Frontend route guards and permission-aware navigation are usability controls only. Express services remain the authoritative enforcement layer.

## Alternatives considered

### Long-lived bearer tokens in browser storage

Not selected.

Persisting authentication tokens in JavaScript-accessible browser storage increases exposure if an XSS vulnerability occurs.

### Frontend-only authorization

Not selected.

Client-side controls can be bypassed and cannot enforce resource-level security.

### Role checks without resource ownership checks

Not selected.

A user must not gain access to another user's private scans or evidence merely because the user has an authenticated role.

### Shared unrestricted administrator accounts

Not selected.

Privileged access must be attributable to individual authorized identities.

## Consequences and trade-offs

### Positive consequences

- Stronger browser session protection.
- Server-controlled revocation.
- Explicit privilege boundaries.
- Resource-level authorization.
- Better auditability of privileged actions.
- Consistent enforcement across application interfaces.

### Negative consequences

- Session and refresh-token lifecycle management adds complexity.
- Cookie-based authentication requires CSRF defenses.
- MFA introduces additional onboarding and recovery workflows.
- Authorization policies require comprehensive testing.
- Permission changes must be reflected consistently across sessions.

### Required controls

- Argon2id password hashing.
- Secure, HTTP-only and appropriately scoped cookies.
- Refresh-token rotation and reuse detection.
- Server-side session revocation.
- CSRF protection.
- MFA enforcement for privileged roles.
- Deny-by-default authorization.
- Resource ownership and scope validation.
- Account-state checks.
- Security-event audit records.
- Authorization tests at service and API boundaries.

## Related decisions and documentation

- Backend Architecture: `docs/architecture/backend-architecture.md`
- Frontend Architecture: `docs/architecture/frontend-architecture.md`
- Security Architecture: `docs/architecture/security-architecture.md`
- API Contracts Architecture: `docs/architecture/api-contracts-architecture.md`
- Module 01: Identity and Access Management.
- Module 02: User Profiles and Privacy.
- Module 15: Administration and Governance.
- Module 16: Security and Privacy Architecture.

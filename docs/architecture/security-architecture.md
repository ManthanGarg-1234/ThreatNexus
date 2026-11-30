# ThreatNexus — Security Architecture and Threat Model

| Document attribute    | Value                                                       |
| --------------------- | ----------------------------------------------------------- |
| Project               | ThreatNexus                                                 |
| Document type         | Security Architecture and Threat Model                      |
| Release               | Release 1                                                   |
| Specification version | 1.0                                                         |
| Status                | Architecture baseline                                       |
| Classification        | Internal engineering documentation                          |
| Primary reference     | Approved ThreatNexus architecture and module specifications |

## 1. Purpose

This document defines the security architecture and threat model for ThreatNexus Release 1.

It establishes:

- Security objectives and design principles.
- Protected assets and security assumptions.
- Trust boundaries and data flows.
- Threat actors and attack scenarios.
- STRIDE-based threat analysis.
- Identity, authentication and authorization controls.
- Application, API, database and infrastructure security.
- SSRF-resistant URL analysis.
- File, evidence and object-storage security.
- AI and prompt-injection security.
- Privacy, retention and audit requirements.
- Security testing, monitoring and incident response expectations.

This document is intended to guide implementation, security reviews, testing and operational decisions.

It does not claim that ThreatNexus is independently certified, penetration-tested, compliant with a particular regulatory framework or capable of detecting every digital threat.

## 2. Security Objectives

ThreatNexus must protect the confidentiality, integrity and availability of platform resources while preserving the reliability and traceability of threat assessments.

### 2.1 Confidentiality

The platform must prevent unauthorized access to:

- Account credentials and authentication sessions.
- Personal profile information.
- Private scan submissions.
- Suspicious messages and email content.
- Uploaded screenshots and evidence.
- Threat assessments and investigation records.
- Case discussions and analyst notes.
- Reports and exported information.
- Internal security configurations.
- Provider credentials and operational secrets.

Private information must not become public merely because a resource identifier is known.

### 2.2 Integrity

The platform must protect:

- Scan submissions and their processing history.
- Evidence metadata and integrity references.
- Threat intelligence observations and provenance.
- Risk assessments and their version information.
- Case state transitions and conclusions.
- Administrative configuration changes.
- Audit events and checkpoints.
- Background job execution and event processing.

Historical assessments must remain distinguishable from newer reanalysis results.

### 2.3 Availability

The platform must protect against:

- Excessive request volume.
- Automated submission abuse.
- Resource-exhaustion attacks.
- Malformed or oversized uploads.
- Expensive URL-analysis operations.
- Background queue overload.
- External provider failures.
- Database and storage exhaustion.
- Repeated retry storms.

Availability controls must prevent one user, submission or integration from exhausting shared resources.

### 2.4 Accountability and traceability

Security-sensitive actions must be attributable to an authenticated actor or an explicitly identified system process.

Important actions must produce appropriate audit records without unnecessarily copying sensitive user-submitted content into logs.

## 3. Approved Security Architecture Baseline

The following decisions are already approved and must remain consistent across implementation.

| Area                         | Approved baseline                                              |
| ---------------------------- | -------------------------------------------------------------- |
| Backend                      | Node.js and Express modular monolith                           |
| Frontend                     | React application with separate portal route groups            |
| Database                     | PostgreSQL                                                     |
| ORM                          | Prisma                                                         |
| Background processing        | Redis and BullMQ                                               |
| Durable asynchronous handoff | PostgreSQL transactional outbox                                |
| Authentication               | Secure HTTP-only cookies                                       |
| Password hashing             | Argon2id                                                       |
| Session management           | Server-side sessions and refresh-token rotation                |
| Authorization                | Backend-enforced RBAC and resource-level authorization         |
| API                          | Versioned REST API                                             |
| API documentation            | OpenAPI 3.1                                                    |
| Evidence storage             | Private S3-compatible object storage                           |
| Real-time communication      | Authenticated and authorized Socket.IO                         |
| Audit integrity              | Append-only records, hash chaining and independent checkpoints |
| Security model               | STRIDE-based threat analysis                                   |
| Security target              | OWASP ASVS Level 2 as an engineering target                    |

These technologies and controls do not independently guarantee security. Their implementation and configuration must be verified.

## 4. Security Design Principles

### 4.1 Secure by default

- Deny access unless explicitly authorized.
- Keep user resources private by default.
- Do not expose evidence through public object-storage URLs.
- Do not enable unnecessary network or filesystem access.
- Do not expose development diagnostics in production.
- Do not enable dangerous functionality merely because a client requests it.

### 4.2 Defense in depth

Security must not depend on one middleware, one validation function or one infrastructure component.

For example, URL-analysis SSRF protection requires layered validation at input acceptance, DNS resolution, redirect handling, connection establishment and network egress.

### 4.3 Least privilege

Every component must receive only the permissions necessary for its responsibilities.

This applies to:

- Individual users.
- Analysts.
- Administrators.
- API processes.
- Worker processes.
- Database accounts.
- Object-storage credentials.
- External provider credentials.
- CI/CD workflows.

### 4.4 Explicit trust boundaries

Information crossing a trust boundary must be treated as untrusted until validated.

This includes:

- Browser requests.
- Uploaded files.
- URLs and remote responses.
- Email content.
- OCR output.
- LLM output.
- External intelligence-provider responses.
- Background job payloads.
- Real-time events.

### 4.5 Evidence before conclusions

Threat assessments must distinguish observed evidence from interpretation.

An LLM response must not be treated as verified evidence merely because it is confidently worded.

### 4.6 Minimize sensitive data

Collect, process, retain and disclose only the information required for the approved purpose.

User submissions must not be used for model training by default.

### 4.7 Fail safely

Security-control failures must not silently downgrade the platform into an insecure state.

Examples:

- If authorization cannot be established, deny access.
- If a file cannot be safely inspected, quarantine or reject it.
- If a URL destination cannot be validated, do not fetch it.
- If an external provider is unavailable, report incomplete intelligence rather than inventing a result.
- If audit persistence fails for an operation requiring an audit record, apply the operation's defined failure policy rather than silently discarding the event.

## 5. Assets and Security Classification

### 5.1 Critical assets

| Asset                            | Classification | Primary security concern          |
| -------------------------------- | -------------- | --------------------------------- |
| Password hashes                  | Restricted     | Credential compromise             |
| Authentication sessions          | Restricted     | Account takeover                  |
| Refresh tokens                   | Restricted     | Session hijacking                 |
| Private scan content             | Restricted     | Unauthorized disclosure           |
| Uploaded evidence                | Restricted     | Disclosure and tampering          |
| Provider credentials             | Restricted     | External account compromise       |
| Encryption keys                  | Restricted     | Data compromise                   |
| Audit integrity material         | Restricted     | Loss of accountability            |
| Risk configurations              | Confidential   | Detection manipulation            |
| Threat intelligence records      | Confidential   | Integrity and provenance          |
| Case records                     | Confidential   | Unauthorized investigation access |
| User profile information         | Confidential   | Privacy violation                 |
| Operational telemetry            | Internal       | Sensitive metadata leakage        |
| Public application documentation | Public         | Information disclosure review     |

Classification must be reflected in storage, access control, logging, export and retention decisions.

### 5.2 Asset ownership

Each module owns the security rules for its business records.

Shared infrastructure may provide authentication, storage, validation, logging and monitoring, but must not bypass module-level authorization and lifecycle rules.

## 6. Threat Actors

The threat model considers the following actor categories.

| Actor                              | Capabilities and objectives                                           |
| ---------------------------------- | --------------------------------------------------------------------- |
| Unauthenticated attacker           | Exploit public endpoints, submit malicious input, enumerate resources |
| Malicious authenticated user       | Abuse authorized functionality, access other users' resources         |
| Compromised individual account     | Access private scans, reports and profile information                 |
| Malicious analyst                  | Misuse privileged investigation access or manipulate conclusions      |
| Compromised administrator account  | Modify security settings, users and platform configuration            |
| Malicious file submitter           | Upload crafted files, exploit parsers or exhaust resources            |
| Malicious website operator         | Exploit URL fetching to access internal services                      |
| Prompt-injection attacker          | Manipulate AI interpretation through submitted content                |
| Compromised external provider      | Return malicious, inaccurate or manipulated intelligence              |
| Supply-chain attacker              | Introduce malicious dependencies, packages or build artifacts         |
| Insider with infrastructure access | Access stored data, credentials or operational systems                |
| Automated abuse network            | Perform scanning, credential attacks or resource exhaustion           |

Threat actors may possess overlapping capabilities.

The platform must not assume that authenticated users, analysts, external providers or AI-generated content are inherently trustworthy.

## 7. Trust Boundaries

### 7.1 Browser to application boundary

The browser is an untrusted environment.

All requests must be validated by the backend regardless of frontend validation or route guards.

Controls include:

- Secure session cookies.
- CSRF protection.
- Input validation.
- Server-side authorization.
- Output encoding.
- Rate limiting.
- Safe error responses.

### 7.2 API to backend module boundary

Backend modules communicate through explicit application-service interfaces.

A module must not directly modify another module's owned records while bypassing its authorization, validation or lifecycle rules.

### 7.3 Backend to database boundary

Database access must use approved application data-access mechanisms.

Controls include:

- Restricted database credentials.
- Parameterized queries.
- Prisma as the default ORM.
- Controlled raw SQL where justified.
- Transaction boundaries.
- Referential integrity.
- Sensitive-field protection.
- Audited administrative access.

### 7.4 Backend to worker boundary

Background jobs are untrusted input from the perspective of the receiving worker.

Every job must validate:

- Job type and version.
- Payload structure.
- Referenced resource existence.
- Processing eligibility.
- Ownership or authorization context where applicable.
- Idempotency requirements.
- Retry policy.

A job payload must not grant authority merely by containing a user ID or resource ID.

### 7.5 Worker to external network boundary

Workers performing URL analysis and provider lookups must use controlled outbound network access.

URL-analysis workers require a stricter network policy than ordinary API processes.

### 7.6 Application to object-storage boundary

Evidence objects must remain private.

Object access requires application authorization, controlled storage credentials and appropriate integrity verification.

### 7.7 Application to AI-provider boundary

Only approved, minimized information may cross the AI-provider boundary.

Provider requests must follow configured privacy, retention and data-sharing policies.

### 7.8 Administrator boundary

Administrative functions require stronger authorization, auditability and change controls.

High-impact operations must follow the approved maker-checker requirements.

## 8. STRIDE Threat Analysis

STRIDE is used to classify security threats.

| Category               | Threat                      | Examples                                | Required controls                                                 |
| ---------------------- | --------------------------- | --------------------------------------- | ----------------------------------------------------------------- |
| Spoofing               | Impersonation               | Stolen credentials, forged session      | Secure authentication, session revocation, MFA                    |
| Tampering              | Unauthorized modification   | Altered assessments, modified evidence  | Authorization, immutable histories, integrity checks              |
| Repudiation            | Denial of actions           | User denies changing a case             | Audit events, timestamps, actor attribution                       |
| Information disclosure | Data exposure               | Cross-user scan access, public evidence | Resource authorization, private storage, encryption               |
| Denial of service      | Resource exhaustion         | Queue flooding, oversized uploads       | Rate limits, quotas, bounded processing                           |
| Elevation of privilege | Unauthorized privilege gain | Analyst access to admin functions       | Deny-by-default RBAC, resource checks, privileged-action controls |

### 8.1 Spoofing scenarios

Potential attacks:

- Password guessing.
- Credential stuffing.
- Session-cookie theft.
- Refresh-token replay.
- Account enumeration.
- Abuse of account recovery.
- Forged or improperly validated identity claims.

Required protections:

- Argon2id password hashing.
- Login rate limiting and abuse monitoring.
- Secure HTTP-only cookies.
- Refresh-token rotation.
- Session revocation.
- Email verification.
- MFA for analysts and administrators.
- Optional MFA for individuals.
- Safe account-recovery workflows.
- Consistent authentication error behavior.

### 8.2 Tampering scenarios

Potential attacks:

- Modifying stored assessment records.
- Changing case conclusions without authorization.
- Replacing evidence objects.
- Altering provider observations.
- Manipulating risk configuration.
- Replaying background jobs.
- Changing report content after approval.

Required protections:

- Module-owned write operations.
- Immutable assessment history.
- Evidence integrity metadata.
- Controlled state transitions.
- Versioned configuration.
- Idempotent job processing.
- Append-only audit history.
- Independent review where required.

### 8.3 Repudiation scenarios

Potential attacks:

- Denying an administrative action.
- Disputing an evidence-access event.
- Denying a case assignment or conclusion change.
- Disputing a configuration modification.

Required protections:

- Actor attribution.
- Server-generated timestamps.
- Action and target identifiers.
- Operation outcome.
- Correlation identifiers where appropriate.
- Tamper-evident audit records.
- Independent audit checkpoints.

Audit records must not be represented as legally conclusive proof without appropriate independent validation.

### 8.4 Information disclosure scenarios

Potential attacks:

- Accessing another user's scan.
- Guessing evidence URLs.
- Exposing private reports through exports.
- Leaking secrets in logs.
- Returning sensitive database errors.
- Sharing private submissions with an AI provider without authorization.
- Exposing data through analytics or notifications.

Required protections:

- Resource-level authorization.
- Private-by-default resources.
- Safe serializers.
- Data minimization.
- Private object storage.
- Expiring and revocable report shares.
- Redacted logs.
- Explicit consent for applicable sharing workflows.

### 8.5 Denial-of-service scenarios

Potential attacks:

- Excessive scan submission.
- Oversized files.
- Repeated expensive URL fetches.
- Queue flooding.
- Infinite or excessive redirect behavior.
- Slow remote servers.
- Retry storms.
- Expensive search or report queries.

Required protections:

- Rate limits.
- Upload-size limits.
- Request timeouts.
- Bounded redirects.
- Processing concurrency limits.
- Queue backpressure.
- Bounded retries.
- Circuit breakers.
- Query pagination.
- Operational alerts.

### 8.6 Elevation-of-privilege scenarios

Potential attacks:

- Individual user accessing analyst functionality.
- Analyst modifying administrator settings.
- Cross-user resource access.
- Accessing another analyst's restricted case.
- Exploiting frontend-only authorization.
- Abusing an insecure administrative API.

Required protections:

- Backend-enforced RBAC.
- Resource-level permission checks.
- Account-state enforcement.
- Company or ownership scope where applicable.
- Explicit administrative permissions.
- Maker-checker workflows.
- Deny-by-default authorization.

## 9. Identity and Authentication Security

### 9.1 Password security

- Hash passwords using Argon2id.
- Never store plaintext passwords.
- Never log passwords or authentication secrets.
- Use secure password-reset procedures.
- Apply appropriate password length and validation rules.
- Prevent unsafe account-recovery behavior.
- Avoid exposing whether an email address belongs to an account through inconsistent public responses.

### 9.2 Session security

Authentication uses secure HTTP-only cookies and server-side session management.

Cookie configuration must include appropriate:

- `HttpOnly`.
- `Secure` in production.
- `SameSite` policy.
- Domain and path scope.
- Expiration.

Session management must support:

- Session expiration.
- Session revocation.
- Refresh-token rotation.
- Detection and handling of refresh-token reuse.
- Logout invalidation.
- Account suspension enforcement.

Tokens must not be stored in browser local storage as the primary authentication mechanism.

### 9.3 Multi-factor authentication

MFA is mandatory for analysts and administrators.

MFA is optional for individual users.

MFA enrollment, recovery and reset operations must be protected against account takeover.

### 9.4 Account lifecycle

The approved account states are:

- Pending.
- Active.
- Suspended.
- Deleted.

Every authenticated operation must respect account state.

Suspended or deleted accounts must not continue using previously issued sessions without explicit authorization under an approved recovery or administrative workflow.

### 9.5 OAuth and Google authentication

Google authentication must validate the provider's identity response and required claims.

The application must not trust unverified identity attributes supplied by the browser.

Account linking must use a secure, explicit workflow.

## 10. Authorization Architecture

### 10.1 Approved roles

The approved application roles are:

- `INDIVIDUAL`
- `ANALYST`
- `ADMIN`
- `SYSTEM`

These roles are not interchangeable.

### 10.2 Authorization requirements

The backend must enforce:

- Role permissions.
- Resource ownership.
- Resource visibility.
- Case assignment and collaboration permissions.
- Account lifecycle state.
- Consent requirements.
- Administrative privileges.
- Allowed state transitions.

### 10.3 Deny-by-default

Every protected operation must require an explicit authorization decision.

Unknown roles, missing permissions and unresolved resource ownership must result in denial.

### 10.4 Resource-level authorization

Knowing a resource identifier must never grant access.

The backend must verify the actor's permission for the specific resource and operation.

This requirement applies to:

- Scans.
- Reports.
- Evidence.
- Cases.
- Notifications.
- Profiles.
- Exports.
- Administrative resources.

### 10.5 Frontend authorization

Frontend route guards and permission-aware navigation are usability mechanisms only.

They are not security boundaries.

Every protected backend operation must independently authorize the request.

## 11. API and Application Security

### 11.1 Input validation

All externally supplied input must be validated on the backend.

Validation must cover:

- Type and format.
- Length.
- Allowed values.
- Nested structures.
- File metadata.
- Identifiers.
- Query parameters.
- Pagination limits.
- State-transition eligibility.

Validation schemas must be shared or kept consistent with the approved API contracts.

### 11.2 Output handling

- Use context-appropriate output encoding.
- Do not render untrusted HTML as trusted markup.
- Sanitize content when HTML rendering is explicitly required.
- Use explicit response serializers.
- Exclude secrets and internal-only fields.
- Avoid exposing raw stack traces or database errors.

### 11.3 Cross-site scripting

The frontend must treat user-submitted text, OCR output, provider responses and AI-generated text as untrusted.

Controls include:

- Safe React rendering.
- Avoiding unsafe HTML injection.
- Sanitization for approved rich-text workflows.
- Appropriate Content Security Policy.
- Dependency maintenance.
- Safe handling of external links.

### 11.4 Cross-site request forgery

State-changing browser requests must follow the approved CSRF strategy.

The implementation must validate the required CSRF token or header and use appropriate cookie settings.

### 11.5 SQL injection

Use Prisma and parameterized database access by default.

Raw SQL must use safe parameterization.

Never concatenate untrusted input into executable SQL.

### 11.6 HTTP security

Production deployment must configure appropriate:

- HTTPS.
- Security headers.
- Content Security Policy.
- HSTS where appropriate.
- MIME-type protections.
- Referrer policy.
- CORS allowlists.
- Request-size limits.

CORS must not be treated as an authorization mechanism.

### 11.7 Error handling

Production responses must not disclose:

- Stack traces.
- Database credentials.
- Internal network addresses.
- Provider secrets.
- Session tokens.
- Sensitive infrastructure configuration.

Errors must use the approved machine-readable API error contract.

## 12. SSRF-Resistant URL Analysis

URL analysis is one of the highest-risk platform capabilities because the application fetches resources specified by users.

A malicious user may attempt to make the platform access internal services, cloud metadata endpoints, private infrastructure or other protected network destinations.

### 12.1 Isolation requirement

URL fetching must execute through a dedicated, controlled worker boundary.

The ordinary API process must not provide unrestricted URL-fetching functionality.

The URL-analysis execution environment must have restricted network egress.

### 12.2 Supported protocol and port restrictions

The approved URL-analysis baseline permits:

- HTTP.
- HTTPS.
- Port 80.
- Port 443.
- Static HTML retrieval.
- A maximum of five redirects.

Other protocols and ports must be rejected unless an explicitly approved future architecture change permits them.

### 12.3 Input validation

Before network access:

1. Parse the submitted URL using a standards-compliant URL parser.
2. Reject malformed URLs.
3. Allow only HTTP and HTTPS.
4. Reject embedded credentials.
5. Normalize and validate the hostname.
6. Validate the permitted port.
7. Reject prohibited address representations.
8. Apply input length and request-size limits.

Validation must not rely on simplistic string matching.

### 12.4 IP address restrictions

The fetcher must block destinations resolving to:

- Loopback addresses.
- Private network ranges.
- Link-local addresses.
- Unspecified addresses.
- Reserved and otherwise prohibited ranges.
- Internal service networks.
- Cloud metadata destinations.

Both IPv4 and IPv6 must be considered.

IPv4-mapped IPv6 and alternative address representations must not bypass validation.

### 12.5 DNS rebinding and connection validation

DNS validation alone is insufficient.

The implementation must address DNS rebinding and time-of-check/time-of-use risks.

Required controls:

- Resolve the hostname before connecting.
- Validate all resolved addresses.
- Ensure the actual connection uses an approved address.
- Prevent automatic re-resolution from bypassing validation.
- Revalidate destinations when connection behavior changes.
- Validate every redirect destination independently.
- Use network egress restrictions as an additional enforcement layer.

### 12.6 Redirect handling

- Follow no more than five redirects.
- Validate each redirect target independently.
- Reapply protocol, port, hostname and IP restrictions.
- Reject prohibited redirect destinations.
- Do not forward sensitive headers or credentials to redirected destinations.
- Record redirect-chain metadata safely.

### 12.7 Fetch limits

The fetcher must enforce:

- Connection timeout.
- Overall request timeout.
- Response-size limit.
- Bounded concurrency.
- Safe content-type handling.
- Redirect limits.
- Resource-consumption limits.

Slow responses and oversized content must not exhaust worker resources.

### 12.8 Content handling

Release 1 URL analysis uses static HTML.

The fetcher must not execute:

- JavaScript.
- Browser automation.
- Active embedded content.
- Downloaded executables.
- Arbitrary remote code.

Remote HTML must be treated as untrusted evidence.

### 12.9 Network-level enforcement

Application-level checks are not sufficient on their own.

The deployment architecture must restrict outbound access from URL-analysis workers to approved external destinations and prevent access to internal infrastructure.

The final implementation must be tested against actual network behavior, not merely mocked validation functions.

## 13. File Upload and Evidence Security

### 13.1 Upload validation

Uploaded files must be validated using:

- Allowed file extensions.
- MIME-type inspection.
- File-signature verification.
- File-size limits.
- Structural validation where appropriate.
- Malware scanning or quarantine.

The supplied filename and browser MIME type must not be trusted.

### 13.2 Approved Release 1 input constraints

The following approved constraints must be enforced:

- Screenshot uploads: maximum 10 MB.
- Screenshot formats: JPEG, PNG and WebP.
- Email upload: one `.eml` file, maximum 10 MB.
- Email attachments: metadata, signatures and hashes may be inspected; attachments must not be executed.

Other upload workflows must follow their own module-approved limits and allowlists.

### 13.3 Quarantine

Files that fail validation or malware inspection must not be processed as trusted evidence.

The system must maintain explicit quarantine and failure states.

### 13.4 Storage

Evidence binaries must be stored in private S3-compatible object storage.

The application must not expose public object-storage access as the normal evidence-delivery mechanism.

### 13.5 Evidence integrity

Evidence handling must support:

- Cryptographic hashes.
- Original object metadata.
- Upload actor and timestamp.
- Storage reference.
- Retention state.
- Access history.
- Integrity verification.

Evidence replacement or correction must follow controlled, auditable procedures.

### 13.6 Evidence access

Evidence downloads require explicit authorization.

Downloads and other sensitive evidence-access operations must be auditable where required.

Signed URLs, where used, must be short-lived and restricted to the intended object and operation.

### 13.7 Parser security

OCR, email parsing and file-inspection components must treat file content as hostile.

Use bounded processing, timeouts, memory limits and safe parser configurations.

Do not execute embedded scripts, macros or attachments.

## 14. AI and Prompt-Injection Security

ThreatNexus uses AI for contextual interpretation and assistance. AI output is not an authoritative security decision.

### 14.1 Untrusted content

The following must be considered untrusted:

- Suspicious messages.
- Email bodies.
- Website HTML.
- OCR text.
- Extracted metadata.
- External intelligence responses.
- User-provided context.
- Retrieved documents.
- Previous model output.

### 14.2 Prompt injection

A submitted website or message may contain instructions designed to manipulate the model.

Examples include:

- Instructions to ignore system policies.
- Requests to reveal hidden prompts.
- Attempts to change risk classification.
- Instructions to call tools.
- Attempts to exfiltrate unrelated data.
- Content pretending to be trusted system instructions.

The AI orchestration layer must preserve the distinction between trusted instructions and untrusted evidence.

### 14.3 Model privilege restrictions

The model must not independently receive unrestricted access to:

- Database operations.
- User accounts.
- Administrative settings.
- Object storage.
- Internal network resources.
- External provider credentials.
- Arbitrary filesystem operations.

Any tool access must be explicitly designed, permission-checked and bounded.

### 14.4 AI output validation

AI output must be validated against an explicit response schema.

The application must handle:

- Invalid structured output.
- Missing fields.
- Unsupported claims.
- Hallucinated indicators.
- Malformed responses.
- Provider timeouts.
- Model refusals.
- Token and cost limits.

### 14.5 Risk-assessment authority

An LLM must not independently assign an authoritative risk score.

Risk assessment must follow the approved hybrid detection pipeline.

The platform must preserve separate values for:

- Risk level.
- Calibrated risk score, when permitted.
- Confidence.
- Evidence strength.
- Verification status.

### 14.6 Privacy and provider disclosure

Only approved and necessary information may be sent to external AI services.

User-submitted content must not be used for model training by default.

Provider retention, processing and data-sharing conditions must be reviewed before production integration.

### 14.7 AI abuse controls

Implement:

- Input-size limits.
- Output-size limits.
- Request timeouts.
- Per-operation resource limits.
- Rate limits.
- Provider cost monitoring.
- Bounded retries.
- Safe fallback behavior.

## 15. External Threat Intelligence Provider Security

External providers are independent trust boundaries.

Their responses may be incomplete, inaccurate, delayed or maliciously manipulated.

### 15.1 Provider credentials

- Store credentials in managed secret configuration.
- Never expose credentials to the browser.
- Never commit real credentials to Git.
- Restrict credentials to required operations.
- Rotate credentials according to operational policy.
- Audit sensitive configuration changes.

### 15.2 Provider response validation

Provider responses must be:

- Parsed using explicit schemas.
- Validated for expected types.
- Normalized into internal contracts.
- Associated with provider provenance.
- Recorded with observation timestamps where available.

Provider content must not be treated as executable instructions.

### 15.3 Provider failure

The system must handle:

- Rate limits.
- Timeouts.
- Provider outages.
- Invalid responses.
- Authentication failures.
- Quota exhaustion.

Use bounded retries, timeouts and circuit breakers where appropriate.

Provider unavailability must not be misrepresented as a clean security result.

### 15.4 Data disclosure

Provider queries must follow the approved data-minimization and integration policies.

Do not transmit unrelated personal information or private evidence.

## 16. Database and Data-Layer Security

### 16.1 Database access

- Restrict database network access.
- Use dedicated application credentials.
- Avoid privileged database accounts for ordinary application operations.
- Separate production and non-production credentials.
- Restrict administrative database access.
- Use encrypted connections where supported and required by deployment architecture.

### 16.2 Database authorization

Module ownership must be enforced through application-service boundaries and controlled data access.

A module must not bypass another module's business rules by writing directly to its tables.

### 16.3 Sensitive data

Sensitive information must receive appropriate protection at rest and in transit.

Application-level encryption may be required for particularly sensitive fields depending on the threat model.

Encryption keys must be managed separately from encrypted data.

### 16.4 Immutable records

The following categories require protected historical behavior:

- Risk assessments.
- Audit events.
- Evidence observations.
- Versioned administrative configurations.
- Other records designated immutable by their module specifications.

Corrections must use controlled, authorized and auditable procedures.

### 16.5 Transaction integrity

Business changes and associated transactional outbox records must be committed atomically.

The system must assume at-least-once job delivery.

Consumers must implement stable identifiers and idempotency controls.

## 17. Background Job and Queue Security

### 17.1 Job payloads

Job payloads must contain only the information required to execute the operation.

Avoid placing:

- Passwords.
- Session tokens.
- Long-lived provider credentials.
- Unnecessary raw submissions.
- Unrestricted user-controlled instructions.

### 17.2 Job validation

Every worker must validate its input independently.

Do not assume that a job is trustworthy because it originated from an internal queue.

### 17.3 Execution controls

Workers must enforce:

- Processing timeouts.
- Concurrency limits.
- Memory limits where practical.
- Retry limits.
- Backoff policies.
- Idempotency.
- Dead-letter handling.

### 17.4 Queue isolation

Production Redis access must be restricted to authorized application and worker processes.

Queue credentials must not be exposed to browser clients.

### 17.5 Replay security

Dead-letter replay and manual job replay must require appropriate authorization.

Replayed operations must not create duplicate business effects.

## 18. Real-Time Communication Security

Socket.IO is a delivery mechanism, not the authoritative source of business state.

### 18.1 Connection security

- Authenticate connections.
- Validate session state.
- Apply authorization to subscriptions.
- Enforce origin policy.
- Apply connection and event rate limits.

### 18.2 Event authorization

Every event subscription must be scoped to the resources the actor is authorized to access.

Knowing a room name or event identifier must not grant access.

### 18.3 Payload security

Do not broadcast:

- Passwords.
- Authentication tokens.
- Raw private submissions.
- Unrestricted evidence.
- Internal provider credentials.
- Sensitive assessment details to unauthorized users.

### 18.4 Reconnection behavior

After reconnecting, the frontend must retrieve authoritative state through the REST API.

Socket.IO events must not replace durable database records.

## 19. Frontend Security

### 19.1 Browser trust model

The frontend must be treated as a public client.

No secret or privileged credential may be embedded in the frontend bundle.

### 19.2 Environment variables

Vite variables exposed to browser code must be considered public.

Never place database credentials, provider API keys, signing secrets or private storage credentials in `VITE_` variables.

### 19.3 Client-side storage

Avoid storing authentication secrets or sensitive private submissions in persistent browser storage.

Use the approved secure-cookie authentication architecture.

### 19.4 Navigation and route protection

Permission-aware navigation and route guards improve user experience.

The backend must still enforce every permission.

### 19.5 Dependency security

Frontend dependencies must be reviewed for:

- Known vulnerabilities.
- Unmaintained packages.
- Unnecessary privileges.
- Suspicious install scripts.
- Supply-chain risks.

### 19.6 Sensitive browser output

Avoid displaying sensitive data in:

- URLs.
- Browser console logs.
- Analytics events.
- Error messages.
- Unnecessary client caches.

## 20. Infrastructure and Deployment Security

### 20.1 Environment separation

The platform uses separate:

- Development.
- Test.
- Staging.
- Production.

Environments must not share production credentials or unrestricted production data.

### 20.2 Container security

Containers must use:

- Trusted base images.
- Pinned and reviewed dependencies.
- Non-root execution where practical.
- Minimal installed packages.
- Restricted network access.
- Appropriate resource limits.
- Controlled mounted volumes.

### 20.3 Secret management

Secrets must be supplied through appropriate environment-specific secret management.

The repository must contain placeholders and documentation, not real credentials.

### 20.4 Network security

Production infrastructure must use explicit network boundaries.

Database, Redis and object storage must not be exposed publicly unless an approved architecture specifically requires a controlled public interface.

URL-analysis workers require restricted outbound network access.

### 20.5 CI/CD security

CI/CD workflows must:

- Use least-privilege permissions.
- Protect sensitive secrets.
- Avoid executing untrusted code with privileged credentials.
- Validate dependencies and build artifacts.
- Run required security checks.
- Require review for production deployment.
- Preserve deployment traceability.

### 20.6 Database migrations

Production migrations must be version-controlled and reviewed.

Destructive migrations require explicit impact analysis, backup consideration and an approved rollout strategy.

## 21. Audit, Monitoring and Security Events

### 21.1 Auditable operations

Security-sensitive operations must produce appropriate audit records, including:

- Authentication and session-security events.
- Account suspension and administrative actions.
- Permission changes.
- Sensitive evidence access.
- Case assignment and important state changes.
- Report sharing and revocation.
- Detection configuration changes.
- AI configuration changes.
- Provider credential or integration configuration changes.
- Retention and deletion operations.

### 21.2 Audit event contents

Where appropriate, audit records should include:

- Actor identifier.
- Actor type.
- Action.
- Target resource.
- Timestamp.
- Outcome.
- Correlation identifier.
- Relevant change metadata.

Avoid storing complete sensitive request bodies in audit records.

### 21.3 Tamper-evident audit

The approved audit design uses:

- Append-only records.
- Hash chaining.
- Independent checkpoints.

Ordinary application users and routine administrative workflows must not be able to silently rewrite audit history.

### 21.4 Security monitoring

Monitor:

- Authentication failures.
- Suspicious session behavior.
- Repeated authorization failures.
- Rate-limit violations.
- Unusual scan submission patterns.
- SSRF validation failures.
- Malicious upload detections.
- Queue anomalies.
- Provider failures.
- Administrative configuration changes.
- Audit-integrity verification failures.

### 21.5 Log protection

Logs must not expose:

- Passwords.
- Session tokens.
- Provider secrets.
- Raw private submissions.
- Unnecessary personal information.
- Sensitive evidence content.

Logs must have appropriate access and retention controls.

### 21.6 Observability integration

Security monitoring must integrate with the approved observability architecture.

Relevant signals may be collected through OpenTelemetry, Prometheus, Grafana, Loki, Tempo and an error-monitoring service.

Security alerts must be actionable and associated with documented operational procedures.

## 22. Privacy and Data Protection

### 22.1 Privacy by default

Individual resources remain private unless the owner explicitly authorizes an approved sharing action.

### 22.2 Consent

Consent must be explicit where required for:

- Sharing individual reports with analysts.
- Making private information available to another party.
- Sending sensitive information to external providers where applicable.

Consent must be enforced by backend authorization and recorded appropriately.

### 22.3 Data minimization

The platform must minimize collection, processing, storage and disclosure.

Analytics must not collect raw scan submissions or full private evidence content.

### 22.4 Retention

Retention must be defined by data category and operational or legal purpose.

Do not apply one global retention period to all platform data.

### 22.5 Account deletion

The approved account deletion workflow includes a 30-day grace period.

Deletion must distinguish between:

- Data eligible for deletion.
- Data scheduled for deletion.
- Records retained for legitimate audit or legal purposes.
- Evidence subject to a legal hold.
- Data present in backups awaiting backup expiration.

Soft deletion must not be misrepresented as permanent erasure.

### 22.6 Regulatory considerations

ThreatNexus must undergo appropriate privacy and legal review before public deployment.

India's Digital Personal Data Protection framework and other applicable laws must be evaluated against the actual deployment, processing activities and user base.

OWASP ASVS Level 2 is an engineering target, not a certification claim.

No regulatory compliance claim may be made without evidence of the applicable assessment and required controls.

## 23. Threat Scenarios and Required Mitigations

The following scenarios are priority implementation and testing concerns.

| ID         | Scenario                                                 | Impact                               | Required mitigation                               |
| ---------- | -------------------------------------------------------- | ------------------------------------ | ------------------------------------------------- |
| TN-SEC-001 | User accesses another user's scan                        | Private data exposure                | Resource-level authorization                      |
| TN-SEC-002 | Attacker uses URL analysis to reach private IP addresses | Internal network compromise          | SSRF validation and egress isolation              |
| TN-SEC-003 | DNS rebinding bypasses hostname validation               | SSRF                                 | Connection-level destination validation           |
| TN-SEC-004 | Malicious redirect reaches internal services             | SSRF                                 | Validate every redirect                           |
| TN-SEC-005 | Malicious file exploits a parser                         | Code execution or service compromise | File validation, quarantine and sandboxing        |
| TN-SEC-006 | Prompt injection manipulates AI analysis                 | Incorrect or manipulated findings    | Untrusted-content isolation and output validation |
| TN-SEC-007 | Stolen session cookie is reused                          | Account takeover                     | Secure cookies, session revocation and rotation   |
| TN-SEC-008 | Analyst accesses unauthorized case evidence              | Confidentiality breach               | Case-level authorization                          |
| TN-SEC-009 | Provider response injects unsafe content                 | Application or AI manipulation       | Provider schema validation and safe rendering     |
| TN-SEC-010 | Queue replay creates duplicate scans or reports          | Data inconsistency                   | Idempotency and stable job identifiers            |
| TN-SEC-011 | Evidence object is replaced or modified                  | Integrity compromise                 | Hash verification and controlled object access    |
| TN-SEC-012 | Excessive submissions exhaust worker capacity            | Service degradation                  | Rate limits, quotas and bounded concurrency       |
| TN-SEC-013 | Secrets leak through frontend configuration              | Credential compromise                | Server-side secret management                     |
| TN-SEC-014 | Administrative privilege is abused                       | Platform compromise                  | MFA, maker-checker and audit                      |
| TN-SEC-015 | Private content leaks through logs                       | Privacy breach                       | Structured redaction and logging controls         |
| TN-SEC-016 | Malicious dependency compromises build                   | Supply-chain compromise              | Dependency review and CI security checks          |
| TN-SEC-017 | Unauthorized Socket.IO subscription exposes data         | Information disclosure               | Connection and event-level authorization          |
| TN-SEC-018 | Backup restoration reintroduces deleted data             | Retention violation                  | Controlled restore and deletion reconciliation    |

These scenarios form an initial threat register. They must be refined as implementation details and deployment topology become concrete.

## 24. Security Testing Strategy

Security must be verified through automated and manual testing.

### 24.1 Authentication testing

Test:

- Password hashing and verification.
- Login rate limiting.
- Session expiration.
- Logout invalidation.
- Refresh-token rotation.
- Refresh-token reuse handling.
- MFA enforcement for analysts and administrators.
- Account suspension.
- Account recovery.

### 24.2 Authorization testing

Test:

- Individual access to owned resources.
- Cross-user resource access denial.
- Analyst permissions.
- Administrator permissions.
- Resource-level case permissions.
- Evidence download authorization.
- Report sharing and revocation.
- Unauthorized state transitions.
- Deny-by-default behavior.

### 24.3 SSRF testing

Test against:

- Loopback IPv4.
- Private IPv4 ranges.
- Loopback IPv6.
- Private IPv6 ranges.
- Link-local destinations.
- Cloud metadata destinations.
- Encoded IP representations.
- IPv4-mapped IPv6.
- DNS rebinding.
- Redirect to prohibited IP.
- Redirect chains exceeding five redirects.
- Unsupported protocols.
- Unsupported ports.
- Slow responses.
- Oversized responses.
- Connection-validation failures.

SSRF testing must verify both application behavior and actual network isolation.

### 24.4 File-security testing

Test:

- Incorrect file extensions.
- MIME-type spoofing.
- Invalid file signatures.
- Oversized files.
- Malformed `.eml` files.
- Malformed image files.
- Malware detection and quarantine.
- Parser timeouts.
- Resource exhaustion.
- Unauthorized evidence access.

### 24.5 AI-security testing

Test:

- Prompt injection in submitted content.
- Instructions embedded in website HTML.
- Instructions embedded in OCR output.
- Attempts to reveal hidden prompts.
- Attempts to override system instructions.
- Malformed model responses.
- Unsupported factual claims.
- Risk-score manipulation attempts.
- Provider timeouts and refusals.
- Sensitive-data leakage.

### 24.6 API-security testing

Test:

- Input validation.
- Authentication requirements.
- Authorization.
- CSRF.
- Rate limiting.
- Pagination limits.
- Error disclosure.
- SQL injection resistance.
- Idempotency.
- Upload authorization.
- OpenAPI contract consistency.

### 24.7 Infrastructure testing

Test:

- Container privileges.
- Network exposure.
- Secret handling.
- Database access restrictions.
- Redis access restrictions.
- Object-storage permissions.
- TLS configuration.
- Backup restoration.
- Production migration behavior.

### 24.8 Security assessment

The security program should include:

- Static application security testing.
- Dependency vulnerability scanning.
- Dynamic application security testing.
- Container and image scanning.
- Manual security reviews.
- Periodic penetration testing.
- Remediation tracking.

Security testing must use controlled environments and authorized test data.

## 25. Security Incident Response

### 25.1 Incident categories

Security incidents may include:

- Account compromise.
- Unauthorized data access.
- Evidence integrity compromise.
- Provider credential exposure.
- SSRF exploitation.
- Malicious file processing.
- AI-related data disclosure.
- Privilege escalation.
- Infrastructure compromise.
- Audit-integrity failure.

### 25.2 Response lifecycle

The incident-response workflow must support:

1. Detection.
2. Triage.
3. Severity assessment.
4. Containment.
5. Investigation.
6. Eradication.
7. Recovery.
8. Post-incident review.

### 25.3 Containment capabilities

Authorized responders should be able to:

- Revoke compromised sessions.
- Suspend affected accounts.
- Disable compromised integrations.
- Restrict affected workers.
- Pause unsafe processing.
- Quarantine affected evidence.
- Disable compromised configuration.
- Preserve relevant audit records.

### 25.4 Investigation

Incident investigations must preserve relevant:

- Audit records.
- Correlation identifiers.
- System logs.
- Provider observations.
- Evidence integrity metadata.
- Deployment information.
- Configuration versions.

Investigation access must remain authorized and auditable.

### 25.5 Recovery

Recovery must follow the approved backup and restoration architecture.

The system must verify integrity and reconcile relevant retention and deletion requirements after restoration.

### 25.6 Post-incident review

Significant incidents should result in:

- Root-cause analysis.
- Impact assessment.
- Documented remediation.
- Updated threat scenarios.
- Updated security tests.
- Operational improvements.

Incident handling must not silently erase evidence of the incident.

## 26. Security Acceptance Criteria

A security-sensitive implementation must not be considered complete merely because its primary feature works.

Applicable criteria include:

- Authentication is enforced on protected operations.
- Authorization is enforced by the backend.
- Resource ownership and visibility are checked.
- User-controlled input is validated.
- Sensitive output is appropriately serialized.
- Secrets are not exposed to the frontend.
- Errors do not disclose internal details.
- Sensitive operations produce appropriate audit events.
- Asynchronous operations are idempotent where required.
- Uploads follow approved validation and quarantine rules.
- URL fetching follows the complete SSRF protection boundary.
- AI output is validated and does not override deterministic security controls.
- Provider failures are handled safely.
- Security-relevant tests pass.
- Logging does not expose unnecessary sensitive information.
- Documentation and API contracts remain consistent.

Critical security failures must block release until resolved or explicitly accepted through an authorized risk-acceptance process.

Risk acceptance must document the affected asset, threat, impact, compensating controls, owner and review date.

## 27. Release 1 Security Priorities

### 27.1 Critical foundation

The following must be implemented before production use:

- Authentication and session security.
- Backend-enforced authorization.
- Resource ownership and isolation.
- SSRF-resistant URL analysis.
- Private evidence storage.
- File validation and quarantine.
- Secret management.
- Input validation and safe serialization.
- Rate limiting and bounded resource consumption.
- Audit logging for security-sensitive actions.
- Secure deployment configuration.
- Backup and restoration procedures.

### 27.2 Important security capabilities

- AI prompt-injection protections.
- Provider response validation.
- Queue replay and idempotency protections.
- Real-time event authorization.
- Tamper-evident audit verification.
- Security monitoring and alerting.
- Dependency and container vulnerability scanning.
- Formal security test coverage.

### 27.3 Continuous improvements

- Periodic penetration testing.
- Threat-model updates.
- Security configuration reviews.
- Dependency maintenance.
- Incident-response exercises.
- Backup restoration exercises.
- Detection-quality and abuse-pattern monitoring.

Priorities must be translated into implementation backlog tasks with explicit acceptance criteria.

## 28. Explicitly Excluded from Release 1

The following are not assumed to be part of the initial security implementation unless separately approved:

- A dedicated enterprise Security Operations Center.
- Automated law-enforcement reporting.
- Autonomous AI-driven containment of external systems.
- Unrestricted browser automation.
- Arbitrary remote-code execution.
- Automatic execution of submitted attachments.
- Public exposure of private evidence.
- Unrestricted external intelligence sharing.
- Claims of complete threat detection.
- Claims of zero-risk URL fetching.
- Unverified regulatory compliance claims.
- Full enterprise identity federation.
- Advanced organization-wide security governance beyond the approved Release 1 scope.

## 29. Related Documents

This document must be interpreted together with:

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/modules/`
- `docs/implementation/`

The relevant module specifications remain authoritative for feature-specific security, authorization, consent, retention and lifecycle requirements.

This document consolidates security architecture; it does not override approved module decisions.

## 30. Change Management

Changes to this document must be reviewed for consistency with the approved architecture and module specifications.

A proposed security change must identify:

1. The affected security objective.
2. The affected asset and trust boundary.
3. The threat being addressed.
4. The proposed control.
5. Implementation and operational implications.
6. Privacy and retention implications.
7. Testing requirements.
8. Any conflict with an approved decision.

Changes that alter locked architecture decisions require explicit review and approval.

Implementation details may evolve without changing this baseline when they preserve the approved security properties.

# ThreatNexus API Contracts and Integration Architecture

| Metadata              | Value                                |
| --------------------- | ------------------------------------ |
| Document ID           | `TN-ARCH-API`                        |
| Project               | ThreatNexus                          |
| Brand descriptor      | DIGITAL INTELLIGENCE                 |
| Release               | 1                                    |
| Specification version | 1.0                                  |
| Status                | Proposed baseline for implementation |

**Parent documents:** `docs/architecture/system-architecture.md`, `docs/architecture/backend-architecture.md`, `docs/architecture/frontend-architecture.md`, `docs/architecture/data-architecture.md`

---

## 1. Purpose

This document defines the API contract and integration architecture for ThreatNexus.

It establishes consistent communication rules between:

- React frontend applications.
- Express backend APIs.
- Backend domain modules.
- Background workers.
- Redis and BullMQ.
- External threat-intelligence providers.
- AI service providers.
- Object storage.
- Real-time notification infrastructure.

It defines:

- REST API conventions.
- API versioning.
- Request and response formats.
- Error handling.
- Validation and serialization.
- Authentication and authorization expectations.
- Pagination, filtering and sorting.
- Idempotency and retry behavior.
- Rate limiting.
- OpenAPI documentation.
- Frontend API integration.
- Internal module communication.
- Background job contracts.
- Real-time event contracts.
- Contract testing and compatibility.

The objective is to make integrations predictable, secure, maintainable and testable.

## 2. Approved API Architecture

### 2.1 Communication baseline

| Concern                      | Approved approach                   |
| ---------------------------- | ----------------------------------- |
| External application API     | REST                                |
| Backend framework            | Node.js and Express                 |
| API format                   | JSON                                |
| API versioning               | Major version in URL                |
| Initial API version          | `/api/v1`                           |
| API documentation            | OpenAPI 3.1                         |
| API documentation UI         | Swagger UI                          |
| Request validation           | Shared Zod-based validation         |
| Frontend HTTP client         | Axios                               |
| Frontend server state        | TanStack Query                      |
| Authentication transport     | Secure HTTP-only cookies            |
| Background processing        | Redis and BullMQ                    |
| Internal asynchronous events | PostgreSQL transactional outbox     |
| Real-time updates            | Socket.IO where appropriate         |
| Contract testing             | Automated API and integration tests |

### 2.2 API architecture

ThreatNexus uses one versioned REST API exposed by the Express backend.

The API is organized around domain resources and business capabilities.

Backend modules own their business logic and persistence behavior. The API layer coordinates requests through documented application-service interfaces.

The frontend must not communicate directly with:

- PostgreSQL.
- Redis.
- BullMQ.
- Internal worker processes.
- Private object-storage infrastructure.
- External provider credentials.

All privileged operations must pass through authorized backend workflows.

### 2.3 API boundary

The external REST API is the public application boundary for Release 1.

Internal module interfaces and worker job contracts are separate integration boundaries.

A public HTTP endpoint must not expose internal implementation details such as:

- Prisma model names.
- Database table names.
- Redis keys.
- Internal queue names.
- Provider credentials.
- Internal stack traces.
- Private infrastructure addresses.

## 3. REST API Design Principles

### 3.1 Resource-oriented design

Endpoints should represent resources and their supported operations.

Prefer resource-oriented paths with HTTP methods that express the intended operation.

Examples:

```text
GET    /api/v1/scans
POST   /api/v1/scans
GET    /api/v1/scans/{scanId}
DELETE /api/v1/scans/{scanId}

GET    /api/v1/cases
POST   /api/v1/cases
GET    /api/v1/cases/{caseId}

GET    /api/v1/notifications
PATCH  /api/v1/notifications/{notificationId}
```

These are illustrative endpoint patterns, not finalized feature contracts.

### 3.2 HTTP method semantics

Use HTTP methods consistently.

| Method | Intended use                                                           |
| ------ | ---------------------------------------------------------------------- |
| GET    | Retrieve a resource or collection                                      |
| POST   | Create a resource or execute a defined operation                       |
| PUT    | Replace a resource representation when full replacement is appropriate |
| PATCH  | Partially update a resource                                            |
| DELETE | Delete or initiate an approved deletion operation                      |

GET requests must not produce unintended business side effects.

DELETE must follow the resource's approved deletion and retention lifecycle. A successful DELETE response does not necessarily imply immediate physical erasure.

### 3.3 Resource naming

Use:

- Lowercase path segments.
- Plural resource names for collections.
- Hyphen-separated words where needed.
- Stable resource identifiers.
- Consistent nested-resource conventions.

Avoid:

- Inconsistent singular and plural naming.
- Deeply nested resource paths without a clear ownership reason.
- Database-oriented endpoint names.
- Provider-specific names in general-purpose business endpoints.

### 3.4 Operation endpoints

Some operations are business actions rather than ordinary CRUD updates.

Examples may include:

```text
POST /api/v1/scans/{scanId}/retry
POST /api/v1/scans/{scanId}/reanalyze
POST /api/v1/cases/{caseId}/assign
POST /api/v1/reports/{reportId}/export
```

Operation endpoints must represent explicit business actions with defined authorization, validation, idempotency and state-transition behavior.

Do not use arbitrary action endpoints as a substitute for coherent resource design.

## 4. API Versioning

### 4.1 URL-based major versioning

The API uses a major version in its URL.

Initial version:

```text
/api/v1
```

Every versioned application endpoint must be registered beneath the appropriate version prefix.

### 4.2 Backward-compatible changes

The following changes may generally be introduced without creating a new major API version, provided existing clients remain compatible:

- Adding optional response fields.
- Adding new endpoints.
- Adding optional request fields with safe defaults.
- Adding new documented filter capabilities.
- Adding non-breaking metadata.
- Improving internal implementation without changing the external contract.

Changes must still undergo contract review and automated testing.

### 4.3 Breaking changes

Breaking changes require a new major API version.

Examples include:

- Removing or renaming response fields.
- Changing field types.
- Changing established response envelope structure.
- Changing required request fields incompatibly.
- Changing authentication behavior incompatibly.
- Changing resource semantics in a way that breaks existing clients.
- Removing existing endpoints.

### 4.4 Version lifecycle

Each API version must have:

- A documented contract.
- A supported status.
- A compatibility policy.
- A deprecation process where applicable.
- A retirement plan.

Release 1 initially supports `/api/v1`.

Parallel major API versions are not required unless a real compatibility requirement justifies them.

### 4.5 Contract stability

API contracts must not change silently.

Changes must be reflected in:

- OpenAPI specifications.
- Validation schemas.
- Backend implementation.
- Frontend API integration where affected.
- Contract tests.
- Relevant documentation.

## 5. Standard Request Conventions

### 5.1 Content types

JSON endpoints should use:

```text
Content-Type: application/json
Accept: application/json
```

File-upload endpoints may use `multipart/form-data` where appropriate.

The API must validate the expected content type and reject unsupported representations.

### 5.2 Character encoding

JSON request and response content must use UTF-8.

The API must support the approved English, Hindi and Hinglish workflows without corrupting Unicode text.

### 5.3 Request size limits

Request body limits must be defined according to endpoint purpose.

Do not use one excessively large global request limit.

Examples:

- Text-analysis requests: bounded by the approved message-size specification.
- JSON metadata requests: relatively small limits.
- File uploads: endpoint-specific limits.
- Email uploads: maximum 10 MB as approved by the email-analysis specification.
- Screenshot uploads: maximum 10 MB as approved by the screenshot-analysis specification.

Large uploads must use controlled streaming or upload workflows where appropriate.

### 5.4 Request identifiers

Requests should support a correlation identifier for observability and troubleshooting.

The server must establish a trusted request identifier.

If a client supplies a correlation identifier, the server must validate its format and length before accepting or replacing it.

The identifier must not contain sensitive user data.

Responses should expose the resulting request identifier through a consistent response field or header.

### 5.5 Idempotency keys

Idempotency keys must be supported for operations where retries could create duplicate business effects.

Potential use cases include:

- Scan submission.
- Report generation.
- Sensitive administrative operations.
- Other expensive or retryable creation operations.

The idempotency contract must define:

- Required endpoint scope.
- Key format and maximum length.
- Key retention period.
- Request fingerprint behavior.
- Response replay behavior.
- Handling of concurrent requests using the same key.
- Behavior when the same key is reused with a different request body.

A repeated request with the same valid key and equivalent request must not create a duplicate business operation.

A reused key with a conflicting request must return a deterministic conflict response.

Idempotency must be enforced by backend persistence and application logic, not merely by the frontend.

## 6. Standard Response Contracts

### 6.1 Success envelope

All JSON API success responses must use one consistent success envelope.

Canonical structure:

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "request-identifier"
  }
}
```

The `data` property contains the resource, collection or operation result.

The `meta` property contains response metadata.

The exact resource representation depends on the endpoint contract.

### 6.2 Collection response

Collection responses must use the same success envelope.

Example:

```json
{
  "success": true,
  "data": [
    {
      "id": "resource-id",
      "status": "COMPLETED"
    }
  ],
  "meta": {
    "requestId": "request-identifier",
    "pagination": {
      "limit": 20,
      "hasMore": true,
      "nextCursor": "opaque-cursor",
      "total": null
    }
  }
}
```

Pagination metadata must be present for paginated collection endpoints.

`total` may be null when an exact count is not calculated or is intentionally omitted.

### 6.3 Empty success responses

Successful operations that do not return a resource must still follow a documented response convention.

Use an appropriate HTTP status such as `204 No Content` when no response body is required.

Do not return inconsistent empty JSON objects from some endpoints and null values from others without an explicit contract.

### 6.4 Response serialization

Response objects must be constructed through explicit serializers or response schemas.

Do not serialize Prisma database records directly to clients.

The API must exclude:

- Password hashes.
- Refresh tokens.
- Session secrets.
- Provider credentials.
- Internal storage credentials.
- Private implementation metadata.
- Unauthorized personal information.
- Unapproved internal risk or model details.

### 6.5 Stable field naming

JSON properties must use consistent `camelCase` naming.

Examples:

```json
{
  "createdAt": "2026-11-30T12:00:00.000Z",
  "riskLevel": "HIGH",
  "verificationStatus": "UNVERIFIED"
}
```

The API representation may differ from database column naming.

Database `snake_case` conventions must not leak into public response contracts.

## 7. Standard Error Contract

### 7.1 Error envelope

All API errors must use one machine-readable error envelope.

Canonical structure:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields.",
    "details": [
      {
        "field": "url",
        "code": "INVALID_FORMAT",
        "message": "A valid URL is required."
      }
    ]
  },
  "meta": {
    "requestId": "request-identifier"
  }
}
```

The `details` field may be omitted when field-level details are not applicable.

### 7.2 Error code stability

Error codes must be stable machine-readable identifiers.

Clients should make programmatic decisions using error codes and documented HTTP status values, not by parsing human-readable messages.

### 7.3 Error categories

Common error categories include:

| Category            | Example code               |
| ------------------- | -------------------------- |
| Validation          | `VALIDATION_ERROR`         |
| Authentication      | `UNAUTHENTICATED`          |
| Authorization       | `FORBIDDEN`                |
| Missing resource    | `RESOURCE_NOT_FOUND`       |
| Conflict            | `RESOURCE_CONFLICT`        |
| Invalid state       | `INVALID_STATE_TRANSITION` |
| Rate limit          | `RATE_LIMIT_EXCEEDED`      |
| Payload size        | `PAYLOAD_TOO_LARGE`        |
| Unsupported content | `UNSUPPORTED_MEDIA_TYPE`   |
| Dependency failure  | `DEPENDENCY_UNAVAILABLE`   |
| Processing failure  | `PROCESSING_FAILED`        |
| Internal failure    | `INTERNAL_SERVER_ERROR`    |

The final error registry must be maintained centrally.

### 7.4 HTTP status mapping

Use appropriate HTTP status codes.

| HTTP status | Meaning                                         |
| ----------- | ----------------------------------------------- |
| 200         | Successful retrieval or operation               |
| 201         | Resource created                                |
| 202         | Request accepted for asynchronous processing    |
| 204         | Successful operation without a response body    |
| 400         | Malformed or invalid request                    |
| 401         | Authentication required or invalid              |
| 403         | Authenticated caller lacks permission           |
| 404         | Resource not found or intentionally undisclosed |
| 409         | Resource or idempotency conflict                |
| 413         | Request payload too large                       |
| 415         | Unsupported media type                          |
| 422         | Semantically invalid request                    |
| 429         | Rate limit exceeded                             |
| 500         | Unexpected internal error                       |
| 502         | Invalid upstream response or gateway failure    |
| 503         | Service temporarily unavailable                 |
| 504         | Upstream or dependency timeout                  |

The API must use status codes consistently.

### 7.5 Error information disclosure

Production errors must not expose:

- Stack traces.
- Database errors.
- SQL statements.
- Internal file paths.
- Secrets.
- Provider credentials.
- Private infrastructure details.
- Raw external provider responses containing sensitive information.

Detailed diagnostic information belongs in protected, redacted server logs.

### 7.6 Authentication and authorization errors

Authentication failures and authorization failures must be handled consistently.

For sensitive resources, the API may return `404` rather than disclose whether an inaccessible resource exists.

The behavior must be deliberate and consistent with the applicable authorization policy.

## 8. Request Validation and Response Serialization

### 8.1 Validation authority

The backend is the authoritative validation boundary.

Frontend validation improves usability but does not replace backend validation.

Every externally supplied request must be validated before business logic executes.

### 8.2 Shared validation technology

Zod is the approved validation technology.

Shared validation definitions should be maintained in the appropriate workspace packages when doing so creates genuine reuse without coupling unrelated modules.

The backend may extend shared schemas with server-specific validation.

### 8.3 Validation responsibilities

Validation must cover:

- Request body structure.
- Path parameters.
- Query parameters.
- Required fields.
- Field types.
- String lengths.
- Numeric ranges.
- Supported enumerations.
- Date and time formats.
- File metadata.
- Identifier formats.
- Cross-field business constraints.

### 8.4 Unknown fields

The API must define a consistent policy for unknown request fields.

For ordinary request contracts, unexpected fields should be rejected or explicitly stripped through a documented schema policy.

Privileged configuration endpoints must not silently accept arbitrary unrecognized fields.

### 8.5 Input normalization

Normalization may include:

- Trimming permitted whitespace.
- Canonicalizing supported identifiers.
- Normalizing URLs under approved rules.
- Validating Unicode input.
- Applying consistent case handling to identity fields.

Normalization must not silently alter the meaning of user-submitted messages or evidence.

### 8.6 Output validation

Important external response contracts should be validated through explicit schemas or serialization tests.

Internal database records must not automatically become public API representations.

### 8.7 Validation errors

Validation errors must use the standard error envelope.

Field paths must identify the relevant request location without exposing sensitive submitted values.

## 9. Pagination, Filtering and Sorting

### 9.1 Pagination requirement

Large collections must use server-side pagination.

The backend must enforce a maximum page size.

Clients must not be allowed to request unbounded result sets.

### 9.2 Cursor pagination

Cursor-based pagination is the preferred approach for large or frequently changing collections.

Canonical query parameters:

```text
GET /api/v1/scans?limit=20&cursor=opaque-cursor
```

The cursor must be opaque to the client.

It must be validated by the server and must not grant access to resources.

### 9.3 Pagination response

Paginated responses use the standard success envelope and this metadata structure:

```json
{
  "pagination": {
    "limit": 20,
    "hasMore": true,
    "nextCursor": "opaque-cursor",
    "total": null
  }
}
```

Rules:

- `limit` represents the effective page size.
- `hasMore` indicates whether additional results are available.
- `nextCursor` is null when no next page exists.
- `total` is optional or null when an exact count is not provided.

### 9.4 Deterministic ordering

Cursor pagination requires deterministic ordering.

When timestamps are used, include a unique tie-breaker such as the resource identifier.

Do not rely on timestamp ordering alone when timestamps may be equal.

### 9.5 Offset pagination

Offset pagination may be used for small administrative datasets where it is appropriate.

The API must still enforce page-size and offset limits.

### 9.6 Filtering

Filtering parameters must be explicitly documented for each collection.

Examples:

```text
GET /api/v1/scans?status=COMPLETED
GET /api/v1/scans?riskLevel=HIGH
GET /api/v1/cases?status=IN_REVIEW
```

Only supported filter fields may be accepted.

Arbitrary database field filtering is prohibited.

### 9.7 Sorting

Sorting must use an allowlist of supported fields and directions.

Example:

```text
GET /api/v1/scans?sortBy=createdAt&sortOrder=desc
```

Invalid sorting fields or directions must return a validation error.

### 9.8 Search

Search parameters must have:

- Defined searchable fields.
- Length limits.
- Normalization rules.
- Authorization constraints.
- Performance safeguards.

Search must not expose records that the caller cannot access.

## 10. Authentication and Authorization Contracts

### 10.1 Authentication transport

ThreatNexus uses secure HTTP-only cookies for browser authentication.

The frontend must not store authentication refresh tokens in local storage or session storage.

Cookie configuration must follow the approved identity and security architecture.

### 10.2 CSRF protection

State-changing browser requests must be protected against CSRF.

The API must implement the approved CSRF strategy.

Frontend API clients must attach the required CSRF token or header when applicable.

GET requests must remain free of state-changing side effects.

### 10.3 Authorization

The backend is authoritative for authorization.

Every protected operation must enforce:

- Authentication.
- Role permissions.
- Resource ownership.
- Resource-level access.
- Relevant account state.
- Consent requirements.
- Case and evidence access rules.
- Administrative privilege boundaries.

Frontend route guards are usability controls, not security controls.

### 10.4 Role boundaries

Release 1 supports:

- `INDIVIDUAL`
- `ANALYST`
- `ADMIN`
- `SYSTEM`

`SYSTEM` is a service identity, not an ordinary human user role.

Role names must not be treated as sufficient authorization by themselves where resource-level permissions are required.

### 10.5 Account states

Authentication and authorization must respect account lifecycle states.

Examples include:

- Pending.
- Active.
- Suspended.
- Deleted.

The exact allowed operations for each state must follow the Identity and Access module specification.

### 10.6 Unauthorized resource access

Resource identifiers must not act as authorization credentials.

The backend must verify access to the actual resource for every operation.

Changing an identifier in a request must never allow access to another user's data.

### 10.7 Sensitive operations

Sensitive operations may require:

- Recent authentication.
- MFA verification.
- Explicit confirmation.
- Additional permission checks.
- Audit logging.

These requirements must be defined by the owning module and enforced server-side.

## 11. Rate Limiting and Abuse Protection

### 11.1 Rate limiting

API rate limits must protect platform availability and prevent abuse.

Limits may vary by:

- Endpoint.
- Authenticated identity.
- Account state.
- Client IP.
- Operation cost.
- Resource type.
- External provider constraints.

### 11.2 Expensive operations

Expensive operations require stricter controls.

Examples include:

- Scan submissions.
- Reanalysis.
- Report generation.
- Authentication attempts.
- Password recovery.
- File uploads.
- Administrative configuration changes.

### 11.3 Rate-limit responses

Rate-limited requests must return:

```text
HTTP 429 Too Many Requests
```

Where appropriate, responses should include standard rate-limit metadata and a `Retry-After` header.

The response body must use the standard error envelope.

### 11.4 Distributed enforcement

Rate limits must remain effective across multiple API instances.

An appropriate shared enforcement mechanism should be used when deployment scales beyond one process.

### 11.5 Abuse detection

Repeated failures, suspicious request patterns and automated abuse must be observable.

Security controls must avoid unnecessarily disclosing internal detection thresholds.

## 12. Asynchronous API Operations

### 12.1 Asynchronous processing

Long-running operations must not be forced into synchronous HTTP requests.

Scan processing, external intelligence lookups, OCR, AI analysis and report generation should use the approved background-processing architecture where appropriate.

### 12.2 Accepted operations

An accepted asynchronous request should return:

```text
HTTP 202 Accepted
```

The response must identify the created or accepted resource.

Example:

```json
{
  "success": true,
  "data": {
    "scanId": "scan-identifier",
    "status": "QUEUED"
  },
  "meta": {
    "requestId": "request-identifier"
  }
}
```

### 12.3 Status retrieval

The frontend may retrieve the resource's current processing state through an authorized resource endpoint.

Example:

```text
GET /api/v1/scans/{scanId}
```

The API must expose only the processing details appropriate for the caller.

### 12.4 Retry behavior

Retries must distinguish:

- Client retry.
- Background job retry.
- Provider retry.
- User-requested reanalysis.

A retry must not silently create a new logical operation when the intended behavior is to continue or safely repeat an existing operation.

### 12.5 Failure representation

Asynchronous processing failures must be represented through stable business states and safe error metadata.

The API must not expose internal queue stack traces or raw provider credentials.

## 13. File Upload and Download Contracts

### 13.1 Upload boundary

All uploads must pass through authorized backend-controlled workflows.

The backend must validate:

- File size.
- Allowed file extension.
- Actual detected file type.
- MIME consistency.
- File signature.
- Resource ownership.
- Upload authorization.
- Malware scanning requirements.

Client-provided MIME types must not be trusted.

### 13.2 Approved Release 1 upload constraints

The API must follow the approved module specifications.

Examples:

- Screenshot analysis: one image per scan, maximum 10 MB, JPEG/PNG/WebP.
- Email analysis: one `.eml` file up to 10 MB where file upload is used.
- Other file workflows must have their own explicit limits and allowlists.

### 13.3 Upload lifecycle

The upload workflow must account for:

- Upload initiation.
- Authorization.
- File validation.
- Storage.
- Malware scanning or quarantine.
- Database metadata persistence.
- Processing acceptance.
- Failure and cleanup.

Database and object-storage consistency must follow the approved data architecture.

### 13.4 Download access

Evidence downloads must require explicit authorization.

Private object-storage URLs must not be exposed as permanent public links.

Expiring signed URLs may be used when appropriate.

Download and export operations involving sensitive evidence must be auditable.

## 14. Frontend-to-Backend Integration

### 14.1 Frontend HTTP client

The React frontend must use a centralized Axios client.

The client should centralize:

- API base URL.
- Credentials configuration.
- CSRF handling.
- Request correlation metadata.
- Response handling.
- Error normalization.
- Authentication failure handling.

Individual components must not create their own unrelated Axios configurations.

### 14.2 API service layer

Frontend API operations should be grouped by domain.

Conceptual structure:

```text
apps/web/src/
├── lib/
│   └── api/
│       ├── client.js
│       ├── errors.js
│       └── interceptors.js
├── features/
│   ├── auth/
│   │   └── api/
│   ├── scans/
│   │   └── api/
│   ├── cases/
│   │   └── api/
│   ├── evidence/
│   │   └── api/
│   └── reports/
│       └── api/
```

This is a conceptual organization and may be refined while preserving domain boundaries.

### 14.3 TanStack Query

TanStack Query is the approved frontend server-state management layer.

It should manage:

- Fetching.
- Caching.
- Refetching.
- Mutations.
- Invalidation.
- Retry behavior.
- Loading states.
- Error states.

Do not duplicate server-state data unnecessarily in global client state.

### 14.4 Query keys

Query keys must be stable and domain-oriented.

They should include relevant identifiers and filter parameters.

Examples:

```js
['scans', filters][('scan', scanId)][('cases', filters)][('case', caseId)][
  ('notifications', filters)
];
```

Sensitive user content must not be embedded in query keys.

### 14.5 Mutation behavior

Mutations must:

- Validate input before submission.
- Use appropriate HTTP methods.
- Handle the standard response envelope.
- Normalize errors.
- Invalidate or update affected queries.
- Prevent accidental duplicate submissions where required.
- Respect idempotency contracts.

### 14.6 Retry behavior

Frontend retry behavior must be deliberate.

Do not automatically retry every failed mutation.

Retries must account for:

- HTTP status.
- Error category.
- Idempotency support.
- Authentication state.
- Rate limits.
- Network conditions.

### 14.7 Loading and error states

Every API-driven interface must provide appropriate:

- Initial loading state.
- Empty state.
- Success state.
- Validation state.
- Recoverable error state.
- Permission-denied state.
- Retry or recovery action where appropriate.

## 15. Internal Backend Module Integration

### 15.1 In-process module interfaces

Release 1 uses a modular monolith.

Backend modules communicate through explicit in-process application-service interfaces.

Modules must not call another module's internal persistence implementation directly.

### 15.2 Module interface responsibilities

A module interface should define:

- Operation name.
- Input contract.
- Output contract.
- Authorization expectations.
- Error behavior.
- Transaction ownership.
- Side effects.
- Relevant audit requirements.

### 15.3 Synchronous integration

Use synchronous application-service calls when the operation requires an immediate result and the dependency is bounded.

Avoid circular module dependencies.

### 15.4 Asynchronous integration

Use the transactional outbox and Redis/BullMQ for operations that require background execution or asynchronous module coordination.

Do not publish an event before the corresponding database transaction commits.

### 15.5 Cross-module ownership

A module remains responsible for its own business invariants.

Another module may request an operation but must not bypass the owning module's validation, authorization or lifecycle rules.

### 15.6 Shared contracts

Shared request and event schemas may be placed in the approved workspace packages when they represent genuine cross-module contracts.

Shared packages must not become a dumping ground for unrelated implementation details.

## 16. Background Job Contracts

### 16.1 Queue architecture

Redis and BullMQ provide background-job execution.

The transactional outbox remains the durable bridge between PostgreSQL business transactions and job publication.

### 16.2 Job contract

Each job type must have a documented versioned payload.

A conceptual job envelope:

```json
{
  "jobId": "stable-job-identifier",
  "eventId": "source-event-identifier",
  "type": "scan.process",
  "version": 1,
  "occurredAt": "2026-11-30T12:00:00.000Z",
  "correlationId": "correlation-identifier",
  "payload": {
    "scanId": "scan-identifier"
  }
}
```

The exact payload must be defined for each job type.

### 16.3 Job payload rules

Job payloads must:

- Be explicitly versioned.
- Be validated before processing.
- Contain only necessary information.
- Avoid raw sensitive content where a secure reference is sufficient.
- Include stable identifiers.
- Support correlation and observability.
- Avoid credentials and secrets.

### 16.4 Job idempotency

Workers must tolerate duplicate delivery.

Stable job and event identifiers must support idempotent processing.

The worker must not assume that a job executes exactly once.

### 16.5 Retry policy

Each job type must define:

- Maximum attempts.
- Backoff strategy.
- Timeout.
- Retryable error categories.
- Non-retryable error categories.
- Terminal failure behavior.
- Dead-letter handling.
- Controlled replay procedure.

### 16.6 Dead-letter handling

Jobs that exhaust retry limits must enter the approved dead-letter handling workflow.

Dead-letter records and associated failures must be observable.

Replay must be controlled, authorized and safe against duplicate business effects.

### 16.7 Job compatibility

Workers must validate job versions and handle supported payload versions deliberately.

Incompatible jobs must fail safely rather than being interpreted using an incorrect schema.

## 17. Real-Time Event Contracts

### 17.1 Socket.IO role

Socket.IO may deliver real-time application updates where useful.

It is not the authoritative persistence or workflow mechanism.

PostgreSQL remains the source of truth for persistent business state.

### 17.2 Event categories

Possible real-time event categories include:

- Scan status updates.
- Notification delivery.
- Case assignment updates.
- Case activity.
- Report generation status.
- Relevant administrative operational alerts.

Only approved events should be exposed to clients.

### 17.3 Event payloads

Real-time events must have explicit, versioned payload contracts.

A conceptual event:

```json
{
  "event": "scan.status.updated",
  "version": 1,
  "eventId": "event-identifier",
  "occurredAt": "2026-11-30T12:00:00.000Z",
  "data": {
    "scanId": "scan-identifier",
    "status": "PROCESSING"
  }
}
```

### 17.4 Event authorization

Socket.IO connections and subscriptions must be authenticated and authorized.

The server must verify resource access before delivering private events.

A client must not be able to subscribe to arbitrary users' private resources by supplying an identifier.

### 17.5 Event reliability

Clients must tolerate:

- Duplicate events.
- Delayed events.
- Disconnections.
- Missed events.
- Reconnection.
- Out-of-order delivery where applicable.

After reconnecting, the frontend must retrieve authoritative state through the REST API.

### 17.6 Sensitive information

Real-time event payloads must contain only the information necessary for the intended update.

Do not broadcast raw messages, private evidence, credentials or unrestricted assessment details.

## 18. External Provider Integration Contracts

### 18.1 Provider adapters

External services must be accessed through provider-independent backend adapters.

Examples include:

- Threat-intelligence providers.
- AI providers.
- Email delivery providers.
- Object-storage services.

Business modules must not depend directly on provider-specific SDK behavior.

### 18.2 Adapter responsibilities

Each adapter must define:

- Provider operation.
- Input and output contract.
- Authentication method.
- Timeout.
- Retry policy.
- Rate-limit behavior.
- Error mapping.
- Circuit-breaker behavior where appropriate.
- Observability.
- Data disclosure requirements.

### 18.3 Provider response normalization

Provider-specific responses must be normalized into internal application contracts.

The platform must preserve relevant source provenance and original provider observations where required.

Provider results must not automatically be represented as independently verified facts.

### 18.4 Failure isolation

Provider failure must not unnecessarily crash unrelated workflows.

Use bounded timeouts, retries and circuit breakers where appropriate.

The system must distinguish:

- Provider unavailable.
- Provider rate-limited.
- Provider timeout.
- Invalid provider response.
- Authentication failure.
- No matching intelligence.
- Partial provider result.

### 18.5 Secrets and data disclosure

Provider credentials must remain server-side.

Only the minimum required data should be sent to external providers.

Provider-specific data-sharing behavior must comply with the approved privacy and integration policies.

## 19. OpenAPI Documentation Architecture

### 19.1 Specification standard

OpenAPI 3.1 is the approved API documentation standard.

The specification must describe the actual supported API contract.

### 19.2 Source of truth

OpenAPI specifications must be version-controlled.

The API specification, validation schemas and implementation must remain consistent.

The project uses a hybrid contract-first workflow:

- Important contracts are defined before implementation.
- Implementation follows the approved contract.
- Automated CI validation checks contract consistency.
- Implementation-driven additions require corresponding specification updates.

### 19.3 Documentation structure

A conceptual structure:

```text
apps/api/
└── openapi/
    ├── openapi.yaml
    ├── components/
    │   ├── schemas/
    │   ├── parameters/
    │   ├── responses/
    │   └── security-schemes/
    └── paths/
        ├── auth.yaml
        ├── profiles.yaml
        ├── scans.yaml
        ├── cases.yaml
        ├── evidence.yaml
        ├── reports.yaml
        ├── notifications.yaml
        └── administration.yaml
```

The exact file organization may be refined during implementation.

The specification must remain machine-readable and compatible with the selected OpenAPI tooling.

### 19.4 Reusable components

Common API structures should be reusable.

Examples:

- Success envelope.
- Error envelope.
- Pagination metadata.
- Request identifiers.
- Authentication schemes.
- Standard parameters.
- Shared error responses.

Reusable components must not obscure endpoint-specific semantics.

### 19.5 Swagger UI

Swagger UI should provide an accessible API reference in development and other approved non-public environments.

Production exposure must follow the security and deployment policy.

The documentation interface must not disclose privileged operational information.

### 19.6 Contract completeness

Each endpoint specification must document:

- HTTP method and path.
- Summary and description.
- Authentication requirements.
- Authorization expectations.
- Path parameters.
- Query parameters.
- Request body.
- Success responses.
- Error responses.
- Pagination behavior where applicable.
- Idempotency behavior where applicable.
- Rate-limit behavior where relevant.

## 20. Contract Testing and Compatibility

### 20.1 Testing strategy

API contract tests must verify that the implementation follows the documented contract.

Testing must cover:

- Request validation.
- Response shape.
- HTTP status codes.
- Error envelope consistency.
- Authentication.
- Authorization.
- Pagination.
- Filtering.
- Sorting.
- Idempotency.
- Rate limiting.
- File-upload constraints.
- Asynchronous acceptance and status retrieval.

### 20.2 Schema validation

OpenAPI specifications must be validated automatically.

Invalid or inconsistent specifications must fail CI.

### 20.3 Breaking-change detection

CI should detect incompatible changes to the published API contract.

A breaking change must not be merged without an approved versioning or migration strategy.

### 20.4 Integration testing

Integration tests must exercise realistic request and response workflows.

Examples include:

- Authenticated scan submission.
- Scan status retrieval.
- Unauthorized resource access.
- Case creation and assignment.
- Evidence access restrictions.
- Report generation.
- Notification retrieval.
- Administrative permission enforcement.

### 20.5 Frontend contract integration

Frontend API integration must be tested against the actual documented response and error contracts.

Mock responses must reflect the real contract rather than inventing simplified incompatible structures.

### 20.6 Test isolation

Tests must use controlled fixtures and isolated test infrastructure.

Production credentials and real user submissions must not be used in ordinary contract tests.

## 21. API Security Requirements

### 21.1 Transport security

Production API traffic must use approved HTTPS configuration.

### 21.2 Input safety

All input must be treated as untrusted.

The backend must protect against:

- Injection.
- Cross-site scripting.
- Request smuggling.
- Malformed payloads.
- Path traversal.
- Unauthorized object access.
- Excessive resource consumption.
- SSRF through URL-analysis workflows.

### 21.3 SSRF boundary

URL-analysis endpoints require the dedicated SSRF protections defined in the system and backend architecture.

The API layer must not assume that a syntactically valid URL is safe to fetch.

### 21.4 Response security

Responses must not expose private resources without authorization.

Security headers, CORS policy and cookie configuration must follow the approved security architecture.

### 21.5 Auditability

Sensitive API operations must generate appropriate audit records.

Audit records must not contain raw credentials or unnecessary private payload content.

### 21.6 API security testing

API security tests must cover:

- Broken object-level authorization.
- Broken function-level authorization.
- Authentication weaknesses.
- CSRF.
- Rate-limit bypass.
- Excessive data exposure.
- Mass assignment.
- Input validation failures.
- File-upload abuse.
- SSRF.
- Sensitive error disclosure.

## 22. Observability and Diagnostics

### 22.1 Request correlation

Every API request must have a traceable request identifier.

The identifier should be propagated to relevant application logs and downstream operations where appropriate.

### 22.2 Distributed tracing

OpenTelemetry should be used for trace propagation across relevant API, worker and provider operations.

### 22.3 Metrics

API metrics should include:

- Request count.
- Request latency.
- Error rate.
- HTTP status distribution.
- Rate-limit events.
- Authentication failures.
- Authorization failures.
- Dependency latency.
- Provider failure rate.
- Queue-related processing latency.

### 22.4 Structured logs

Logs must be structured and redacted.

They must not expose:

- Passwords.
- Session tokens.
- Refresh tokens.
- API keys.
- Private scan content.
- Sensitive evidence.
- Unnecessary personal information.

### 22.5 Diagnostic errors

Internal logs may contain protected diagnostic context.

External API error responses must remain safe and stable.

## 23. API Performance and Resource Management

### 23.1 Bounded requests

All endpoints must have appropriate limits for:

- Request size.
- Execution time.
- Pagination.
- Concurrent expensive operations.
- File uploads.
- Search complexity.

### 23.2 Database access

API handlers must avoid uncontrolled database queries.

Use explicit projections and serializers to prevent unnecessary data retrieval.

Avoid N+1 query patterns.

### 23.3 Asynchronous workload separation

CPU-intensive and long-running operations must be moved to workers where appropriate.

The API process should remain responsive to ordinary application requests.

### 23.4 Caching

Caching may be introduced for appropriate non-sensitive or carefully authorized data.

Private user data must not be cached across users.

Cache invalidation and authorization must be considered before caching sensitive resources.

### 23.5 Performance measurement

Performance optimization must be based on observed latency, throughput, resource consumption and query behavior.

Do not introduce complex caching or distributed infrastructure without measurable justification.

## 24. Explicitly Excluded from Release 1

The following are not part of the approved Release 1 API baseline:

- GraphQL as the primary application API.
- Public third-party developer API.
- Microservice-to-microservice HTTP architecture.
- API gateway microservice infrastructure without demonstrated need.
- Multiple simultaneous major API versions without compatibility requirements.
- Unrestricted dynamic query languages.
- Client-side authorization as a security boundary.
- Direct browser access to PostgreSQL or Redis.
- Direct browser access to external provider credentials.
- Exactly-once background job execution assumptions.
- Real-time events as authoritative business records.
- Unbounded synchronous AI or external-provider requests.

Future adoption requires documented requirements, security review, operational evaluation and architectural approval.

## 25. Related Documents

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/README.md`
- `docs/modules/README.md`
- `docs/implementation/README.md`
- `docs/README.md`

The system architecture defines the platform-wide integration baseline.

The backend architecture defines application services, persistence, workers and module boundaries.

The frontend architecture defines browser-side API consumption and server-state management.

The data architecture defines persistence, transactional consistency, outbox behavior and historical records.

Module specifications define feature-specific API behavior and authorization requirements.

## 26. Change Management

This document is a version-controlled architectural baseline.

Any proposed change must:

1. Identify the requirement motivating the change.
2. Identify affected API consumers and backend modules.
3. Evaluate backward compatibility.
4. Review authentication and authorization implications.
5. Review validation and data-exposure implications.
6. Evaluate retry, idempotency and asynchronous behavior.
7. Update OpenAPI contracts and automated tests.
8. Avoid contradicting locked architecture decisions without explicit review.
9. Be documented and committed as a coherent change.

Implementation details may evolve without changing this baseline when they remain consistent with approved architecture and module specifications.

**End of document.**

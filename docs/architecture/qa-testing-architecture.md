# ThreatNexus — QA, Testing and Quality Engineering Architecture

| Document attribute    | Value                                            |
| --------------------- | ------------------------------------------------ |
| Project               | ThreatNexus                                      |
| Document type         | QA, Testing and Quality Engineering Architecture |
| Release               | Release 1                                        |
| Specification version | 1.0                                              |
| Status                | Architecture baseline                            |
| Classification        | Internal engineering documentation               |
| Primary reference     | Approved ThreatNexus Module 17                   |

## 1. Purpose

This document defines the quality engineering strategy for ThreatNexus.

It establishes the testing architecture, quality standards, validation procedures and release gates required to ensure that the platform is functionally correct, secure, reliable, maintainable and trustworthy.

Testing must cover more than whether application screens and APIs work. ThreatNexus produces security-related assessments, so incorrect classifications, unsupported conclusions, missing evidence and misleading confidence can directly affect user decisions.

The quality strategy therefore covers:

- Frontend and backend testing.
- API contract testing.
- Database and migration testing.
- Integration and asynchronous workflow testing.
- Detection-engine testing.
- AI evaluation.
- Security and privacy testing.
- Performance and reliability testing.
- Accessibility and usability testing.
- End-to-end user journeys.
- Continuous integration quality gates.
- Release acceptance and regression prevention.

## 2. Quality Engineering Principles

### 2.1 Quality is a release requirement

A feature is not complete merely because its implementation works locally.

It must satisfy its functional, security, reliability, privacy and testing acceptance criteria.

### 2.2 Risk-based testing

Testing effort must reflect the potential impact of failure.

Authentication, authorization, SSRF protection, evidence integrity, detection correctness and data isolation require stronger validation than ordinary presentation behavior.

### 2.3 Test at the appropriate boundary

Use unit tests for isolated logic, integration tests for component interactions, contract tests for service boundaries and end-to-end tests for critical user journeys.

Do not rely exclusively on browser-based tests for backend correctness.

### 2.4 Reproducibility

Tests must use controlled inputs, predictable environments and documented fixtures.

A failed test should be reproducible without relying on undocumented manual state.

### 2.5 Independent verification

Critical security and detection outcomes must have validation beyond the component that produces them.

### 2.6 No false confidence from coverage

Code coverage is a useful measurement, not proof of correctness.

High coverage does not compensate for weak assertions, missing edge cases or poor evaluation datasets.

### 2.7 Continuous quality

Quality checks should run throughout development and in CI, not only immediately before release.

## 3. Approved Testing Technology Baseline

| Area                               | Approved technology                 |
| ---------------------------------- | ----------------------------------- |
| Frontend unit and component tests  | Vitest                              |
| Backend unit and integration tests | Vitest                              |
| HTTP/API testing                   | Supertest                           |
| Browser end-to-end testing         | Playwright                          |
| Frontend framework                 | React + Vite                        |
| Backend framework                  | Node.js + Express                   |
| Database testing                   | PostgreSQL + Prisma                 |
| Queue testing                      | Redis + BullMQ                      |
| API contracts                      | OpenAPI 3.1                         |
| Static analysis                    | ESLint                              |
| Formatting                         | Prettier                            |
| Type checking                      | TypeScript tooling where applicable |
| CI/CD                              | GitHub Actions                      |

Additional tools may be introduced when justified by a concrete testing requirement and approved through the project's change-management process.

## 4. Quality Model

Quality is evaluated across the following dimensions:

| Dimension              | Primary concern                                             |
| ---------------------- | ----------------------------------------------------------- |
| Functional correctness | Features behave according to approved requirements          |
| Security               | Unauthorized access and exploitation are prevented          |
| Privacy                | Personal and submitted data remain appropriately protected  |
| Detection integrity    | Assessments are supported by valid evidence                 |
| Reliability            | Failures are handled predictably                            |
| Performance            | System behavior remains within approved limits              |
| Accessibility          | Interfaces are usable by people with different access needs |
| Compatibility          | Supported environments behave consistently                  |
| Maintainability        | Changes can be made without uncontrolled regressions        |
| Operational readiness  | Failures can be detected, diagnosed and recovered from      |

A feature's acceptance criteria should identify which dimensions apply.

## 5. Testing Pyramid

### 5.1 Unit tests

Unit tests validate isolated functions and components.

Examples:

- URL normalization.
- Risk-policy evaluation.
- Input validation.
- Permission checks.
- Evidence hashing.
- Error mapping.
- Utility functions.
- React component behavior.
- Form validation.

Unit tests should be fast, deterministic and independent of external services.

### 5.2 Integration tests

Integration tests validate interactions between real application components.

Examples:

- Express routes and services.
- Prisma repositories and PostgreSQL.
- Transactional outbox persistence.
- Redis and BullMQ job processing.
- Authentication and session management.
- Object-storage adapters.
- Provider adapters using controlled test servers.

### 5.3 Contract tests

Contract tests verify that module and service boundaries conform to approved interfaces.

Examples:

- OpenAPI request and response schemas.
- Shared validation schemas.
- Event payload structures.
- Queue job contracts.
- Provider adapter interfaces.
- Error envelopes.
- Pagination behavior.

### 5.4 End-to-end tests

End-to-end tests validate complete workflows through the application.

Examples:

- Individual registration and login.
- Scan submission.
- Scan result viewing.
- Case creation and review.
- Evidence access.
- Report generation.
- Analyst investigation.
- Administrative governance.

### 5.5 Test distribution

The preferred strategy is a broad base of unit tests, a smaller set of integration and contract tests, and a focused set of high-value end-to-end tests.

Exact test counts and distribution must be determined from the system's actual complexity rather than arbitrary ratios.

## 6. Test Organization and Repository Structure

Tests should live close to the code they validate where practical.

Recommended structure:

```text
ThreatNexus/
├── apps/
│   ├── web/
│   │   └── src/
│   │       └── ...
│   ├── api/
│   │   └── src/
│   │       └── ...
│   └── worker/
│       └── src/
│           └── ...
├── packages/
│   ├── contracts/
│   ├── validation/
│   ├── config/
│   └── tooling/
├── tests/
│   ├── integration/
│   ├── contract/
│   ├── e2e/
│   ├── security/
│   ├── performance/
│   ├── fixtures/
│   └── support/
└── docs/
    └── ...
```

This is a recommended logical organization. Package-specific test files may remain inside their respective workspaces.

### 6.1 Test naming

Use descriptive names that identify the expected behavior.

Examples:

- `url-normalization.test.js`
- `scan-submission.integration.test.js`
- `authentication.contract.test.js`
- `individual-scan-journey.spec.js`

### 6.2 Test classification

Tests should be identifiable by their purpose:

- Unit.
- Component.
- Integration.
- Contract.
- End-to-end.
- Security.
- Performance.
- Detection evaluation.

### 6.3 Test ownership

Every test suite should have an identifiable module or component owner.

Critical test failures must not be ignored merely because ownership is unclear.

## 7. Unit Testing Standards

### 7.1 Pure business logic

Prioritize unit tests for deterministic business logic.

Examples:

- Role and permission evaluation.
- Scan state transitions.
- Risk-policy rules.
- Input normalization.
- Evidence metadata validation.
- Pagination calculations.
- Notification preference rules.

### 7.2 Boundary conditions

Test:

- Empty input.
- Missing values.
- Invalid types.
- Maximum permitted values.
- Minimum permitted values.
- Duplicate values.
- Unexpected values.
- Boundary timestamps.
- Unicode and multilingual input.

### 7.3 Error behavior

Verify that invalid operations produce the expected normalized errors.

### 7.4 Determinism

Unit tests must not depend on:

- Live network services.
- Real provider API keys.
- Current production data.
- Random uncontrolled inputs.
- Uncontrolled wall-clock time.

Use deterministic clocks, controlled randomness and dependency injection where appropriate.

## 8. Frontend Testing

### 8.1 Component tests

Test:

- Component rendering.
- Props and state behavior.
- User interactions.
- Form validation.
- Loading states.
- Empty states.
- Error states.
- Permission-aware rendering.
- Accessibility attributes.

### 8.2 Form testing

Verify:

- Required fields.
- Validation messages.
- Invalid input handling.
- Submission behavior.
- Duplicate submission prevention.
- Server-side validation errors.
- Accessible labels and error descriptions.

### 8.3 Routing and navigation

Verify:

- Portal-specific route access.
- Protected routes.
- Navigation behavior.
- Unknown routes.
- Unauthorized access presentation.
- Session expiration handling.

Frontend guards are not a security boundary. Backend authorization must be tested independently.

### 8.4 State management

Verify that:

- Server state is handled consistently through TanStack Query.
- Mutations invalidate or update the correct cached data.
- Failed requests do not leave misleading success states.
- Sensitive information is not unintentionally retained in client state.
- Loading and retry behavior remains predictable.

### 8.5 Visual regression

Visual regression testing may be introduced for stable, high-value interfaces.

Snapshots must be reviewed rather than blindly accepted.

### 8.6 Responsive behavior

Test important workflows at representative desktop, tablet and mobile viewport sizes.

## 9. Backend Testing

### 9.1 Service-layer testing

Test business services independently from HTTP transport where practical.

### 9.2 Route and middleware testing

Verify:

- Authentication.
- Authorization.
- Input validation.
- Rate limiting.
- CSRF protection.
- Error handling.
- Request correlation.
- Response contracts.

### 9.3 Module boundary testing

Modules must use approved interfaces rather than bypassing ownership boundaries.

Test that:

- Cross-module access follows defined contracts.
- Unauthorized module operations are rejected.
- State transitions are enforced.
- Events and jobs use versioned payloads.

### 9.4 Error handling

Test expected behavior for:

- Validation failures.
- Missing resources.
- Permission failures.
- Dependency timeouts.
- Database failures.
- Queue failures.
- Unexpected internal exceptions.

Internal stack traces and sensitive details must not be returned to clients.

## 10. API Contract Testing

### 10.1 OpenAPI validation

API implementations must conform to the approved OpenAPI 3.1 specification.

### 10.2 Request validation

Test:

- Required fields.
- Data types.
- Enumerated values.
- String and file limits.
- Nested object constraints.
- Unknown or unsupported fields.
- Authentication requirements.

### 10.3 Response validation

Verify:

- Standard success envelope.
- Standard machine-readable error envelope.
- Pagination structure.
- Correct HTTP status codes.
- Expected response fields.
- No unintended sensitive information.

### 10.4 Breaking changes

Changes to API contracts must be reviewed for compatibility.

Breaking changes require an approved versioning or migration strategy.

### 10.5 Contract drift

CI should detect meaningful differences between implementation and version-controlled API specifications.

## 11. Database and Persistence Testing

### 11.1 PostgreSQL integration tests

Use a dedicated test database or isolated test environment.

Test:

- CRUD behavior.
- Constraints.
- Transactions.
- Unique indexes.
- Foreign-key behavior where defined.
- Concurrent updates.
- Query filters.
- Pagination.
- Resource isolation.

### 11.2 Prisma testing

Verify:

- Schema consistency.
- Generated client compatibility.
- Migration execution.
- Migration rollback or recovery procedures where supported.
- Repository behavior.
- Transaction boundaries.

### 11.3 Migration testing

Every migration must be tested against:

- A clean database.
- A representative previous schema.
- Relevant existing data.
- Expected post-migration constraints.

Production migration procedures must be reviewed separately from ordinary development migrations.

### 11.4 Data integrity

Test immutable assessment records, report snapshots and append-only audit behavior.

### 11.5 Concurrent operations

Test race conditions in:

- Scan state transitions.
- Session rotation.
- Case assignment.
- Evidence updates.
- Outbox publication.
- Idempotent processing.

## 12. Queue and Asynchronous Workflow Testing

### 12.1 BullMQ testing

Test:

- Job creation.
- Job consumption.
- Retry scheduling.
- Backoff behavior.
- Timeout handling.
- Duplicate delivery.
- Idempotency.
- Dead-letter handling.
- Controlled replay.

### 12.2 Transactional outbox

Verify that:

- Business data and outbox records are committed atomically.
- Failed transactions do not publish incomplete events.
- Publisher retries do not lose events.
- Duplicate publication is handled safely.
- Event identifiers remain stable.

### 12.3 Worker failure testing

Simulate:

- Worker process termination.
- Dependency timeout.
- Redis interruption.
- Database interruption.
- Repeated job failure.
- Partial workflow completion.

### 12.4 Event ordering

Test workflows that require ordering guarantees.

Where strict ordering is not guaranteed, consumers must handle out-of-order events safely.

### 12.5 Recovery behavior

Verify that failed jobs can be inspected and replayed under controlled authorization without corrupting existing state.

## 13. Scan Submission and Workflow Testing

### 13.1 Input validation

Test all supported Release 1 input categories:

- URL or website.
- Suspicious message.
- Email.
- Screenshot or image.

### 13.2 File validation

Test:

- Allowed file formats.
- File signature validation.
- Maximum file size.
- Invalid extensions.
- MIME mismatches.
- Corrupted files.
- Empty files.
- Malware quarantine behavior.

### 13.3 Scan lifecycle

Verify permitted scan state transitions and invalid transition rejection.

### 13.4 Partial results

Test workflows where optional analysis stages fail while other stages succeed.

The result must accurately identify missing analysis and must not silently imply complete verification.

### 13.5 Reanalysis

Verify that reanalysis creates a new immutable assessment rather than overwriting historical results.

### 13.6 Deletion

Test soft deletion, history visibility, authorization and retention behavior.

## 14. Detection Engine Testing

### 14.1 Detection architecture

The detection engine combines:

- Deterministic rules.
- Threat-intelligence observations.
- Evidence normalization.
- Evidence correlation.
- AI contextual interpretation.
- Risk assessment.

These components must be testable independently and as a complete workflow.

### 14.2 Deterministic rule tests

Each rule should have:

- Positive test cases.
- Negative test cases.
- Boundary cases.
- Known false-positive examples.
- Known false-negative examples where available.
- Expected evidence output.

### 14.3 Evidence provenance

Test that every relevant observation preserves its source and provenance.

Evidence must not be silently converted into a verified fact without an approved verification basis.

### 14.4 Correlation tests

Test:

- Duplicate observations.
- Conflicting observations.
- Stale intelligence.
- Unavailable providers.
- Unsupported evidence.
- Incomplete evidence.
- Correlation across multiple sources.

### 14.5 Risk-policy tests

Verify that risk assessments:

- Use approved evidence.
- Follow versioned policy.
- Preserve separate risk, confidence, evidence-strength and verification fields.
- Do not accept arbitrary LLM-generated authoritative scores.
- Produce explainable contributing factors.

### 14.6 Immutable assessment tests

A completed assessment must remain historically reproducible through its recorded version information and evidence references.

### 14.7 Regression protection

Known detection regressions must be represented in the evaluation suite.

A change that improves one metric while severely degrading another must receive explicit review.

## 15. Detection Evaluation Datasets

### 15.1 Dataset requirements

Maintain versioned evaluation datasets with documented:

- Dataset identifier.
- Version.
- Source provenance.
- Collection date.
- Labeling methodology.
- Label definitions.
- Data quality limitations.
- Train, validation and test separation where applicable.
- Access restrictions.

### 15.2 Label quality

Labels must have a documented basis.

User reports and analyst opinions should not automatically become ground truth.

### 15.3 Dataset separation

Avoid leakage between training, tuning and final evaluation datasets.

Where applicable, separate by source, campaign or time period to reduce overfitting.

### 15.4 Dataset privacy

Evaluation data must be lawfully obtained and appropriately minimized.

Private user submissions must not be reused for model training by default.

### 15.5 Dataset versioning

Every evaluation result must identify the exact dataset version.

### 15.6 Dataset changes

Changes to labels, samples or evaluation methodology must be documented.

Previous evaluation results should remain traceable to their original dataset versions.

## 16. Detection Quality Metrics and Release Gates

### 16.1 Required metrics

Evaluate:

- Precision.
- Recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Confusion matrix.
- Calibration quality where applicable.

### 16.2 Calibration

Numerical risk scores must only be described as calibrated when calibration has been validated.

Otherwise, use approved qualitative risk levels.

### 16.3 Threshold governance

Risk thresholds must be version-controlled and approved.

Production traffic distribution changes alone are not sufficient justification for threshold modification.

### 16.4 Release comparison

Compare a proposed detection version with the approved baseline.

Review material regressions in:

- Overall detection performance.
- High-risk false negatives.
- False positives.
- Calibration.
- Language-specific performance.
- Input-category performance.
- Provider-dependent behavior.

### 16.5 Release blocking

A material regression in a critical detection category blocks release unless an authorized review documents the evidence, impact and explicit risk acceptance.

### 16.6 Evaluation limitations

A high evaluation score on a narrow dataset does not prove real-world detection effectiveness.

Evaluation reports must state limitations and avoid unsupported performance claims.

## 17. AI Evaluation and Testing

### 17.1 AI is not ground truth

AI output is contextual interpretation.

The system must not treat generated text as independently verified evidence.

### 17.2 Structured-output validation

Test:

- Valid structured responses.
- Missing fields.
- Incorrect types.
- Invalid enumerations.
- Malformed JSON.
- Unsupported claims.
- Incomplete outputs.
- Unexpected additional fields.

### 17.3 Prompt-injection testing

Test malicious instructions embedded in:

- URLs and retrieved content.
- Suspicious messages.
- Email content.
- Screenshots and OCR text.
- External provider responses.

Untrusted input must not override system instructions, authorization or detection policy.

### 17.4 Hallucination evaluation

Use controlled examples to evaluate:

- Fabricated evidence.
- Unsupported attribution.
- Invented provider findings.
- Incorrect factual conclusions.
- Misleading confidence.
- Incorrect risk explanations.

### 17.5 AI regression datasets

Maintain versioned evaluation examples for relevant supported languages and input categories.

### 17.6 Model and prompt versioning

Evaluation records must identify:

- Model identifier.
- Model version where available.
- Prompt version.
- Configuration version.
- Evaluation dataset version.

### 17.7 Provider failure testing

Test timeouts, rate limits, malformed output, provider unavailability and quota exhaustion.

Fallback behavior must be explicit and tested.

## 18. Security Testing

### 18.1 Security testing objectives

Validate the approved STRIDE threat model and OWASP ASVS Level 2 engineering target.

This target does not represent certification or independent compliance verification.

### 18.2 Authentication testing

Test:

- Password handling.
- Argon2id configuration.
- Email verification.
- Session creation and revocation.
- Refresh-token rotation.
- MFA enforcement.
- Brute-force protections.
- Account suspension.
- Session expiration.

### 18.3 Authorization testing

Test:

- Deny-by-default behavior.
- Role-based access.
- Resource ownership.
- Analyst access boundaries.
- Company or organizational scope where applicable.
- Administrative privilege separation.
- Cross-user access attempts.

### 18.4 CSRF and XSS testing

Test CSRF protections, output encoding, sanitization and browser security controls.

### 18.5 SSRF testing

The URL-analysis system requires dedicated SSRF testing.

Test:

- Loopback addresses.
- Private IPv4 ranges.
- Private IPv6 ranges.
- Link-local addresses.
- Reserved addresses.
- Internal hostnames.
- DNS rebinding.
- Redirect chains.
- Redirects to blocked destinations.
- Alternate IP representations.
- Unusual URL encodings.
- Non-HTTP schemes.
- Non-permitted ports.
- Connection-time DNS changes.

Tests must verify both validation logic and actual network-egress enforcement.

### 18.6 File security testing

Test:

- MIME spoofing.
- File-signature mismatch.
- Malformed file structures.
- Oversized uploads.
- Malware detection and quarantine.
- Unauthorized file access.
- Object-storage access controls.

### 18.7 AI security testing

Test prompt injection, data exfiltration attempts, unsafe tool requests and untrusted-content isolation.

### 18.8 Dependency security

Scan dependencies for known vulnerabilities and review high-risk transitive dependencies.

### 18.9 Security regression tests

Every confirmed security defect should receive a regression test where technically feasible.

## 19. Privacy and Data Protection Testing

### 19.1 Data minimization

Verify that the system collects and retains only approved information.

### 19.2 Consent

Test consent-required operations and ensure denied or withdrawn consent is respected.

### 19.3 Default privacy

Verify that individual reports and evidence remain private by default.

### 19.4 Data access

Test access boundaries for profiles, scans, reports, cases and evidence.

### 19.5 Export and deletion

Verify account export, deletion grace periods, retention exceptions and legal holds.

### 19.6 Telemetry redaction

Test that sensitive submissions and credentials are not exposed through logs, metrics, traces or error-monitoring events.

### 19.7 Model training restrictions

Verify that user-submitted content is not sent into model-training workflows without an approved and explicit authorization basis.

## 20. Performance and Load Testing

### 20.1 Performance objectives

Performance tests should evaluate actual user-facing and processing workflows.

### 20.2 API performance

Measure:

- Throughput.
- Latency percentiles.
- Error rate.
- Resource utilization.
- Connection-pool pressure.

### 20.3 Scan processing performance

Measure:

- Queue waiting time.
- Stage execution duration.
- Total processing duration.
- Worker concurrency.
- Retry frequency.
- Partial-result frequency.

### 20.4 Database performance

Evaluate slow queries, index effectiveness, lock contention and connection-pool saturation.

### 20.5 Load testing

Use representative workloads and documented traffic assumptions.

Previously approved planning assumptions may guide initial test design:

- Approximately 5,000 individual users.
- Approximately 200 analysts or recruiters? No: ThreatNexus has analysts, not recruiters; load assumptions must be revalidated for this product.
- Approximately 100 companies is not an approved ThreatNexus workload assumption.
- Approximately 500 concurrent users was a planning assumption from a different project and must not be silently reused.

ThreatNexus-specific capacity targets must be established through measured workload analysis.

### 20.6 Stress testing

Identify failure behavior beyond expected operating capacity.

### 20.7 Soak testing

Run sustained workloads to detect memory leaks, queue growth and resource exhaustion.

### 20.8 Dependency simulation

Simulate slow or unavailable external providers and AI services.

### 20.9 Performance regression

Important performance regressions should be investigated and resolved before release or formally accepted by the responsible owner.

## 21. Reliability and Resilience Testing

### 21.1 Failure injection

Test controlled failures involving:

- PostgreSQL.
- Redis.
- Object storage.
- External intelligence providers.
- AI providers.
- Email delivery.
- Worker processes.
- Telemetry backends.

### 21.2 Retry behavior

Verify bounded retries, backoff and idempotency.

### 21.3 Circuit breakers

Verify circuit-breaker opening, recovery and half-open behavior where implemented.

### 21.4 Graceful degradation

Test partial analysis and clearly communicated dependency limitations.

### 21.5 Recovery testing

Verify service recovery after temporary dependency outages.

### 21.6 Backup restoration

Test actual restoration procedures rather than treating successful backup creation as proof of recoverability.

The approved RPO and RTO values remain targets until demonstrated through recovery exercises.

## 22. Accessibility and Usability Testing

### 22.1 Accessibility baseline

Target WCAG 2.2 AA for relevant user-facing workflows.

This is an engineering target, not a certification claim.

### 22.2 Automated checks

Use automated accessibility checks for common issues.

### 22.3 Manual checks

Automated tools do not detect every accessibility problem.

Manually validate:

- Keyboard navigation.
- Focus order.
- Focus visibility.
- Screen-reader labels.
- Form error announcements.
- Color contrast.
- Dialog behavior.
- Responsive layouts.

### 22.4 Critical workflows

Prioritize accessibility testing for registration, login, scan submission, results, case review and administrative actions.

### 22.5 Usability validation

Verify that risk explanations distinguish confirmed evidence, indicators, uncertainty and incomplete analysis.

Users must not be misled by visual presentation.

## 23. End-to-End Testing and User Journeys

### 23.1 Individual portal

Critical journeys include:

1. Registration.
2. Email verification.
3. Login and logout.
4. Profile management.
5. URL scan submission.
6. Message analysis.
7. Email analysis.
8. Screenshot analysis.
9. Scan result review.
10. Scan history.
11. Report generation.
12. Dispute submission.
13. Account export and deletion.

### 23.2 Analyst portal

Critical journeys include:

1. Analyst authentication with MFA.
2. Analyst access approval.
3. Review queue access.
4. Report review.
5. Case creation.
6. Case assignment.
7. Evidence inspection.
8. Investigation notes.
9. Findings and conclusions.
10. Independent review.
11. Case resolution.
12. Audit history review.

### 23.3 Administrator portal

Critical journeys include:

1. Administrator authentication with MFA.
2. User and analyst management.
3. Analyst approval.
4. Account suspension.
5. Permission management.
6. Detection configuration review.
7. Risk-policy version management.
8. AI configuration review.
9. Audit and security incident review.
10. Platform health inspection.

### 23.4 Authorization journeys

End-to-end tests must verify that one user's resources cannot be accessed by another unauthorized user.

### 23.5 Journey stability

Critical journey tests should use isolated test accounts and deterministic fixtures.

## 24. Test Data and Fixture Management

### 24.1 Test data sources

Use:

- Synthetic data.
- Explicitly authorized datasets.
- Sanitized fixtures.
- Controlled malicious-pattern examples.
- Versioned detection evaluation datasets.

### 24.2 Production data restrictions

Production data must not be copied into development or test environments without explicit authorization, approved sanitization and privacy review.

### 24.3 Fixture versioning

Fixtures should be version-controlled when they are small, safe and appropriate.

Large or restricted datasets may require controlled external storage and version references.

### 24.4 Deterministic identifiers

Use predictable test identifiers or isolated generated identifiers to prevent cross-test collisions.

### 24.5 Test cleanup

Test suites must clean up their own temporary data and resources.

Cleanup must never target shared or production resources.

### 24.6 Secret management

Use dedicated test credentials and secrets.

Never commit production secrets or real provider API keys into test fixtures.

## 25. Test Environment Architecture

### 25.1 Development

Used for local implementation and rapid feedback.

### 25.2 Test

Used for automated tests and isolated integration workflows.

### 25.3 Staging

Used for production-like validation and release-candidate testing.

### 25.4 Production

Used only for live application operations and approved production verification.

### 25.5 Environment isolation

Environment data, credentials, storage and services must remain appropriately isolated.

### 25.6 External dependency control

Automated tests should use controlled provider mocks or dedicated test environments.

Do not make ordinary CI success depend on unpredictable public provider availability.

### 25.7 Configuration parity

Staging should reproduce relevant production configuration and security controls without copying sensitive production data.

## 26. Continuous Integration Quality Gates

### 26.1 Pull request validation

Pull requests should run applicable automated checks:

1. Dependency installation and lockfile validation.
2. Formatting verification.
3. ESLint.
4. Type checking where applicable.
5. Unit tests.
6. Integration tests.
7. Contract tests.
8. Build verification.
9. Security and dependency checks.
10. Relevant detection evaluation tests.

### 26.2 Required checks

Required checks must pass before protected branches accept a change.

### 26.3 Test failure policy

Failed critical tests must block merge.

Do not silently skip tests or weaken assertions to obtain a green CI result.

### 26.4 Flaky tests

Flaky tests must be investigated.

A test may be temporarily quarantined only through a documented process with an owner, reason and resolution target.

### 26.5 Build reproducibility

Use the committed pnpm lockfile and approved runtime versions.

CI should not silently modify dependency versions.

### 26.6 Artifact verification

Release artifacts must correspond to the reviewed commit and successful quality checks.

## 27. Code Coverage Standards

### 27.1 Approved baseline

The approved coverage targets are:

| Area                                 |       Target |
| ------------------------------------ | -----------: |
| Backend overall coverage             | At least 80% |
| Critical business and security logic | At least 90% |

### 27.2 Coverage dimensions

Track:

- Statement coverage.
- Branch coverage.
- Function coverage.
- Line coverage.

### 27.3 Critical logic

Critical logic includes, but is not limited to:

- Authentication.
- Authorization.
- Resource isolation.
- SSRF protection.
- Risk assessment.
- Evidence integrity.
- Scan state transitions.
- Audit integrity.
- Queue idempotency.

### 27.4 Coverage interpretation

Coverage thresholds are minimum engineering controls.

They do not prove that all relevant failure conditions have been tested.

### 27.5 Exclusions

Coverage exclusions must be justified and reviewed.

Do not exclude difficult or security-sensitive code merely to improve reported coverage.

### 27.6 Frontend coverage

Frontend coverage should be measured and expanded based on component criticality and actual defect risk.

A separate numeric frontend target may be established after baseline measurement.

## 28. Defect Management

### 28.1 Defect severity

| Severity | Meaning                                                                      |
| -------- | ---------------------------------------------------------------------------- |
| Critical | Security breach, data loss, severe integrity failure or major service outage |
| High     | Major feature failure or significant security/privacy weakness               |
| Medium   | Limited functional or operational defect                                     |
| Low      | Minor usability, visual or non-critical behavior issue                       |

### 28.2 Defect record

A defect should document:

- Unique identifier.
- Description.
- Severity.
- Affected module.
- Reproduction steps.
- Expected behavior.
- Actual behavior.
- Environment.
- Evidence or logs.
- Root cause where known.
- Resolution.
- Regression-test reference.

### 28.3 Security defects

Critical security defects must block release unless formally handled through an authorized security-risk process.

### 28.4 Detection defects

False positives, false negatives and unsupported conclusions should be recorded as detection-quality defects when supported by sufficient evidence.

### 28.5 Regression tests

Resolved defects should receive regression tests where technically feasible.

## 29. Release Acceptance Criteria

A Release 1 candidate must satisfy applicable requirements:

- Required functional acceptance criteria pass.
- Critical user journeys pass.
- Authentication and authorization tests pass.
- Resource isolation tests pass.
- API contract validation passes.
- Database migration checks pass.
- Queue and retry behavior passes.
- Detection evaluation meets approved gates.
- AI structured-output and prompt-injection tests pass.
- Security checks have no unresolved release-blocking findings.
- Privacy and data-handling checks pass.
- Performance and reliability results are reviewed.
- Backup and recovery evidence is available.
- Required dashboards and alerts are operational.
- No unresolved Critical defects remain.
- High-severity defects have documented resolution or authorized risk acceptance.
- Release documentation and rollback procedures are ready.

Release acceptance must be recorded by the authorized reviewers.

## 30. Quality Metrics and Reporting

Quality reporting should include:

- Test execution count.
- Pass and failure rates.
- Test duration.
- Flaky-test rate.
- Code coverage.
- Open defects by severity.
- Defect escape rate.
- Regression frequency.
- CI failure rate.
- Detection precision and recall.
- False-positive and false-negative rates.
- Detection calibration where applicable.
- Security findings.
- Performance regression indicators.

Metrics should be interpreted in context.

A high pass rate does not prove release readiness if important scenarios are missing.

## 31. Explicitly Excluded from Release 1

The following are not mandatory Release 1 requirements unless separately approved:

- Fully automated formal verification of all modules.
- Large-scale chaos engineering platform.
- Autonomous defect remediation.
- Continuous production mutation testing.
- Comprehensive visual snapshots for every interface.
- Unbounded fuzzing of all external dependencies.
- Automated regulatory certification.
- Universal real-world detection accuracy guarantees.
- Full replacement of independent security audits or penetration testing.

These exclusions do not remove the need for appropriate targeted testing.

## 32. Related Documents

This document must be interpreted alongside:

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/architecture/security-architecture.md`
- `docs/architecture/infrastructure-deployment-architecture.md`
- `docs/architecture/observability-architecture.md`
- `docs/modules/`
- `docs/implementation/`

Module 17 remains authoritative for QA and testing decisions.

Module 16 remains authoritative for security and privacy requirements.

Module 18 remains authoritative for observability and monitoring.

## 33. Change Management

Changes to this document must be reviewed against the approved architecture and module specifications.

A proposed testing change must identify:

1. The quality problem or requirement.
2. The affected modules and workflows.
3. The testing layer involved.
4. Security and privacy implications.
5. Test data and environment requirements.
6. CI and execution-cost impact.
7. Acceptance criteria.
8. Failure and rollback behavior.
9. Documentation updates.

Changes that contradict approved architecture decisions require explicit review and approval.

# ThreatNexus — Observability, Monitoring and Reliability Architecture

| Document attribute    | Value                                                  |
| --------------------- | ------------------------------------------------------ |
| Project               | ThreatNexus                                            |
| Document type         | Observability, Monitoring and Reliability Architecture |
| Release               | Release 1                                              |
| Specification version | 1.0                                                    |
| Status                | Architecture baseline                                  |
| Classification        | Internal engineering documentation                     |
| Primary reference     | Approved ThreatNexus Module 18                         |

## 1. Purpose

This document defines how ThreatNexus collects, processes, stores and uses operational telemetry.

It establishes the architecture for:

- Application and infrastructure metrics.
- Structured application logging.
- Distributed tracing.
- Health and readiness checks.
- Dashboards and operational visibility.
- Alerting and incident detection.
- Detection-pipeline quality monitoring.
- Background job and queue observability.
- External provider monitoring.
- Reliability objectives.
- Telemetry security and privacy.
- Operational runbooks.

The objective is to make system behavior measurable and failures diagnosable without exposing sensitive user submissions or creating excessive operational complexity.

## 2. Approved Observability Baseline

| Capability            | Approved technology            |
| --------------------- | ------------------------------ |
| Instrumentation       | OpenTelemetry                  |
| Metrics collection    | Prometheus                     |
| Dashboards            | Grafana                        |
| Log aggregation       | Loki or equivalent             |
| Distributed tracing   | Tempo or equivalent            |
| Error monitoring      | Sentry or equivalent           |
| Application logging   | Structured JSON logs           |
| Alerting              | Grafana Alerting or equivalent |
| Backend runtime       | Node.js + Express              |
| Background processing | BullMQ + Redis                 |
| Primary persistence   | PostgreSQL                     |

Exact hosting and managed observability products remain subject to deployment evaluation.

## 3. Observability Principles

### 3.1 Three telemetry pillars

ThreatNexus uses three primary telemetry categories:

- Metrics describe measurable system behavior over time.
- Logs record discrete application and operational events.
- Traces connect operations across application boundaries.

These signals should be correlated using consistent identifiers.

### 3.2 Privacy by design

Telemetry must not become an alternate storage location for user submissions.

Do not log raw URLs, message bodies, email contents, screenshots, credentials or private evidence by default.

### 3.3 Actionable monitoring

Every production alert should identify an actionable condition.

Avoid alerts that generate noise without suggesting a meaningful investigation or response.

### 3.4 Service ownership

Every monitored component must have an identifiable operational owner and documented failure behavior.

### 3.5 Reliability over vanity metrics

Monitoring should measure user-visible reliability, processing correctness and detection quality rather than focusing only on infrastructure utilization.

### 3.6 Bounded telemetry cost

Telemetry volume, retention and cardinality must be controlled.

Do not create unbounded metric labels or retain high-volume debug logs indefinitely.

## 4. Observability Architecture

### 4.1 Logical architecture

```text
          WEB FRONTEND
                |
                |
          EXPRESS API
                |
        APPLICATION MODULES
                |
       +--------+---------+
       |        |         |
     Metrics   Logs     Traces
       |        |         |
       +--------+---------+
                |
          OpenTelemetry
          Instrumentation
                |
       Telemetry Collection
                |
    +-----------+-----------+
    |           |           |
 Prometheus    Loki        Tempo
    |           |           |
    +-----------+-----------+
                |
             Grafana
                |
       Dashboards and Alerts
                |
       Operational Response
```

Error monitoring through Sentry or an equivalent service may operate alongside this architecture.

### 4.2 Instrumentation boundaries

Instrumentation should exist across:

- Frontend.
- API.
- Worker.
- Database access.
- Redis and BullMQ.
- Object-storage operations.
- External provider adapters.
- AI orchestration.
- Background processing workflows.

### 4.3 Telemetry transport

Telemetry exporters must use secure transport and authenticated access where required.

Telemetry collection failure must not normally prevent the core application from serving requests.

## 5. Service Inventory and Ownership

| Component              | Primary signals                            | Operational concern     |
| ---------------------- | ------------------------------------------ | ----------------------- |
| Web frontend           | Errors, performance, navigation failures   | User experience         |
| API                    | Latency, throughput, errors                | Request reliability     |
| Worker                 | Job duration, failures, concurrency        | Processing reliability  |
| PostgreSQL             | Connections, latency, availability         | Data persistence        |
| Redis                  | Availability, memory, latency              | Queue reliability       |
| BullMQ                 | Queue depth, retries, failed jobs          | Asynchronous processing |
| Object storage         | Upload failures, access errors             | Evidence availability   |
| AI providers           | Latency, quota, errors, cost               | AI dependency health    |
| Intelligence providers | Latency, quotas, failures                  | External intelligence   |
| Email provider         | Delivery and failure rates                 | Notification delivery   |
| Detection engine       | Evaluation quality and version performance | Detection integrity     |

Each component must have a documented health check, failure response and escalation path.

## 6. Metrics Architecture

### 6.1 Metric categories

ThreatNexus metrics should be grouped into:

1. Application metrics.
2. Infrastructure metrics.
3. Database metrics.
4. Queue and worker metrics.
5. External dependency metrics.
6. Detection-quality metrics.
7. Security and audit metrics.
8. User-experience metrics.

### 6.2 Naming conventions

Metric names should be descriptive, consistent and preferably use a common unit suffix.

Examples:

- `http_server_requests_total`
- `http_server_request_duration_seconds`
- `worker_jobs_processed_total`
- `worker_job_duration_seconds`
- `queue_waiting_jobs`
- `queue_failed_jobs_total`
- `database_pool_connections`
- `external_provider_requests_total`
- `external_provider_request_duration_seconds`
- `detection_assessments_total`

Metric definitions must document:

- Meaning.
- Unit.
- Metric type.
- Labels.
- Collection source.
- Intended dashboard or alert use.

### 6.3 Metric types

Use appropriate metric types:

- Counter for cumulative events.
- Gauge for current values.
- Histogram for latency and distributions.

Avoid using gauges for cumulative event counts or counters for values that can decrease.

### 6.4 Label cardinality

Metric labels must remain bounded.

Do not use the following as metric labels:

- User IDs.
- Scan IDs.
- Case IDs.
- Raw URLs.
- Email addresses.
- Request IDs.
- Arbitrary error messages.
- Unbounded provider response values.

Use bounded categories such as route templates, job types, provider names and normalized outcome codes.

## 7. API and Application Metrics

### 7.1 HTTP metrics

The API should measure:

- Request count.
- Request duration.
- Response status distribution.
- Error rate.
- Request concurrency.
- Rate-limit responses.
- Authentication failures.
- Authorization failures.

### 7.2 Route grouping

Metrics should use normalized route templates.

Do not create separate metric series for every dynamic resource identifier.

### 7.3 Latency measurement

Measure request duration using histograms.

Track appropriate percentiles through histogram-based aggregation.

### 7.4 Error classification

Errors should be categorized by meaningful classes:

- Client validation errors.
- Authentication failures.
- Authorization failures.
- Rate limiting.
- Dependency failures.
- Internal application failures.
- Timeouts.

Avoid exposing sensitive error details in public responses.

### 7.5 Application resource metrics

Monitor:

- CPU utilization.
- Memory consumption.
- Event-loop delay.
- Process restarts.
- Active connections.
- Runtime health.

These signals help distinguish application defects from infrastructure constraints.

## 8. Database Metrics

Monitor PostgreSQL for:

- Connection count.
- Pool utilization.
- Connection exhaustion.
- Query latency.
- Slow queries.
- Transaction failures.
- Lock contention.
- Deadlocks.
- Storage utilization.
- Replication health where applicable.
- Backup status.

### 8.1 Query visibility

Database monitoring must not expose raw user submissions or sensitive query parameters.

Slow-query analysis should use appropriate redaction and parameter handling.

### 8.2 Connection pools

Track connection utilization across API and worker processes.

Alert when connection usage approaches configured limits.

### 8.3 Database saturation

High query latency, lock contention and connection exhaustion must be distinguishable from API-level failures.

## 9. Redis and Queue Metrics

### 9.1 Redis metrics

Monitor:

- Availability.
- Memory usage.
- Connected clients.
- Command latency.
- Evictions.
- Persistence status where applicable.
- Connection failures.

### 9.2 Queue metrics

For each queue, measure:

- Waiting jobs.
- Active jobs.
- Completed jobs.
- Failed jobs.
- Delayed jobs.
- Retry attempts.
- Dead-letter records.
- Queue wait duration.
- Processing duration.

### 9.3 Queue age

Queue depth alone is insufficient.

Measure the age of the oldest waiting job to identify processing delays.

### 9.4 Worker saturation

Monitor:

- Active concurrency.
- Available worker capacity.
- Job execution time.
- Worker restarts.
- Repeated failures.
- Memory and CPU utilization.

### 9.5 Queue reliability

The system must distinguish between:

- A temporarily delayed job.
- A retrying job.
- A permanently failed job.
- A job awaiting controlled replay.

Dead-letter growth must generate an actionable operational signal.

## 10. Detection Pipeline Observability

Detection quality is a core product requirement, not merely an internal machine-learning concern.

### 10.1 Pipeline stage metrics

Measure the following stages independently:

1. Scan acceptance.
2. Input validation.
3. Parsing and normalization.
4. URL analysis.
5. OCR processing.
6. Deterministic rule execution.
7. Threat intelligence lookups.
8. Evidence correlation.
9. AI interpretation.
10. Risk assessment.
11. Result persistence.
12. Report and notification processing.

Not every scan uses every stage.

Metrics must distinguish skipped stages from failed stages.

### 10.2 Pipeline outcomes

Track normalized outcomes:

- Success.
- Partial success.
- Failure.
- Timeout.
- Skipped.
- Retried.
- Cancelled.

### 10.3 Detection latency

Measure:

- Total scan processing time.
- Individual stage duration.
- Queue waiting time.
- External provider latency.
- AI processing latency.

### 10.4 Detection quality

Monitor evaluation metrics using versioned labeled datasets:

- Precision.
- Recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Confusion matrix.
- Calibration quality where applicable.

These metrics must be derived from controlled evaluation datasets and validated feedback, not arbitrary production labels.

### 10.5 Version tracking

Every assessment should retain the applicable:

- Detection-engine version.
- Rule-set version.
- Risk-policy version.
- AI configuration version.
- Provider observation context.
- Evaluation dataset version where applicable.

Monitoring should support comparison across versions.

### 10.6 Risk-score integrity

A numerical risk score must only be monitored as a calibrated score when calibration has been validated.

Uncalibrated output must not be presented as a statistically meaningful probability.

### 10.7 Detection degradation

Investigate:

- Sudden increases in false positives.
- Sudden increases in false negatives.
- Unexpected risk-level distribution changes.
- Provider data quality degradation.
- Model behavior changes.
- Increased partial-result frequency.

Do not automatically change risk thresholds based solely on production traffic patterns.

## 11. External Provider Monitoring

### 11.1 Provider metrics

Each external provider adapter should expose:

- Request count.
- Success count.
- Failure count.
- Timeout count.
- Latency distribution.
- Rate-limit responses.
- Quota consumption where available.
- Circuit-breaker state.
- Retry count.

### 11.2 Provider identification

Use bounded provider identifiers.

Do not use API keys, user identifiers or arbitrary provider response values as metric labels.

### 11.3 Provider health

Provider health should be evaluated independently.

A single provider outage must not automatically imply total ThreatNexus unavailability.

### 11.4 Degraded operation

The application should distinguish:

- Complete analysis.
- Partial analysis due to unavailable providers.
- Analysis performed using internal intelligence only.
- Analysis blocked by a critical dependency.

The user-facing result must communicate relevant limitations.

### 11.5 Provider cost

Where supported, monitor:

- Request consumption.
- Quota utilization.
- Usage-based cost.
- Unexpected usage spikes.

## 12. AI Observability

### 12.1 AI request metrics

Monitor:

- Request count.
- Successful responses.
- Failed responses.
- Timeouts.
- Retry count.
- Latency.
- Token consumption where available.
- Cost estimates where available.
- Model and configuration version.

### 12.2 AI outcome monitoring

Measure:

- Structured-output validation failures.
- Unsupported or incomplete responses.
- AI interpretation failures.
- Safety-policy rejection rates.
- Fallback frequency.

### 12.3 AI provenance

AI-generated interpretations must remain distinguishable from deterministic evidence and provider observations.

Monitoring must preserve enough metadata to identify the model and configuration used without storing sensitive prompt contents unnecessarily.

### 12.4 AI failure behavior

AI provider failure must not silently produce an authoritative malicious or safe verdict.

The system should use approved fallback behavior or report partial analysis.

### 12.5 Cost protection

Monitor usage thresholds and abnormal cost increases.

AI usage limits must be enforced through application policy, not merely dashboards.

## 13. Structured Logging Architecture

### 13.1 Log format

Application logs should use structured JSON.

Each record should include relevant fields such as:

- Timestamp.
- Severity.
- Service name.
- Environment.
- Application version.
- Event name.
- Trace ID.
- Span ID where applicable.
- Request ID where applicable.
- Normalized error code.
- Relevant component metadata.

### 13.2 Severity levels

Use consistent levels:

| Level | Purpose                                  |
| ----- | ---------------------------------------- |
| DEBUG | Detailed development diagnostics         |
| INFO  | Normal operational events                |
| WARN  | Recoverable or unusual conditions        |
| ERROR | Failed operation requiring investigation |
| FATAL | Process-level or critical failure        |

Production debug logging should be controlled and disabled by default unless temporarily authorized.

### 13.3 Event naming

Prefer stable event names.

Examples:

- `scan.accepted`
- `scan.processing.started`
- `scan.processing.completed`
- `scan.processing.failed`
- `worker.job.retry_scheduled`
- `provider.request.failed`
- `auth.login.failed`
- `report.generated`
- `backup.completed`

### 13.4 Correlation

Logs should support correlation across API requests, outbox publication and worker processing.

Use stable event and trace identifiers where appropriate.

### 13.5 Error logging

Error records should contain:

- Normalized error category.
- Safe error message.
- Component name.
- Operation name.
- Retry eligibility.
- Trace or correlation identifier.

Avoid logging secrets, raw request bodies or unrestricted stack data in user-accessible contexts.

## 14. Sensitive Data Redaction

### 14.1 Data that must not be logged by default

- Passwords.
- Authentication tokens.
- Session identifiers.
- API keys.
- Encryption keys.
- Raw message contents.
- Raw email contents.
- Full screenshot contents.
- Private evidence.
- Unnecessary personal information.
- Full URLs containing sensitive query parameters.

### 14.2 URL handling

URLs submitted for analysis may contain tokens or personal information.

Use safe identifiers, redacted representations or cryptographic fingerprints where correlation is necessary.

Do not assume that removing a query string always makes a URL safe.

### 14.3 Request and response logging

Do not enable unrestricted request-body or response-body logging in production.

### 14.4 Redaction enforcement

Redaction should occur before telemetry leaves the application boundary.

Do not rely exclusively on downstream log dashboards to remove secrets.

### 14.5 Access control

Telemetry systems must have access controls and audit logging appropriate to the sensitivity of operational metadata.

## 15. Distributed Tracing

### 15.1 Trace propagation

Use W3C Trace Context-compatible propagation where supported.

Trace context should connect operations across API and worker boundaries.

### 15.2 Trace boundaries

Useful spans include:

- HTTP request.
- Database transaction.
- Outbox publication.
- Queue job execution.
- URL analysis.
- OCR execution.
- Provider request.
- AI request.
- Evidence persistence.
- Report generation.

### 15.3 Asynchronous trace continuity

Queue jobs should carry trace correlation metadata.

A worker should be able to associate its processing span with the originating scan workflow.

### 15.4 Sampling

Use controlled trace sampling.

High-volume successful requests may be sampled, while errors and selected high-value workflows may receive higher sampling priority.

Sampling must be configured to avoid unbounded telemetry costs.

### 15.5 Trace data protection

Trace attributes must not contain raw user submissions, secrets or sensitive provider responses.

## 16. Frontend Observability

### 16.1 Frontend error monitoring

Monitor:

- JavaScript runtime errors.
- Unhandled promise rejections.
- Failed API requests.
- Route-loading failures.
- Critical rendering failures.
- Application startup errors.

### 16.2 User-experience metrics

Where appropriate, monitor web performance indicators such as:

- Largest Contentful Paint.
- Interaction to Next Paint.
- Cumulative Layout Shift.
- Navigation timing.

### 16.3 Session privacy

Frontend monitoring must not capture sensitive form values or private evidence.

Session replay, if ever introduced, requires explicit privacy review and strict masking.

### 16.4 Error correlation

Frontend errors should include safe request or trace identifiers when available.

### 16.5 User-visible failures

Critical errors should produce clear user-facing states without exposing internal stack traces or infrastructure details.

## 17. Health Checks and Readiness

### 17.1 Liveness

Liveness indicates whether a process is running and able to continue operating.

It should not fail solely because an optional external provider is unavailable.

### 17.2 Readiness

Readiness indicates whether a service can safely accept its intended workload.

It may account for critical dependencies required by that service.

### 17.3 Dependency health

Database, Redis and object-storage health should be monitored independently.

### 17.4 Worker health

Worker health should include process status and the ability to consume or manage its assigned queue.

### 17.5 Public health responses

Public health endpoints must expose minimal information.

Detailed diagnostics should require authorized access.

## 18. Dashboards

### 18.1 Platform overview

The platform dashboard should display:

- API availability.
- Request throughput.
- Error rate.
- Latency.
- Worker health.
- Queue backlog.
- Database health.
- Redis health.
- Object-storage status.
- External provider health.

### 18.2 API dashboard

Include:

- Requests per second.
- Latency distribution.
- Error distribution.
- Route-level performance.
- Authentication and authorization failures.
- Resource utilization.

### 18.3 Worker dashboard

Include:

- Queue depth.
- Oldest waiting job.
- Active jobs.
- Failed jobs.
- Retry activity.
- Processing duration.
- Worker concurrency.
- Dead-letter growth.

### 18.4 Detection dashboard

Include:

- Scan volume.
- Processing duration.
- Pipeline stage failures.
- Partial-result frequency.
- Risk-level distribution.
- Detection version comparison.
- Evaluation dataset metrics.
- Provider contribution and availability.

### 18.5 Provider dashboard

Include:

- Provider request volume.
- Success and failure rates.
- Latency.
- Quota consumption.
- Rate limiting.
- Circuit-breaker state.
- Estimated usage cost.

### 18.6 Security dashboard

Include operational signals such as:

- Repeated authentication failures.
- Rate-limit events.
- Suspicious request patterns.
- Administrative security events.
- Unauthorized access attempts.
- Critical audit-integrity alerts.

Do not expose private user evidence through monitoring dashboards.

## 19. Alerting Architecture

### 19.1 Alert principles

Alerts should be:

- Actionable.
- Prioritized.
- Deduplicated.
- Correlated.
- Assigned to an operational owner.
- Linked to a relevant runbook.

### 19.2 Severity levels

| Severity | Meaning                                                                   |
| -------- | ------------------------------------------------------------------------- |
| Critical | Major service outage, data integrity threat or critical security incident |
| High     | Significant degradation requiring prompt investigation                    |
| Medium   | Limited degradation or recurring operational issue                        |
| Low      | Informational condition or maintenance notification                       |

### 19.3 Critical alert examples

- API unavailable.
- Database unavailable.
- Evidence integrity verification failure.
- Confirmed unauthorized administrative activity.
- Critical backup or recovery failure.
- Severe queue-processing outage.

### 19.4 High alert examples

- Sustained elevated API error rate.
- Queue backlog exceeding approved limits.
- Worker crash loop.
- Database connection exhaustion.
- Object-storage access failure.
- Significant provider failure affecting scan completeness.

### 19.5 Medium alert examples

- Increasing retry rates.
- Elevated latency.
- Growing storage utilization.
- Provider quota approaching its limit.
- Repeated non-critical processing failures.

### 19.6 Alert thresholds

Thresholds must be established using measured baseline behavior and service requirements.

Do not invent arbitrary production thresholds before observing realistic workloads.

### 19.7 Alert delivery

Alert delivery channels should follow approved operational policy.

Critical operational alerts must not depend solely on an in-app notification system that may itself be unavailable.

## 20. Reliability Objectives and SLOs

### 20.1 Approved target

The architecture includes a 99.9% API availability target.

This is an engineering target, not a demonstrated availability result or public service guarantee.

### 20.2 Service-level indicators

Potential SLIs include:

- Successful API request ratio.
- API latency.
- Scan processing completion ratio.
- Queue processing delay.
- Evidence retrieval success.
- Notification delivery success.

### 20.3 Measurement windows

SLOs should define:

- Measurement window.
- Eligible requests or operations.
- Excluded conditions.
- Failure classification.
- Data source.
- Reporting method.

### 20.4 Error budgets

Once an SLO is formally adopted, an error budget may be calculated from its permitted failure rate.

Error-budget exhaustion should trigger reliability review and prioritization of corrective work.

### 20.5 Dependency-aware availability

API availability and end-to-end scan availability are different measures.

External provider outages and partial analysis must be reflected accurately in workflow-level reliability measurements.

## 21. Detection Quality Monitoring and Evaluation

### 21.1 Separation of concerns

Operational availability does not prove detection correctness.

A service can be healthy while producing inaccurate assessments.

Detection quality must therefore be measured independently.

### 21.2 Evaluation datasets

Use version-controlled labeled datasets with documented provenance and evaluation criteria.

### 21.3 Quality measures

Track:

- Precision.
- Recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Confusion matrix.
- Calibration measures where applicable.

### 21.4 Regression monitoring

A detection-engine or model update must be evaluated against an approved baseline.

A material regression must block promotion unless an authorized review accepts the risk.

### 21.5 Production feedback

User reports, analyst corrections and disputes may provide evaluation signals.

They must not automatically be treated as verified ground truth.

### 21.6 Risk distribution monitoring

Changes in the distribution of risk levels should trigger investigation where material.

Distribution shifts alone must not automatically change detection thresholds.

## 22. Security and Audit Monitoring

### 22.1 Security event monitoring

Monitor security-relevant events including:

- Repeated failed logins.
- MFA failures.
- Suspicious session behavior.
- Authorization denials.
- Rate-limit violations.
- Administrative privilege changes.
- Secret rotation events.
- Provider configuration changes.
- Evidence access anomalies.

### 22.2 Audit integrity

Audit records must follow the approved append-only and hash-chain architecture.

Audit integrity failures require high-priority investigation.

### 22.3 Administrative activity

Sensitive administrative actions must be traceable to an authorized actor and relevant operation.

### 22.4 Monitoring limitations

Monitoring is not a replacement for the authoritative audit trail.

Metrics and logs may be sampled, aggregated or retained for shorter periods than audit records.

## 23. Telemetry Storage and Retention

### 23.1 Retention categories

Define separate retention policies for:

- Metrics.
- Application logs.
- Distributed traces.
- Error-monitoring events.
- Security alerts.
- Operational audit records.

### 23.2 Retention controls

Retention must account for:

- Operational investigation needs.
- Storage cost.
- Privacy obligations.
- Security requirements.
- Applicable legal requirements.

### 23.3 High-volume telemetry

Debug logs and high-volume traces should have controlled retention and sampling.

### 23.4 Audit separation

Operational telemetry must remain separate from authoritative audit records.

Deleting an expired log must not delete an authoritative audit event.

## 24. Failure Modes and Degraded Operation

### 24.1 Telemetry backend unavailable

Application functionality should continue where safe.

Telemetry exporters should use bounded buffering and retry behavior.

Telemetry failure must not cause unbounded memory consumption.

### 24.2 Metrics collection failure

Missing metrics should be visible as a monitoring-system failure.

Do not interpret missing data as zero errors or perfect health.

### 24.3 Log pipeline failure

Application logging must not block critical request processing indefinitely.

Use bounded queues and safe fallback behavior.

### 24.4 Trace backend failure

Trace export should be best-effort with bounded resource use.

### 24.5 Alerting failure

Critical operational alert delivery should have an appropriate fallback or independent monitoring path.

### 24.6 Monitoring blind spots

If a critical component cannot be monitored, document the limitation and establish an alternative verification method.

## 25. Performance and Cost Management

### 25.1 Instrumentation overhead

Telemetry must not materially degrade request latency or worker throughput.

### 25.2 Sampling and aggregation

Use sampling and aggregation to control high-volume telemetry.

### 25.3 Cardinality control

Review metric label cardinality as part of instrumentation changes.

### 25.4 Retention and storage

Monitor telemetry storage growth and retention cost.

### 25.5 Instrumentation review

New telemetry instrumentation should identify:

- Purpose.
- Expected volume.
- Privacy impact.
- Cardinality.
- Retention.
- Operational value.

## 26. Testing and Validation

### 26.1 Instrumentation tests

Verify that critical application operations produce expected telemetry.

### 26.2 Metric tests

Verify:

- Metric names.
- Metric types.
- Labels.
- Units.
- Aggregation behavior.

### 26.3 Redaction tests

Test that sensitive values are removed before logs and traces are exported.

### 26.4 Trace propagation tests

Verify trace continuity across API, outbox publication and worker processing.

### 26.5 Alert tests

Validate alert conditions and delivery paths.

### 26.6 Failure simulation

Test behavior when:

- Prometheus is unavailable.
- Log ingestion is unavailable.
- Trace export fails.
- Redis becomes unavailable.
- A worker repeatedly fails.
- An external provider times out.
- Alert delivery is interrupted.

### 26.7 Dashboard validation

Dashboards must be checked against actual application metrics rather than relying on placeholder values.

## 27. Operational Incident Response

### 27.1 Incident detection

Incidents may be detected through:

- Automated alerts.
- Monitoring dashboards.
- Security events.
- User reports.
- Analyst reports.
- Operational checks.

### 27.2 Incident classification

Classify incidents by:

- Severity.
- Affected components.
- User impact.
- Data impact.
- Security impact.
- Recovery urgency.

### 27.3 Incident lifecycle

```text
Detected
   |
Classified
   |
Assigned
   |
Investigated
   |
Contained
   |
Recovered
   |
Verified
   |
Reviewed
   |
Closed
```

### 27.4 Incident records

Record:

- Detection time.
- Incident owner.
- Affected components.
- Impact assessment.
- Relevant telemetry references.
- Actions taken.
- Recovery verification.
- Root cause where known.
- Follow-up actions.

### 27.5 Post-incident review

Significant incidents should receive a documented review.

Focus on system weaknesses, contributing factors and corrective actions rather than unsupported assumptions about individual fault.

## 28. Initial Operational Runbooks

The following runbooks are required for Release 1:

- API unavailable.
- Worker unavailable.
- Database connectivity failure.
- Redis outage.
- Queue backlog.
- Repeated job failures.
- External provider outage.
- AI provider failure.
- Object-storage failure.
- Elevated API latency.
- Detection-quality regression.
- Audit-integrity failure.
- Telemetry pipeline failure.
- Backup or restoration failure.
- Suspected security incident.

Each runbook should contain:

1. Symptoms.
2. Impact.
3. Diagnostic checks.
4. Relevant dashboards.
5. Authorized response actions.
6. Recovery procedure.
7. Verification steps.
8. Escalation conditions.

## 29. Observability Acceptance Criteria

The implementation must satisfy applicable criteria:

- Critical application processes are instrumented.
- Metrics use consistent naming and bounded labels.
- Logs are structured.
- Sensitive data is redacted before export.
- Trace context propagates across asynchronous workflows.
- API, database, Redis and worker health are observable.
- Queue depth and oldest waiting-job age are monitored.
- External provider health is measured independently.
- Detection-pipeline stages expose normalized outcomes.
- Detection quality is evaluated using versioned datasets.
- Dashboards cover platform, API, worker and detection operations.
- Critical alerts have actionable runbooks.
- Telemetry failure does not create unbounded application resource use.
- Retention policies are documented.
- Instrumentation is tested.
- Operational telemetry remains separate from authoritative audit records.

## 30. Explicitly Excluded from Release 1

The following are not mandatory Release 1 requirements unless separately approved:

- Fully autonomous incident remediation.
- Advanced anomaly-detection platforms.
- Complex AIOps automation.
- Organization-wide SIEM replacement.
- Long-term full-fidelity distributed tracing.
- Unlimited session replay.
- Unbounded debug logging.
- Automated detection-threshold changes based on production traffic.
- Multi-region observability federation.
- Custom telemetry storage infrastructure without demonstrated need.

## 31. Related Documents

This document must be interpreted alongside:

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/frontend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/architecture/security-architecture.md`
- `docs/architecture/infrastructure-deployment-architecture.md`
- `docs/modules/`
- `docs/implementation/`

Module 18 remains authoritative for observability decisions.

Module 16 remains authoritative for security and recovery requirements.

Module 17 remains authoritative for testing and quality requirements.

## 32. Change Management

Changes to this document must be reviewed against approved architecture and module decisions.

A proposed observability change must identify:

1. The operational problem or requirement.
2. The affected components.
3. The telemetry signals involved.
4. Privacy and security implications.
5. Performance and resource overhead.
6. Storage and retention impact.
7. Alerting and operational impact.
8. Testing requirements.
9. Migration or rollback considerations.

Changes that contradict approved architecture decisions require explicit review and approval.

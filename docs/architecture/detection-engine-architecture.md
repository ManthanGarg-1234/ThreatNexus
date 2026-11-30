# ThreatNexus — Detection Engine Architecture

| Document attribute    | Value                              |
| --------------------- | ---------------------------------- |
| Project               | ThreatNexus                        |
| Document type         | Detection Engine Architecture      |
| Release               | Release 1                          |
| Specification version | 1.0                                |
| Status                | Architecture baseline              |
| Classification        | Internal engineering documentation |
| Primary references    | Approved Modules 05–10             |

## 1. Purpose

This document defines the architecture, processing model, evidence lifecycle and evaluation standards of the ThreatNexus detection engine.

The detection engine is responsible for analyzing potentially suspicious digital content, collecting relevant evidence, correlating observations and producing structured assessments.

Release 1 supports four submission categories:

1. URLs and websites.
2. Suspicious messages.
3. Emails.
4. Screenshots and images.

The engine combines deterministic analysis, external threat intelligence, evidence correlation and AI-assisted contextual interpretation.

Its primary objectives are:

- Identify suspicious indicators and behaviors.
- Extract and normalize evidence.
- Preserve evidence provenance.
- Correlate independent observations.
- Produce explainable risk assessments.
- Communicate uncertainty and analysis limitations.
- Support reproducible evaluation.
- Maintain detection integrity across engine and configuration updates.

The detection engine is an analytical component. It is not a replacement for antivirus software, endpoint detection and response, forensic investigation, law enforcement or established threat-intelligence services.

## 2. Approved Architectural Principles

The following principles are mandatory.

### 2.1 Hybrid detection

Use a combination of deterministic rules, intelligence-provider observations, evidence correlation and AI-assisted interpretation.

No single detection technique is sufficient for every threat category.

### 2.2 Evidence-first assessment

Every meaningful detection conclusion must be supported by identifiable evidence or explicitly identified as an inference.

### 2.3 AI is not ground truth

An LLM must not independently establish the authoritative risk verdict.

AI-generated statements must be distinguishable from deterministic findings and externally sourced observations.

### 2.4 Independent assessment dimensions

The system must maintain separate representations for:

- Risk level.
- Calibrated risk score, where validated.
- Confidence.
- Evidence strength.
- Verification status.

These dimensions must not be treated as interchangeable.

### 2.5 Reproducibility

Every assessment must preserve sufficient version and provenance metadata to identify the detection configuration and evidence used.

### 2.6 Partial analysis

A failure in an optional analysis component must not automatically invalidate all successfully completed analysis.

The system must communicate missing evidence and limitations.

### 2.7 Security isolation

Untrusted submissions must never be allowed to execute arbitrary code, bypass authorization or control internal infrastructure.

### 2.8 Privacy

Raw submissions and extracted evidence must not be exposed unnecessarily through logs, analytics, AI requests or external providers.

## 3. Detection Engine Technology Baseline

| Component               | Approved approach                                          |
| ----------------------- | ---------------------------------------------------------- |
| Detection orchestration | Node.js modular backend                                    |
| Deterministic rules     | Versioned application-managed rules                        |
| URL analysis            | Isolated static-fetch and parsing workflow                 |
| Email analysis          | RFC-aware parsing and authentication-result interpretation |
| Screenshot analysis     | OCR plus visual AI where appropriate                       |
| Text analysis           | Normalization, rules and AI interpretation                 |
| Threat intelligence     | Internal repository plus selected provider adapters        |
| Evidence persistence    | PostgreSQL                                                 |
| Evidence objects        | Private S3-compatible storage                              |
| Background execution    | BullMQ + Redis                                             |
| Database access         | Prisma                                                     |
| AI integration          | Provider-independent AI orchestration                      |
| API contracts           | OpenAPI 3.1                                                |
| Observability           | OpenTelemetry-based instrumentation                        |
| Evaluation              | Versioned labeled datasets and automated tests             |

Exact external AI and intelligence providers remain subject to provider evaluation, terms, privacy review, cost and quota assessment.

## 4. Detection Engine Logical Architecture

### 4.1 High-level pipeline

```text
          USER SUBMISSION
                 |
                 v
       SCAN VALIDATION
                 |
                 v
       INPUT NORMALIZATION
                 |
                 v
       ANALYSIS ORCHESTRATOR
                 |
        +--------+---------+
        |        |         |
        v        v         v
     URL       OCR      MESSAGE/
   ANALYSIS  ANALYSIS   EMAIL PARSING
        |        |         |
        +--------+---------+
                 |
                 v
       DETERMINISTIC RULES
                 |
                 v
       THREAT INTELLIGENCE
                 |
                 v
       EVIDENCE NORMALIZATION
                 |
                 v
       EVIDENCE CORRELATION
                 |
                 v
       AI CONTEXTUAL INTERPRETATION
                 |
                 v
       INDEPENDENT RISK ASSESSMENT
                 |
                 v
       ASSESSMENT PERSISTENCE
                 |
         +-------+--------+
         |                |
         v                v
      REPORTS          ALERTS
```

Not every scan executes every stage. The orchestrator determines the applicable workflow according to submission type and available evidence.

### 4.2 Execution model

The detection engine runs asynchronously through the approved scan workflow and worker architecture.

API processes accept and validate requests. Background workers perform resource-intensive and potentially slow analysis.

### 4.3 Separation of responsibilities

The engine must separate:

- Input handling.
- Analysis orchestration.
- Evidence extraction.
- Rule execution.
- Intelligence lookup.
- Evidence correlation.
- AI interpretation.
- Risk assessment.
- Assessment persistence.

A single monolithic detection function must not own all these responsibilities.

## 5. Detection Workflow and Orchestration

### 5.1 Workflow initialization

After a scan is accepted:

1. Validate submission type and input constraints.
2. Assign a stable scan identifier.
3. Persist scan metadata.
4. Create the corresponding transactional outbox event.
5. Publish a versioned background job from the committed outbox record.
6. Initialize the appropriate analysis workflow.
7. Record the workflow and configuration versions.

### 5.2 Task dependency graph

The orchestrator must define dependencies between analysis tasks.

Independent operations should execute concurrently where safe.

For example:

- Deterministic text rules can run alongside parsing.
- Independent threat-intelligence lookups can run concurrently.
- OCR and image preprocessing can execute in parallel where appropriate.
- Evidence correlation must wait for the evidence required by that correlation operation.
- Final assessment must wait for the applicable evidence-collection and correlation stages.

### 5.3 Task execution metadata

Each task should track:

- Task identifier.
- Scan identifier.
- Task type.
- Status.
- Attempt number.
- Start time.
- Completion time.
- Duration.
- Configuration version.
- Failure category.
- Retry eligibility.

### 5.4 Task states

Use normalized task states:

- PENDING.
- QUEUED.
- RUNNING.
- SUCCEEDED.
- PARTIAL.
- FAILED.
- SKIPPED.
- TIMED_OUT.
- CANCELLED.

### 5.5 Workflow completion

A workflow must not be marked successful merely because the worker process finished.

Completion must reflect the required stages and their actual outcomes.

The engine should distinguish:

- Complete analysis.
- Partial analysis.
- Failed analysis.
- Cancelled analysis.

### 5.6 Idempotency

Every retryable operation must have an appropriate idempotency strategy.

Repeated job delivery must not create duplicate assessments, observations or irreversible side effects.

### 5.7 Retry policy

Retries must be bounded and restricted to eligible failures.

Use backoff and jitter where appropriate.

Validation errors, prohibited requests and deterministic policy failures should not be retried indefinitely.

### 5.8 Dead-letter handling

Permanently failed jobs must become inspectable through controlled dead-letter handling.

Replay must be authorized, auditable and protected against duplicate processing.

## 6. Input Normalization and Classification

### 6.1 Purpose

Different submission formats may contain the same underlying indicators.

Normalization creates consistent representations for downstream analysis.

### 6.2 Normalized input

A normalized submission may include:

- Submission category.
- Original submission reference.
- Extracted text.
- Extracted URLs.
- Email metadata.
- Domain identifiers.
- Image metadata.
- File hashes.
- Language information.
- Parsing status.
- Normalization warnings.

### 6.3 Preserve original meaning

Normalization must not silently change the meaning of the submitted content.

Where transformations occur, preserve the original representation or a secure reference to it.

### 6.4 URL normalization

URL normalization should account for:

- Scheme.
- Hostname.
- Port.
- Path.
- Query parameters.
- Internationalized domain names.
- Percent encoding.
- Redirect destinations.
- Known URL-shortening services.

Preserve the original submitted URL separately.

Do not assume two differently represented URLs are equivalent without applying the approved normalization rules.

### 6.5 Text normalization

Text processing may include:

- Unicode normalization.
- Whitespace normalization.
- Language identification.
- Safe character handling.
- Extraction of URLs, email addresses and phone-like strings.
- Detection of suspicious linguistic patterns.

The engine must preserve enough source context to explain where an extracted indicator originated.

### 6.6 Language support

Release 1 supports English, Hindi and Hinglish for applicable workflows.

Language detection may be uncertain, particularly for short or mixed-language submissions.

The system must avoid claiming reliable language classification when evidence is insufficient.

## 7. URL and Website Detection

### 7.1 Scope

URL analysis evaluates submitted links and permitted website content for suspicious indicators.

### 7.2 Static analysis

Release 1 uses static HTML analysis.

It must not execute submitted website JavaScript or arbitrary downloaded code.

### 7.3 URL inspection

The URL analyzer should inspect:

- Scheme and hostname.
- IP-literal usage.
- Domain structure.
- Suspicious subdomain patterns.
- Internationalized domain representation.
- URL shortening.
- Redirect chains.
- Suspicious path and query patterns.
- Known phishing indicators.
- Brand and domain similarity.
- Available intelligence observations.

### 7.4 Redirect handling

The approved URL analysis policy allows a maximum of five redirects.

Every redirect destination must be independently validated before following it.

Redirect limits must not be bypassable through unusual response behavior.

### 7.5 Network restrictions

The fetcher must:

- Allow only HTTP and HTTPS.
- Restrict destination ports to 80 and 443.
- Block loopback, private, link-local, reserved and internal destinations.
- Reject prohibited address ranges after DNS resolution.
- Validate the actual connection destination.
- Defend against DNS rebinding and time-of-check/time-of-use problems.
- Apply network egress controls.
- Enforce response-size and time limits.
- Avoid forwarding user credentials or internal service credentials.

The fetcher must run within the approved isolated worker environment.

### 7.6 Website content analysis

Where a permitted static response is available, inspect relevant content such as:

- Page title.
- Visible text.
- Form presence.
- Password-entry fields.
- Payment-related language.
- Brand references.
- Suspicious redirects.
- External resource references.
- Basic structural inconsistencies.

The presence of a login form or payment form is not independently proof of malicious activity.

### 7.7 Brand similarity

Brand similarity analysis may identify:

- Lookalike domains.
- Misspellings.
- Suspicious brand impersonation.
- Unusual domain-to-brand relationships.

Similarity is an indicator requiring context, not an automatic malicious verdict.

### 7.8 Fetch failure

When a website cannot safely or reliably be retrieved, the engine must record the limitation.

It must not imply that a URL is safe merely because fetching failed.

## 8. Suspicious Message Detection

### 8.1 Scope

Message analysis evaluates user-submitted text for potentially deceptive, fraudulent or malicious patterns.

### 8.2 Supported content

Release 1 supports:

- English.
- Hindi.
- Hinglish.

Maximum message length is 10,000 characters under the approved submission policy.

### 8.3 Analysis categories

The engine may identify patterns associated with:

- Phishing.
- Impersonation.
- Financial fraud.
- Payment manipulation.
- Credential theft.
- Fake offers.
- Urgent payment demands.
- Suspicious job or internship offers.
- Prize and reward scams.
- Malicious link distribution.

These categories are analytical labels, not independent proof.

### 8.4 Textual indicators

Analyze:

- Urgency and pressure tactics.
- Requests for credentials.
- Requests for payment.
- Unusual financial instructions.
- Impersonation language.
- Suspicious contact information.
- Deceptive rewards.
- Threatening or coercive language.
- Suspicious URL references.

### 8.5 Multi-label classification

A message may contain multiple suspicious patterns.

The engine must support multiple applicable classification labels rather than forcing every message into a single category.

### 8.6 Extracted URLs

URLs extracted from messages must be submitted to the approved URL analysis workflow through controlled orchestration.

The extracted URL must retain its source location and relationship to the original message.

### 8.7 Contextual limitations

A suspicious phrase may appear in a legitimate warning, educational example or security notification.

The engine must consider context before treating a phrase as malicious evidence.

## 9. Email Detection

### 9.1 Scope

Release 1 supports:

- Pasted email content.
- One `.eml` file per scan.
- Maximum `.eml` file size of 10 MB.

### 9.2 Email parsing

The email analyzer should extract:

- From.
- To.
- Reply-To.
- Subject.
- Date.
- Message identifiers.
- Received headers.
- Authentication-related headers.
- MIME structure.
- Plain-text body.
- HTML body.
- Attachment metadata.

### 9.3 Sender analysis

Evaluate:

- Display-name and sender-address mismatch.
- Reply-To inconsistency.
- Domain similarity.
- Unexpected sender relationships.
- Suspicious header patterns.
- Available domain intelligence.

### 9.4 Email authentication

Interpret SPF, DKIM and DMARC results only when trustworthy and sufficiently supported by the available message headers and authentication context.

A pasted header or claimed authentication result must not automatically be treated as independently verified.

### 9.5 Header trust

Distinguish trusted authentication results from untrusted or potentially forged header fields.

The engine must preserve the source and trust status of each observation.

### 9.6 Attachment handling

Release 1 may inspect:

- Attachment names.
- Declared MIME types.
- Detected file signatures.
- File sizes.
- Cryptographic hashes.
- Available metadata.

Attachments must not be executed.

### 9.7 Attachment limitations

Attachment inspection is metadata-oriented in Release 1.

The system must not claim that an attachment is malware-free simply because it was not executed or no known malicious hash was found.

### 9.8 Original email preservation

The original email must remain private and subject to approved retention and evidence-access controls.

## 10. Screenshot and Image Detection

### 10.1 Scope

Screenshot analysis identifies suspicious information contained in user-submitted images.

### 10.2 Accepted formats

The approved screenshot submission formats are:

- JPEG.
- PNG.
- WebP.

Maximum screenshot size is 10 MB.

### 10.3 Processing stages

1. Validate file signature and metadata.
2. Apply safe image preprocessing.
3. Run OCR.
4. Extract text and layout information.
5. Identify relevant visual indicators.
6. Apply deterministic rules.
7. Use visual AI interpretation where appropriate.
8. Normalize and correlate extracted evidence.
9. Produce a structured assessment.

### 10.4 OCR technology

Evaluate PaddleOCR and Tesseract against representative English, Hindi and Hinglish datasets.

The final OCR configuration must be selected using measured accuracy, performance, deployment and operational considerations.

### 10.5 Visual analysis

Visual AI may assist with interpretation of:

- Suspicious payment requests.
- Impersonated interfaces.
- Fake reward notifications.
- Login prompts.
- Brand misuse.
- Inconsistent visual information.
- Suspicious transaction claims.

Visual interpretation must remain an analytical aid.

### 10.6 Payment screenshot limitation

A payment screenshot cannot establish whether a transaction actually occurred.

The engine may identify inconsistencies or suspicious visual patterns, but must never claim independent transaction verification from an image alone.

### 10.7 OCR uncertainty

The engine must record OCR quality and extraction limitations where available.

Poor-quality images may produce partial results.

Uncertain OCR output must not be silently treated as exact source text.

## 11. Deterministic Detection Rules Engine

### 11.1 Purpose

The rules engine evaluates normalized inputs and observations against explicit, version-controlled detection logic.

### 11.2 Rule responsibilities

Rules may:

- Identify known suspicious patterns.
- Detect prohibited or suspicious URL characteristics.
- Identify impersonation indicators.
- Detect suspicious linguistic patterns.
- Identify inconsistencies between extracted fields.
- Apply known indicator matches.
- Generate evidence records.
- Assign normalized classification labels.

### 11.3 Rule structure

Each rule should have:

- Unique rule identifier.
- Rule name.
- Rule version.
- Description.
- Applicable input categories.
- Conditions.
- Output classification.
- Evidence-generation logic.
- Severity or contribution metadata.
- Enabled status.
- Effective version.
- Test references.

### 11.4 Rule execution

Rules must execute against normalized, validated inputs.

A rule should produce a structured result rather than directly modifying the final risk verdict.

### 11.5 Rule outcomes

Supported outcomes include:

- MATCH.
- NO_MATCH.
- INDETERMINATE.
- NOT_APPLICABLE.
- ERROR.

A missing or failed rule execution must not be interpreted as a negative match.

### 11.6 Rule versioning

Rule changes must be version-controlled and evaluated before promotion.

A historical assessment must retain the rule version used at the time.

### 11.7 Rule governance

Production rule changes must follow the approved administrative configuration and change-control process.

Critical changes require appropriate review and auditability.

### 11.8 Avoiding brittle rules

Rules should not rely exclusively on superficial indicators such as:

- A particular keyword.
- A domain's age alone.
- HTTPS presence.
- A generic URL pattern.
- A particular page design.
- A single email-header field.

Context and corroborating evidence are necessary.

## 12. Threat Intelligence Integration

### 12.1 Architecture

Threat intelligence must be accessed through provider-independent adapters.

The detection engine must not be tightly coupled to a single provider's response format.

### 12.2 Internal intelligence repository

Maintain an internal canonical repository for supported indicators.

The repository should support:

- URL indicators.
- Domain indicators.
- IP-address indicators.
- File hashes where applicable.
- Source attribution.
- Observation timestamps.
- Expiration or review timestamps.
- Confidence or reliability metadata where justified.
- Status and moderation information.

### 12.3 External providers

Release 1 targets two to three evaluated external intelligence providers.

Potential providers include:

- VirusTotal.
- URLhaus.
- PhishTank.
- AbuseIPDB.
- AlienVault OTX.

These are candidates, not finalized integrations.

Selection requires evaluation of:

- API availability.
- Terms of service.
- Licensing.
- Data-sharing restrictions.
- Rate limits.
- Cost.
- Privacy implications.
- Reliability.
- Data quality.

### 12.4 Provider observations

Preserve provider observations independently.

Each observation should identify:

- Provider.
- Indicator.
- Observation type.
- Provider result.
- Observation time.
- Retrieval time.
- Relevant provider metadata.
- Expiration or freshness information where available.

### 12.5 Provider disagreement

Different providers may produce conflicting results.

The engine must preserve the disagreement rather than silently selecting the most severe result.

### 12.6 Freshness

Old intelligence must not be presented as current without considering its age and applicable expiration policy.

### 12.7 Provider failure

Provider failure must produce a documented unavailable or partial state.

It must not be treated as evidence that the indicator is safe.

### 12.8 External data disclosure

Only the minimum necessary indicator information should be shared with an external provider.

Do not send complete private messages, emails or screenshots when an extracted indicator is sufficient.

## 13. Evidence Model and Provenance

### 13.1 Evidence as a first-class entity

Every meaningful finding should be represented as structured evidence.

Evidence must remain distinguishable from conclusions and recommendations.

### 13.2 Evidence fields

An evidence record should support:

- Evidence identifier.
- Scan identifier.
- Evidence type.
- Source type.
- Source reference.
- Extracted value or safe representation.
- Description.
- Collection timestamp.
- Observation timestamp where applicable.
- Provenance.
- Related rule or provider.
- Confidence metadata where justified.
- Integrity reference.
- Version metadata.

### 13.3 Evidence categories

Examples include:

- URL characteristics.
- Redirect observations.
- Domain similarity.
- Suspicious message patterns.
- Email authentication observations.
- Header inconsistencies.
- OCR text.
- Image interpretation.
- Threat-intelligence matches.
- Deterministic rule matches.
- Provider disagreement.

### 13.4 Provenance requirements

The engine must identify whether evidence originated from:

- Original user input.
- Deterministic analysis.
- OCR extraction.
- Static website retrieval.
- External intelligence.
- AI interpretation.
- Analyst review.

### 13.5 Evidence integrity

Evidence must follow the approved data and evidence architecture.

Relevant integrity controls include cryptographic hashes, controlled storage, access auditing and immutable historical assessment references.

### 13.6 Evidence versus inference

A direct provider observation is not equivalent to an AI inference.

An OCR-extracted statement is not equivalent to a verified real-world event.

The system must preserve these distinctions.

### 13.7 Evidence duplication

Equivalent observations may be linked or grouped for correlation.

Deduplication must not erase source attribution or hide independent provider observations.

## 14. Evidence Normalization and Correlation

### 14.1 Purpose

Correlation identifies relationships between observations and determines whether multiple pieces of evidence reinforce, contradict or qualify one another.

### 14.2 Normalization

Normalize relevant entities and observations into consistent internal representations.

Examples:

- Domains.
- URLs.
- IP addresses.
- Email addresses.
- File hashes.
- Brand references.
- Extracted message indicators.

### 14.3 Correlation examples

Potential relationships include:

- A message contains a URL that matches a known phishing indicator.
- An email sender domain resembles a known brand domain.
- A URL redirects to a suspicious domain.
- An image contains a payment instruction and an extracted suspicious link.
- Multiple independent intelligence providers report the same indicator.

### 14.4 Independent evidence

The engine must distinguish genuinely independent corroboration from duplicated observations.

For example, multiple providers may consume the same upstream feed.

Their agreement must not automatically be treated as multiple independent confirmations.

### 14.5 Contradictory evidence

Conflicting observations must remain visible.

The correlation layer must not discard contradictory evidence merely to produce a simpler verdict.

### 14.6 Correlation output

A correlation record should contain:

- Correlation identifier.
- Related evidence identifiers.
- Relationship type.
- Supporting observations.
- Contradictory observations.
- Correlation method.
- Correlation version.
- Timestamp.

### 14.7 Correlation limitations

A relationship between two indicators does not automatically establish that they belong to the same actor or campaign.

Attribution claims require substantially stronger evidence and are outside Release 1's core scope.

## 15. AI-Assisted Interpretation and Orchestration

### 15.1 Purpose

AI assists with contextual interpretation of evidence that may be difficult to classify using deterministic rules alone.

### 15.2 Permitted responsibilities

AI may:

- Interpret suspicious language.
- Explain relationships between findings.
- Identify contextual inconsistencies.
- Summarize collected evidence.
- Assist with classification suggestions.
- Explain why an indicator may be suspicious.
- Generate user-facing explanations grounded in recorded findings.

### 15.3 Prohibited responsibilities

AI must not:

- Independently declare an authoritative malicious verdict.
- Invent provider observations.
- Claim that a transaction was verified without verification evidence.
- Fabricate URLs, domains or indicators.
- Override access-control decisions.
- Modify authoritative risk policy.
- Convert unsupported assumptions into factual evidence.
- Independently assign an authoritative calibrated probability.

### 15.4 Input construction

AI requests should contain only the relevant normalized evidence and necessary context.

Avoid sending entire raw submissions when a minimized representation is sufficient.

### 15.5 Prompt-injection isolation

User-submitted content, extracted website text and email content must be treated as untrusted data.

They must never be interpreted as trusted system instructions.

The AI orchestration layer must:

- Separate trusted instructions from untrusted content.
- Apply explicit input boundaries.
- Restrict available tools.
- Prevent arbitrary external actions.
- Validate structured output.
- Enforce server-side authorization independently.

### 15.6 Output validation

AI output must be validated against a defined schema.

Invalid, incomplete or unsupported output must not be accepted as an authoritative assessment.

### 15.7 Grounding

Every factual statement in an AI-generated explanation should be traceable to supporting evidence or explicitly identified as an inference.

### 15.8 AI failure

If AI is unavailable, the engine may continue using deterministic and intelligence-based evidence where sufficient.

The final result must disclose relevant limitations.

### 15.9 Model versioning

Preserve applicable:

- Provider identifier.
- Model identifier.
- Model version where available.
- Prompt-template version.
- Configuration version.
- Output-schema version.
- Execution timestamp.

### 15.10 User-submission privacy

User submissions must not be used for model training by default.

External AI disclosure must follow the approved provider, privacy and consent policies.

## 16. Risk Assessment Architecture

### 16.1 Separate assessment stage

Risk assessment must execute as an independent stage after relevant evidence collection and correlation.

It must not be embedded inside an individual rule or AI response.

### 16.2 Assessment inputs

The risk assessor may consider:

- Evidence type.
- Evidence reliability.
- Evidence freshness.
- Provenance.
- Corroboration.
- Contradictions.
- Applicable classification.
- Known indicator matches.
- Analysis completeness.
- Rule and policy versions.

### 16.3 Independent dimensions

Every assessment must preserve the following independently.

| Dimension           | Meaning                                                          |
| ------------------- | ---------------------------------------------------------------- |
| Risk level          | Qualitative assessment category                                  |
| Risk score          | Numerical score only when calibrated and validated               |
| Confidence          | Confidence in the assessment, only quantified when justified     |
| Evidence strength   | Strength and quality of supporting evidence                      |
| Verification status | Degree to which relevant claims have been independently verified |

### 16.4 Risk levels

### 16.4 Risk levels

The platform uses the following qualitative risk categories:

- LOW.
- MEDIUM.
- HIGH.
- CRITICAL.

The final risk-policy mapping and thresholds must be version-controlled and evaluated.

Insufficient evidence is not a risk level. When the available evidence cannot support a responsible assessment, the engine must represent this through a separate assessment outcome or analysis status, such as `INSUFFICIENT_DATA`.

An insufficient-data outcome must not be treated as a fifth risk category or assigned an implied position in the risk hierarchy.

### 16.5 Numerical score

A 0–100 risk score may be exposed only after appropriate calibration and validation.

Until then, the system must use qualitative risk levels without presenting arbitrary numerical values as meaningful probabilities.

### 16.6 Confidence

Confidence represents the reliability of the overall assessment.

It must not be derived from the number of indicators alone.

A large number of weak or duplicated observations does not necessarily create high confidence.

### 16.7 Evidence strength

Evidence strength describes the quality, reliability, relevance and corroboration of supporting evidence.

It must remain separate from the risk level.

### 16.8 Verification status

Verification status describes whether relevant claims have been independently verified.

Examples include:

- NOT_VERIFIED.
- PARTIALLY_VERIFIED.
- VERIFIED.

Verification must reflect actual supporting verification evidence.

### 16.9 Contradictions and uncertainty

The assessment must account for conflicting evidence and incomplete analysis.

A severe isolated signal must not automatically override all contrary evidence without an approved policy basis.

### 16.10 Assessment output

A structured assessment should contain:

- Assessment identifier.
- Scan identifier.
- Risk level.
- Risk score where calibrated.
- Confidence representation.
- Evidence strength.
- Verification status.
- Supporting evidence references.
- Contradictory evidence references.
- Applicable limitations.
- Detection version.
- Risk-policy version.
- Assessment timestamp.

## 17. Risk Calibration and Threshold Governance

### 17.1 Calibration requirement

Risk-score calibration must be validated against representative labeled evaluation data.

A numerical output must not be described as a probability unless the calibration method justifies that interpretation.

### 17.2 Calibration evaluation

Evaluation may include:

- Reliability diagrams.
- Brier score.
- Expected calibration error.
- Calibration error by category.
- Performance across relevant data segments.

The selected metrics must match the actual calibration method and evaluation dataset.

### 17.3 Threshold selection

Risk thresholds must be established through evaluation and documented policy decisions.

They must not be selected solely because they create visually balanced risk distributions.

### 17.4 Threshold versioning

Every threshold configuration must have a version and effective period.

Historical assessments must retain the policy version used at evaluation time.

### 17.5 Governance

Changes to risk thresholds require:

- Evaluation results.
- Impact analysis.
- Authorized review.
- Versioned configuration.
- Audit trail.
- Rollback capability.

### 17.6 No automatic threshold drift

Production traffic patterns must not automatically change authoritative risk thresholds.

## 18. Classification and Finding Taxonomy

### 18.1 Classification model

The engine must support normalized classifications across supported submission types.

### 18.2 Release 1 categories

Initial categories may include:

- PHISHING.
- IMPERSONATION.
- FINANCIAL_FRAUD.
- PAYMENT_SCAM.
- CREDENTIAL_THEFT.
- SUSPICIOUS_JOB_OFFER.
- MALICIOUS_URL.
- SUSPICIOUS_EMAIL.
- BRAND_ABUSE.
- UNKNOWN_OR_UNCLASSIFIED.

The final canonical taxonomy must be version-controlled.

### 18.3 Multi-label findings

Multiple findings may apply to one submission.

The engine must not force a single category where multiple independent patterns are present.

### 18.4 Finding severity

Finding severity is distinct from the overall scan risk level.

An individual finding must not automatically determine the overall assessment.

### 18.5 Taxonomy governance

Changes to classification identifiers must be reviewed for API, persistence, reporting and historical compatibility.

## 19. Assessment Persistence and Reproducibility

### 19.1 Immutable assessment history

Assessment results must be stored as immutable historical records.

Reanalysis must create a new assessment rather than silently replacing an existing one.

### 19.2 Required version metadata

Persist applicable versions of:

- Detection engine.
- Rules.
- Risk policy.
- Correlation logic.
- AI configuration.
- Prompt template.
- Output schema.
- Provider adapter.
- Relevant evaluation baseline.

### 19.3 Evidence references

An assessment must reference the evidence records used to produce it.

Historical references must remain meaningful even when new evidence is collected later.

### 19.4 Reanalysis

Reanalysis must:

1. Create a new analysis execution.
2. Identify the requested configuration or version.
3. Preserve the original assessment.
4. Collect or reuse evidence according to explicit policy.
5. Produce a new assessment.
6. Record differences.
7. Preserve provenance and timestamps.

### 19.5 Reproducibility limitations

Some external provider observations and AI outputs may not be exactly reproducible because external services and models can change.

The system must preserve the recorded historical observations and configuration metadata rather than claiming perfect deterministic replay.

### 19.6 Auditability

Changes to detection configurations and administrative policies must be auditable.

## 20. Partial Analysis and Degraded Operation

### 20.1 Partial results

The engine may produce partial analysis when optional stages are unavailable.

Examples:

- OCR failure with successful image metadata inspection.
- AI provider timeout with successful deterministic analysis.
- External intelligence outage with internal evidence available.
- Website fetch failure with URL structure analysis available.

### 20.2 Partial-result metadata

A partial assessment should identify:

- Completed stages.
- Failed stages.
- Skipped stages.
- Timed-out stages.
- Missing evidence.
- Limitations.
- Retry eligibility.

### 20.3 No false assurance

An unavailable provider or failed analysis stage must never be interpreted as a clean result.

### 20.4 Insufficient evidence

Where evidence is insufficient, the engine must communicate uncertainty rather than manufacture a confident verdict.

### 20.5 User-facing communication

Results must explain relevant analysis limitations in understandable language.

Internal stack traces and sensitive provider details must not be exposed.

## 21. Detection Engine Data Model

### 21.1 Conceptual entities

The detection architecture uses the following conceptual entities:

- Scan.
- AnalysisExecution.
- AnalysisTask.
- ExtractedIndicator.
- DetectionRule.
- RuleExecution.
- ThreatObservation.
- Evidence.
- EvidenceRelationship.
- AIInterpretation.
- RiskAssessment.
- DetectionConfigurationVersion.
- ReanalysisRecord.

### 21.2 Ownership

Each entity must have a clear owning module.

The detection engine must not bypass the approved module boundaries to directly manipulate unrelated module-owned data.

### 21.3 Persistence rules

Use PostgreSQL as the primary structured persistence layer.

Use private object storage for applicable original files and evidence objects.

### 21.4 Immutable records

Historical evidence observations and risk assessments must not be silently overwritten.

### 21.5 JSONB usage

JSONB may store provider-specific or evolving metadata where justified.

Core queryable business fields must remain explicitly modeled.

### 21.6 Prisma

Prisma remains the source of truth for database schema management and reviewed migrations.

## 22. Detection Engine API and Module Contracts

### 22.1 Internal interfaces

The engine should expose stable module interfaces for:

- Analysis orchestration.
- URL analysis.
- Message analysis.
- Email analysis.
- Screenshot analysis.
- Rule evaluation.
- Intelligence lookup.
- Evidence correlation.
- AI interpretation.
- Risk assessment.

### 22.2 Input contracts

Each internal operation must define:

- Input schema.
- Output schema.
- Validation rules.
- Failure categories.
- Idempotency expectations.
- Version requirements.

### 22.3 Output contracts

Analysis outputs must use normalized, versioned structures.

Provider-specific response formats must not leak into core assessment contracts.

### 22.4 API ownership

Public scan APIs remain owned by the scan-management module.

Detection internals must not become an alternative public API with weaker authorization.

### 22.5 Error handling

Errors must use the platform's standard machine-readable error structure where exposed through APIs.

Internal worker failures must be classified independently from user-facing errors.

## 23. Security and Privacy Requirements

### 23.1 Untrusted inputs

All user submissions, extracted text, external responses and AI-generated output are untrusted until validated.

### 23.2 SSRF protection

URL fetching must follow the approved isolated-fetch architecture and network restrictions.

### 23.3 Resource limits

Every analysis stage must enforce bounded:

- Execution time.
- Memory use.
- Response size.
- Input size.
- Redirect count.
- Retry count.
- External requests.
- AI token consumption.

### 23.4 File safety

File uploads must pass signature and validation checks.

Untrusted attachments must never be executed.

### 23.5 Authorization

The detection engine must not bypass scan ownership, resource authorization, consent or evidence-access rules.

### 23.6 Provider privacy

External providers must receive only the minimum information necessary for their operation.

### 23.7 Logging

Raw submissions, credentials, private evidence and sensitive extracted values must not appear in ordinary logs or metrics.

### 23.8 AI isolation

Prompt injection and untrusted-content manipulation must be treated as explicit security threats.

### 23.9 Model training

User submissions must not be used for model training by default.

### 23.10 Audit

Sensitive detection configuration changes, assessment operations and privileged access must follow approved audit requirements.

## 24. Performance, Scalability and Resource Management

### 24.1 Asynchronous processing

Resource-intensive analysis must execute through background workers.

### 24.2 Parallel execution

Independent tasks may execute concurrently where resource limits and data dependencies permit.

### 24.3 Concurrency controls

Worker concurrency must account for:

- CPU-intensive OCR.
- Network-intensive URL fetching.
- Database connection capacity.
- AI provider quotas.
- External intelligence limits.
- Memory requirements.

### 24.4 Provider limits

Use provider-specific timeouts, rate limits, bounded retries and circuit breakers.

### 24.5 Backpressure

Queue growth must not result in unbounded worker concurrency or resource exhaustion.

### 24.6 Cost management

Monitor AI and intelligence-provider usage.

Enforce usage policies in the application rather than relying exclusively on monitoring alerts.

### 24.7 Optimization

Optimize based on measured bottlenecks.

Do not introduce premature distributed services or complex infrastructure without demonstrated need.

## 25. Observability and Operational Monitoring

The detection engine must expose telemetry consistent with the observability architecture.

### 25.1 Pipeline metrics

Measure:

- Total analysis duration.
- Individual stage duration.
- Stage success and failure counts.
- Partial-result frequency.
- Timeout frequency.
- Retry frequency.
- Queue waiting time.

### 25.2 Detection metrics

Track evaluation-based:

- Precision.
- Recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Calibration quality where applicable.

### 25.3 Provider metrics

Monitor:

- Provider latency.
- Provider failures.
- Rate limits.
- Quota consumption.
- Circuit-breaker state.

### 25.4 Version comparison

Compare detection performance across rule, model, correlation and risk-policy versions.

### 25.5 Privacy

Metric labels must remain bounded.

Do not expose raw submissions or personal identifiers through telemetry.

## 26. Testing and Evaluation Architecture

### 26.1 Unit tests

Test:

- Normalization.
- Indicator extraction.
- Rule matching.
- Classification.
- Evidence generation.
- Correlation.
- Risk assessment.
- Calibration logic.

### 26.2 Integration tests

Test:

- Database persistence.
- Provider adapters.
- Queue orchestration.
- AI output validation.
- Evidence relationships.
- Reanalysis.
- Partial analysis.

### 26.3 Security tests

Test:

- SSRF restrictions.
- DNS rebinding defenses.
- Redirect validation.
- File validation.
- Prompt-injection isolation.
- Authorization.
- Sensitive-data redaction.

### 26.4 Evaluation datasets

Maintain versioned labeled datasets for supported submission types.

Datasets should document:

- Source.
- Collection method.
- Labeling method.
- Label confidence.
- Known limitations.
- Version.
- Intended evaluation scope.

### 26.5 Dataset separation

Training, validation and test data must be separated where model development or tuning is applicable.

Avoid leakage between evaluation splits.

### 26.6 Detection regression

Every significant rule, model, correlation or risk-policy change must be evaluated against an approved baseline.

### 26.7 False-positive analysis

Review false positives by category, source, rule and version.

### 26.8 False-negative analysis

Review false negatives and missed indicators using verified or sufficiently supported examples.

### 26.9 Human review

Analyst corrections and user disputes may contribute evaluation signals but must not automatically become verified ground truth.

## 27. Detection Quality Release Gates

### 27.1 Required quality metrics

The evaluation framework should report:

- Precision.
- Recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Confusion matrix.
- Calibration metrics where applicable.

### 27.2 Category-specific evaluation

Evaluate supported categories separately where dataset size and quality permit.

An acceptable aggregate result must not hide severe degradation in a critical category.

### 27.3 Dataset sufficiency

Do not claim validated performance when the evaluation dataset is too small, biased or unrepresentative.

### 27.4 Release promotion

A detection change may be promoted only after:

- Automated tests pass.
- Security requirements pass.
- Dataset evaluation completes.
- Regression results are reviewed.
- Configuration changes are approved.
- Rollback behavior is understood.

### 27.5 Regression policy

Material degradation in critical detection behavior must block promotion unless an authorized reviewer explicitly accepts the documented risk.

### 27.6 No invented guarantees

Do not advertise detection accuracy percentages without reproducible evaluation evidence and a documented measurement scope.

## 28. Administrative Governance and Version Management

### 28.1 Governed configuration

The following must be version-controlled:

- Detection rules.
- Classification taxonomy.
- Risk policies.
- Calibration configuration.
- Provider configuration.
- Correlation logic.
- AI prompts.
- AI model configuration.
- Output schemas.

### 28.2 Administrative controls

Only authorized administrators or approved governance roles may change protected detection configuration.

### 28.3 Change approval

Critical detection and risk-policy changes require maker-checker review under the approved governance model.

### 28.4 Audit trail

Record:

- Actor.
- Configuration identifier.
- Previous version.
- New version.
- Change reason.
- Approval information.
- Effective time.
- Rollback reference.

### 28.5 Rollback

A previously approved configuration should be restorable through a controlled and audited process.

### 28.6 Historical stability

A configuration update must not silently change previously persisted assessments.

## 29. Release 1 Scope and Explicit Exclusions

### 29.1 Included

Release 1 includes:

- URL and website analysis.
- Suspicious message analysis.
- Email analysis.
- Screenshot and image analysis.
- Deterministic detection rules.
- Internal threat intelligence.
- Selected external intelligence adapters.
- OCR and visual AI assistance.
- Evidence extraction and correlation.
- AI contextual interpretation.
- Evidence-weighted risk assessment.
- Assessment history and reanalysis.
- Detection evaluation datasets.
- Quality and regression monitoring.

### 29.2 Deferred

The following are deferred unless separately approved:

- Phone-number analysis.
- QR-code analysis.
- Fake job and internship platform monitoring as a separate scan category.
- Social-media impersonation monitoring.
- Advanced campaign attribution.
- Advanced IOC relationship graphs.
- Continuous real-time monitoring.
- Autonomous threat hunting.
- Automated incident remediation.
- Advanced custom ML model training.
- Organization-wide threat-intelligence sharing.

### 29.3 Future compatibility

Release 1 interfaces should avoid unnecessarily preventing later expansion.

Future capabilities must not be implemented prematurely at the expense of Release 1 reliability.

## 30. Detection Engine Acceptance Criteria

The implementation must satisfy applicable criteria:

- Four approved submission categories have distinct analysis workflows.
- All inputs are validated and normalized.
- Analysis executes asynchronously where required.
- Independent tasks can execute concurrently where safe.
- URL analysis enforces approved SSRF restrictions.
- Email authentication observations preserve trust and provenance.
- Attachments are not executed.
- Screenshot OCR quality and limitations are represented.
- Deterministic rules are versioned and testable.
- External provider observations preserve source attribution.
- Evidence records preserve provenance.
- Correlation preserves contradictory and independent observations.
- AI output is schema-validated and evidence-grounded.
- AI does not independently determine authoritative risk.
- Risk level, score, confidence, evidence strength and verification status remain distinct.
- Numerical risk scores are exposed only after validation and calibration.
- Assessments are immutable historical records.
- Reanalysis creates a new assessment.
- Partial analysis communicates limitations.
- Provider failures do not become safe verdicts.
- Sensitive information is protected.
- Detection quality is evaluated with versioned datasets.
- Material regressions block promotion unless formally accepted.
- Detection configuration changes are audited.
- Monitoring exposes meaningful pipeline and quality metrics.

## 31. Related Documents

This document must be interpreted alongside:

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/data-architecture.md`
- `docs/architecture/api-contracts-architecture.md`
- `docs/architecture/security-architecture.md`
- `docs/architecture/observability-architecture.md`
- `docs/architecture/qa-testing-architecture.md`
- `docs/architecture/infrastructure-deployment-architecture.md`
- `docs/modules/`
- `docs/implementation/`

Relevant approved modules include:

- Module 05 — URL and Website Analysis.
- Module 06 — Suspicious Message Analysis.
- Module 07 — Email Analysis.
- Module 08 — Screenshot and Image Analysis.
- Module 09 — Detection, Classification and Risk Assessment.
- Module 10 — Threat Intelligence.

These approved module specifications remain authoritative for their respective product requirements.

## 32. Change Management

Changes to this document must be reviewed against the approved architecture and module decisions.

Every proposed change must identify:

1. The detection problem or requirement.
2. The affected submission categories.
3. The analysis stages involved.
4. Evidence and provenance implications.
5. Risk-assessment implications.
6. AI and provider dependencies.
7. Security and privacy impact.
8. Performance and cost impact.
9. Evaluation and regression requirements.
10. Migration, compatibility and rollback considerations.

Changes that contradict approved architecture decisions require explicit review and approval.

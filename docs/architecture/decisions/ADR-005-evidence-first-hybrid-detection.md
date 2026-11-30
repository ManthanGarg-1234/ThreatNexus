# ADR-005: Evidence-First Hybrid Detection and LLM Boundaries

## Status

Accepted

## Context

ThreatNexus analyzes URLs, websites, suspicious messages, emails and screenshots.

These inputs may contain incomplete, misleading, contradictory or adversarial information. Detection must therefore distinguish observed facts, external intelligence, deterministic indicators, model-generated interpretations and independently verified conclusions.

Using an LLM as the sole detection authority would introduce unacceptable risks, including hallucinated evidence, inconsistent classifications, prompt injection and unsupported numerical risk claims.

Purely deterministic detection would also fail to capture some contextual and linguistic indicators.

## Decision

ThreatNexus will use an **evidence-first hybrid detection architecture** combining:

1. Deterministic detection rules.
2. Internal threat intelligence.
3. External provider observations through controlled adapters.
4. Machine-learning capabilities where evaluated and approved.
5. LLM-assisted contextual interpretation.
6. Evidence correlation and policy-governed risk assessment.

The LLM is an analytical component, not the source of truth.

All meaningful findings must be traceable to supporting evidence, its provenance and the applicable detection method.

The platform will distinguish these dimensions:

- `risk_level`
- `risk_score`
- `confidence`
- `evidence_strength`
- `verification_status`

A numerical risk score or confidence percentage may be displayed only when the corresponding calibration and validation requirements have been met.

Qualitative risk categories are LOW, MEDIUM, HIGH and CRITICAL. Final mappings and thresholds must be evaluated and version-controlled.

Insufficient evidence must be represented as a separate assessment outcome or analysis status, not as an additional risk category.

User-submitted content and externally retrieved content must be treated as untrusted data. Instructions embedded within such content must never override system policies or authorized analytical instructions.

Every assessment must preserve the applicable detection configuration, model/provider versions and evidence references needed for historical interpretation.

## Alternatives considered

### LLM-only detection

Not selected.

It would make detection dependent on probabilistic model output and would not provide adequate evidentiary grounding or reproducibility.

### Rules-only detection

Not selected.

It would limit contextual interpretation and coverage of complex multilingual or deceptive content.

### External threat intelligence as the sole authority

Not selected.

External providers can be incomplete, unavailable, delayed or contradictory. Their observations must be evaluated in context.

### Uncalibrated numerical scoring

Not selected.

An arbitrary 0–100 value could create a misleading impression of statistical confidence or precision.

## Consequences and trade-offs

### Positive consequences

- Traceable findings and evidence provenance.
- Better separation of observation and interpretation.
- Contextual detection without making LLM output authoritative.
- Explicit treatment of contradictory intelligence.
- More defensible risk assessments.
- Reproducible evaluation and controlled policy evolution.

### Negative consequences

- Greater complexity in evidence correlation.
- Calibration requires labeled datasets and ongoing evaluation.
- External intelligence can produce conflicting observations.
- LLM-assisted analysis requires prompt-injection controls and output validation.
- Detection quality depends on dataset quality and coverage.

### Required controls

- Versioned detection rules and assessment policies.
- Evidence provenance and source timestamps.
- Dataset-based regression evaluation.
- Precision, recall, F1, false-positive and false-negative monitoring.
- Calibration evaluation before displaying numerical scores.
- Prompt-injection isolation.
- Structured output validation.
- Explicit distinction between evidence, interpretation and verification.
- Immutable historical assessment records.

## Related decisions and documentation

- Detection Engine Architecture: `docs/architecture/detection-engine-architecture.md`
- System Architecture: `docs/architecture/system-architecture.md`
- Security Architecture: `docs/architecture/security-architecture.md`
- QA Architecture: `docs/architecture/qa-testing-architecture.md`
- Observability Architecture: `docs/architecture/observability-architecture.md`
- Module 09: Detection, Classification and Risk Assessment.
- Module 17: QA and Testing.
- Module 23: External Integrations.

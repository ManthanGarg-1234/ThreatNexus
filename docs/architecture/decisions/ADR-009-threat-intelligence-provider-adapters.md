# ADR-009: Provider-Independent Threat Intelligence Integrations

## Status

Accepted

## Context

ThreatNexus requires external threat intelligence to enrich URL, domain, IP and other supported indicator assessments.

External providers differ in:

- API contracts.
- Authentication mechanisms.
- Rate limits and quotas.
- Pricing and licensing.
- Response formats.
- Data freshness.
- Availability.
- Attribution and redistribution terms.

Directly coupling detection modules to individual providers would make provider replacement, testing, cost management and failure handling difficult.

External intelligence may also be incomplete, outdated or contradictory. Provider output must not automatically become a verified conclusion.

## Decision

ThreatNexus will use **provider-independent threat intelligence adapters**.

The platform will maintain an internal canonical threat intelligence repository and integrate a limited number of selected external providers through controlled adapters.

The initial target is two to three external providers, selected only after evaluating:

- API capabilities.
- Licensing and terms of use.
- Data retention and redistribution restrictions.
- Quotas and pricing.
- Coverage and freshness.
- Reliability and operational requirements.
- Security and privacy implications.

Candidate providers may include VirusTotal, URLhaus, PhishTank, AbuseIPDB and AlienVault OTX. This list is not a commitment to integrate every provider.

Each adapter must normalize provider responses into the approved internal representation while preserving source identity, original observations, timestamps and relevant attribution.

Provider observations must remain distinguishable from internally generated findings and independently verified conclusions.

Integrations must support managed credentials, bounded retries, timeouts, circuit breakers, rate-limit handling and health monitoring.

The detection engine must continue operating with available internal evidence when an external provider is unavailable.

## Alternatives considered

### Direct provider-specific calls from detection modules

Not selected.

It would create provider coupling and duplicate integration logic across the application.

### One external provider as the sole intelligence source

Not selected as an architectural requirement.

A single provider creates availability, coverage and commercial dependency risks.

### Integrating every available provider immediately

Not selected.

Uncontrolled integration would increase cost, rate-limit pressure, data normalization complexity and operational overhead.

### Treating provider output as verified ground truth

Not selected.

External observations require provenance, contextual evaluation and appropriate verification.

## Consequences and trade-offs

### Positive consequences

- Provider replacement without rewriting detection modules.
- Consistent internal intelligence representation.
- Better testing through adapter contracts.
- Centralized credential and quota management.
- Improved resilience when a provider is unavailable.
- Clear provenance for external observations.

### Negative consequences

- Adapter development and maintenance effort.
- Provider response normalization can lose provider-specific nuance if designed poorly.
- Multiple providers can return conflicting observations.
- Licensing and attribution requirements require ongoing review.
- External calls introduce latency and cost.

### Required controls

- Explicit provider adapter interfaces.
- Canonical internal intelligence model.
- Preservation of original provider observations and timestamps.
- Managed secrets.
- Bounded retries and timeouts.
- Circuit breakers and rate-limit controls.
- Provider health monitoring.
- Contract and integration tests.
- Licensing and terms review before activation.
- No automatic promotion of provider observations to verified truth.

## Related decisions and documentation

- Detection Engine Architecture: `docs/architecture/detection-engine-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- Integration Architecture: `docs/architecture/api-contracts-architecture.md`
- Observability Architecture: `docs/architecture/observability-architecture.md`
- Module 10: Threat Intelligence Management.
- Module 23: External Integrations.
- Module 09: Detection, Classification and Risk Assessment.

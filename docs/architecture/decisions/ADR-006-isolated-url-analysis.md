# ADR-006: SSRF-Resistant Isolated URL Analysis

## Status

Accepted

## Context

ThreatNexus must analyze user-submitted URLs and websites to identify suspicious infrastructure, deceptive content, redirects and other indicators.

Fetching a submitted URL from an ordinary application server creates a Server-Side Request Forgery (SSRF) risk.

An attacker could attempt to access private network services, cloud metadata endpoints, loopback addresses, internal infrastructure or other restricted destinations.

DNS rebinding, redirects, URL parsing discrepancies and unusual address representations can also bypass simplistic validation.

The URL analysis capability therefore requires explicit network boundaries and destination validation.

## Decision

ThreatNexus will use a **restricted, isolated URL-fetching architecture** with defense in depth.

The initial URL analysis scope is limited to static HTTP and HTTPS website retrieval.

Approved constraints include:

- Only HTTP and HTTPS.
- Only destination ports 80 and 443.
- Maximum five redirects.
- Static HTML analysis.
- No unrestricted browser execution.
- No arbitrary user-controlled destination access.

Every destination must be validated before connection.

Validation must account for DNS resolution, IP address classification, redirect targets and the actual destination used by the network connection.

Private, loopback, link-local, reserved and otherwise prohibited address ranges must be blocked.

Redirects must be revalidated individually.

DNS rebinding protections must ensure that the validated destination cannot silently change to a prohibited address between validation and connection.

Network egress controls must independently restrict access to internal infrastructure and sensitive services.

Retrieved HTML and website content must be treated as untrusted data and processed without allowing embedded instructions to control system behavior.

## Alternatives considered

### Fetching URLs directly from the main API process

Not selected.

This would expose the primary application runtime and its network access to untrusted user-controlled destinations.

### Basic URL validation only

Not selected.

String-based checks cannot adequately prevent DNS rebinding, redirect-based bypasses or address normalization discrepancies.

### Unrestricted headless browser execution

Not selected for Release 1.

Browser execution would substantially expand the attack surface and introduce script execution, resource loading and additional isolation requirements.

### Arbitrary port access

Not selected.

The approved initial scope restricts retrieval to HTTP and HTTPS on ports 80 and 443.

## Consequences and trade-offs

### Positive consequences

- Reduced SSRF exposure.
- Restricted access to internal infrastructure.
- Clear network and protocol boundaries.
- Controlled redirect behavior.
- Reduced execution surface through static HTML retrieval.
- Better auditability of URL analysis operations.

### Negative consequences

- Some legitimate websites may be inaccessible.
- Static analysis cannot observe every dynamically rendered website behavior.
- Destination validation and connection handling require careful implementation.
- Egress restrictions add infrastructure complexity.
- DNS and redirect handling require specialized security tests.

### Required controls

- Strict URL parsing and normalization.
- DNS resolution validation.
- IPv4 and IPv6 destination classification.
- Connection-time destination enforcement.
- Redirect validation for every hop.
- Maximum five redirects.
- HTTP/HTTPS only.
- Ports 80 and 443 only.
- Network-level egress restrictions.
- Connection, response-size and execution timeouts.
- Safe HTML parsing.
- No execution of retrieved scripts.
- SSRF and DNS rebinding security tests.
- Redacted security logging.

## Related decisions and documentation

- Detection Engine Architecture: `docs/architecture/detection-engine-architecture.md`
- Security Architecture: `docs/architecture/security-architecture.md`
- Backend Architecture: `docs/architecture/backend-architecture.md`
- QA Architecture: `docs/architecture/qa-testing-architecture.md`
- Module 05: URL and Website Analysis.
- Module 16: Security and Privacy Architecture.

const RULES = {
  'TN-URL-IP-HOST': {
    title: 'IP address used as hostname',
    description: 'The submitted destination uses an IP address instead of a domain name.',
    severity: 'MEDIUM',
    weight: 12,
  },
  'TN-URL-PUNYCODE': {
    title: 'Punycode hostname',
    description:
      'The hostname contains IDNA/punycode and may require additional display verification.',
    severity: 'LOW',
    weight: 6,
  },
  'TN-URL-LENGTH': {
    title: 'Unusually long URL',
    description: 'The submitted URL exceeds a conservative length threshold.',
    severity: 'LOW',
    weight: 4,
  },
  'TN-URL-SUBDOMAINS': {
    title: 'Excessive subdomain depth',
    description: 'The hostname has unusually deep subdomain structure.',
    severity: 'LOW',
    weight: 5,
  },
  'TN-FORM-CROSS-DOMAIN': {
    title: 'Cross-domain password form',
    description:
      'A password form posts credentials to a destination outside the submitted hostname.',
    severity: 'HIGH',
    weight: 28,
  },
  'TN-IFRAME-SUSPICIOUS': {
    title: 'Suspicious iframe reference',
    description: 'The document includes a cross-origin iframe reference.',
    severity: 'MEDIUM',
    weight: 8,
  },
  'TN-MIXED-CONTENT': {
    title: 'Mixed-content reference',
    description: 'An HTTPS document references an insecure HTTP resource.',
    severity: 'MEDIUM',
    weight: 10,
  },
  'TN-HEADERS-WEAK': {
    title: 'Weak security headers',
    description: 'Important browser security response headers are absent.',
    severity: 'LOW',
    weight: 5,
  },
  'TN-CONTENT-TYPE': {
    title: 'Unexpected content type',
    description: 'The server did not return a normal HTML document content type.',
    severity: 'MEDIUM',
    weight: 10,
  },
  'TN-REDIRECT-HOST-CHANGE': {
    title: 'Material redirect host change',
    description: 'The redirect chain leaves the submitted hostname.',
    severity: 'MEDIUM',
    weight: 8,
  },
};

/**
 * @param {keyof typeof RULES} ruleId
 * @param {Record<string, unknown> & { summary: string }} evidence
 * @param {string} [caveat]
 */
function finding(ruleId, evidence, caveat) {
  const rule = RULES[ruleId];
  return {
    ruleId,
    title: rule.title,
    description: `${rule.description}${caveat ? ` ${caveat}` : ''}`,
    severity: rule.severity,
    evidenceSummary: evidence.summary,
    evidence,
  };
}

/** @param {{ submittedUrl: string, observations: Record<string, any> }} input */
export function runDeterministicRules({ submittedUrl, observations }) {
  /** @type {Array<ReturnType<typeof finding>>} */
  const findings = [];
  let submitted;
  try {
    submitted = new URL(submittedUrl);
  } catch {
    return findings;
  }
  const hostname = submitted.hostname.toLowerCase();
  const baseEvidence = { submittedHostname: hostname, finalUrl: observations.finalUrl };

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) {
    findings.push(
      finding(
        'TN-URL-IP-HOST',
        { ...baseEvidence, summary: 'The hostname is an IP address.' },
        'This can be benign; it is only a weak indicator.',
      ),
    );
  }
  if (hostname.includes('xn--')) {
    findings.push(
      finding(
        'TN-URL-PUNYCODE',
        { ...baseEvidence, summary: 'The hostname uses punycode.' },
        'Legitimate internationalized domains may use this format.',
      ),
    );
  }
  if (submittedUrl.length > 120) {
    findings.push(
      finding(
        'TN-URL-LENGTH',
        { ...baseEvidence, urlLength: submittedUrl.length, summary: 'The URL is unusually long.' },
        'A long URL is not evidence of malicious intent.',
      ),
    );
  }
  const labels = hostname.split('.').filter(Boolean);
  if (labels.length > 5) {
    findings.push(
      finding(
        'TN-URL-SUBDOMAINS',
        {
          ...baseEvidence,
          labelCount: labels.length,
          summary: 'The hostname has excessive subdomain depth.',
        },
        'Legitimate nested domains can have this structure.',
      ),
    );
  }

  if (observations.passwordInputs > 0) {
    for (const action of observations.formActions.slice(0, 20)) {
      let actionUrl;
      try {
        actionUrl = new URL(action, observations.finalUrl);
      } catch {
        continue;
      }
      if (
        actionUrl.hostname &&
        actionUrl.hostname.toLowerCase() !== submitted.hostname.toLowerCase()
      ) {
        findings.push(
          finding(
            'TN-FORM-CROSS-DOMAIN',
            {
              ...baseEvidence,
              summary: 'A password form posts to a cross-domain action.',
              actionHost: actionUrl.hostname,
              passwordInputs: observations.passwordInputs,
            },
            'Credential theft risk depends on context and should be independently verified.',
          ),
        );
        break;
      }
    }
  }

  if (observations.iframeSources.length > 0) {
    const crossOrigin = observations.iframeSources
      .filter((/** @type {string} */ source) => {
        try {
          return new URL(source, observations.finalUrl).hostname !== hostname;
        } catch {
          return false;
        }
      })
      .slice(0, 20);
    if (crossOrigin.length > 0) {
      findings.push(
        finding(
          'TN-IFRAME-SUSPICIOUS',
          {
            ...baseEvidence,
            summary: 'The document includes cross-origin iframe references.',
            sources: crossOrigin,
          },
          'Legitimate embeds are possible.',
        ),
      );
    }
  }

  if (
    observations.externalLinks.some(
      (/** @type {string} */ link) =>
        /^https:\/\//i.test(observations.finalUrl) && /^http:\/\//i.test(link),
    )
  ) {
    findings.push(
      finding(
        'TN-MIXED-CONTENT',
        { ...baseEvidence, summary: 'An HTTPS document contains an HTTP reference.' },
        'This is a weak or context-dependent indicator.',
      ),
    );
  }

  const missingHeaders = Object.entries(observations.securityHeaders)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missingHeaders.length >= 3) {
    findings.push(
      finding(
        'TN-HEADERS-WEAK',
        {
          ...baseEvidence,
          summary: 'Multiple browser security headers are missing.',
          missingHeaders,
        },
        'Missing headers do not establish malicious intent.',
      ),
    );
  }

  if (!/(text\/html|application\/xhtml\+xml)/i.test(observations.contentType)) {
    findings.push(
      finding(
        'TN-CONTENT-TYPE',
        {
          ...baseEvidence,
          summary: 'The response is not identified as HTML.',
          contentType: observations.contentType,
        },
        'The final resource may be valid non-HTML content.',
      ),
    );
  }

  const hosts = observations.redirectChain
    .map((/** @type {{to:string}} */ redirect) => {
      try {
        return new URL(redirect.to).hostname.toLowerCase();
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  if (hosts.some((/** @type {string} */ host) => host !== hostname)) {
    findings.push(
      finding(
        'TN-REDIRECT-HOST-CHANGE',
        { ...baseEvidence, summary: 'The redirect chain changed hostname.', redirectHosts: hosts },
        'Legitimate redirects are possible.',
      ),
    );
  }

  return findings;
}

/** @param {any[] | undefined} findings */
export function calculateRiskAssessment(findings) {
  if (!Array.isArray(findings) || findings.length === 0) {
    return { riskScore: 0, confidence: 20, riskClass: 'INSUFFICIENT_DATA' };
  }

  const unique = [...new Map(findings.map((finding) => [finding.ruleId, finding])).values()];
  const score = Math.min(
    100,
    unique.reduce((total, finding) => {
      const rule = /** @type {keyof typeof RULES} */ (finding.ruleId);
      return total + (RULES[rule]?.weight || 0);
    }, 0),
  );
  const evidenceCount = unique.length;
  const strongCount = unique.filter((finding) =>
    ['HIGH', 'CRITICAL'].includes(finding.severity),
  ).length;
  const confidence = Math.min(100, evidenceCount * 12 + strongCount * 15);

  /** @type {'INSUFFICIENT_DATA'|'SAFE'|'LOW'|'SUSPICIOUS'|'HIGH'|'MALICIOUS'} */
  let riskClass;
  if (confidence < 20) riskClass = 'INSUFFICIENT_DATA';
  else if (score >= 70) riskClass = 'MALICIOUS';
  else if (score >= 45) riskClass = 'HIGH';
  else if (score >= 25) riskClass = 'SUSPICIOUS';
  else if (score >= 10) riskClass = 'LOW';
  else riskClass = 'SAFE';

  return { riskScore: score, confidence, riskClass };
}

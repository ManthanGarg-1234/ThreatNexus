import { describe, expect, it } from 'vitest';

import { isPublicIpAddress, validateUrl } from '../src/url-fetcher.js';
import { calculateRiskAssessment, runDeterministicRules } from '../src/detection.js';

describe('secure URL address policy', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '::1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '0:0:0:0:0:ffff:7f00:1',
    '2001::1',
    '2001:db8::1',
    '2002:7f00:1::',
    '3fff::1',
    '64:ff9b::a00:1',
  ])('blocks prohibited address %s', (address) => {
    expect(isPublicIpAddress(address)).toBe(false);
  });

  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('allows public address %s', (address) => {
    expect(isPublicIpAddress(address)).toBe(true);
  });

  it('allows only HTTP port 80 and HTTPS port 443', () => {
    expect(() => validateUrl('http://example.com')).not.toThrow();
    expect(() => validateUrl('https://example.com')).not.toThrow();
    expect(() => validateUrl('http://example.com:8080')).toThrow();
    expect(() => validateUrl('ftp://example.com')).toThrow();
  });

  it('rejects embedded credentials', () => {
    expect(() => validateUrl('https://user:pass@example.com')).toThrow();
  });

  it('handles bracketed IPv6 URL literals using the same address policy', () => {
    expect(() => validateUrl('https://[::1]')).toThrow('Destination address is prohibited.');
    expect(() => validateUrl('https://[2606:4700:4700::1111]')).not.toThrow();
    expect(() => validateUrl('https://[0:0:0:0:0:ffff:7f00:1]')).toThrow(
      'Destination address is prohibited.',
    );
    expect(() => validateUrl('https://[2001:db8::1]')).toThrow(
      'Destination address is prohibited.',
    );
  });
});

describe('deterministic detection and risk', () => {
  it('returns insufficient data when no observations produce findings', () => {
    expect(calculateRiskAssessment([])).toEqual({
      riskScore: 0,
      confidence: 20,
      riskClass: 'INSUFFICIENT_DATA',
    });
  });

  it('deduplicates rule findings before scoring', () => {
    const finding = {
      ruleId: 'TN-URL-LENGTH',
      title: 'test',
      description: 'test',
      severity: 'LOW',
    };
    expect(calculateRiskAssessment([finding, finding])).toEqual({
      riskScore: 4,
      confidence: 12,
      riskClass: 'INSUFFICIENT_DATA',
    });
  });

  it('detects cross-domain password forms without declaring a domain malicious by itself', () => {
    const findings = runDeterministicRules({
      submittedUrl: 'https://example.com/login',
      observations: {
        finalUrl: 'https://example.com/login',
        contentType: 'text/html',
        passwordInputs: 1,
        formActions: ['https://evil.example/submit'],
        iframeSources: [],
        externalLinks: [],
        redirectChain: [],
        securityHeaders: {},
      },
    });

    expect(findings.map((finding) => finding.ruleId)).toContain('TN-FORM-CROSS-DOMAIN');
  });

  it('classifies strong evidence separately from confidence', () => {
    const findings = [
      { ruleId: 'TN-FORM-CROSS-DOMAIN', severity: 'HIGH' },
      { ruleId: 'TN-CONTENT-TYPE', severity: 'MEDIUM' },
      { ruleId: 'TN-REDIRECT-HOST-CHANGE', severity: 'MEDIUM' },
    ];
    const assessment = calculateRiskAssessment(findings);
    expect(assessment.riskScore).toBeGreaterThanOrEqual(45);
    expect(assessment.confidence).toBeGreaterThan(20);
  });
});

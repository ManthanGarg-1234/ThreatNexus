import { describe, expect, it } from 'vitest';

import { scanSubmissionSchema } from '../src/scan.js';

describe('scanSubmissionSchema', () => {
  it('accepts a valid HTTPS URL', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'https://example.com/login',
      }).success,
    ).toBe(true);
  });

  it('accepts a valid HTTP URL', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'http://example.com',
      }).success,
    ).toBe(true);
  });

  it('trims surrounding whitespace', () => {
    const result = scanSubmissionSchema.safeParse({
      url: '  https://example.com  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.url).toBe('https://example.com');
    }
  });

  it('rejects an empty URL', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: '   ',
      }).success,
    ).toBe(false);
  });

  it('rejects malformed URLs', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'not-a-url',
      }).success,
    ).toBe(false);
  });

  it('rejects protocols other than HTTP and HTTPS', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'ftp://example.com/file',
      }).success,
    ).toBe(false);
  });

  it('rejects URLs containing embedded credentials', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'https://user:password@example.com',
      }).success,
    ).toBe(false);
  });

  it('rejects URLs containing invalid ports', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'https://example.com:99999/path',
      }).success,
    ).toBe(false);
  });

  it('normalizes scheme and hostname deterministically', () => {
    const result = scanSubmissionSchema.safeParse({
      url: 'HTTPS://Example.COM:443/a/../b?x=1#fragment',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.url).toBe('https://example.com/b?x=1');
    }
  });

  it('rejects URLs exceeding the maximum length', () => {
    const url = `https://example.com/${'a'.repeat(2048)}`;

    expect(scanSubmissionSchema.safeParse({ url }).success).toBe(false);
  });

  it('rejects unknown request properties', () => {
    expect(
      scanSubmissionSchema.safeParse({
        url: 'https://example.com',
        ownerId: 'untrusted-client-value',
      }).success,
    ).toBe(false);
  });

  it('does not accept a missing URL', () => {
    expect(scanSubmissionSchema.safeParse({}).success).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { paginationQuerySchema } from '../src/pagination.js';

describe('paginationQuerySchema', () => {
  it('accepts an empty pagination query', () => {
    expect(paginationQuerySchema.parse({})).toEqual({});
  });

  it('accepts a positive integer limit', () => {
    expect(paginationQuerySchema.parse({ limit: '25' })).toEqual({
      limit: 25,
    });
  });

  it('accepts a non-empty cursor', () => {
    expect(paginationQuerySchema.parse({ cursor: 'opaque-cursor-token' })).toEqual({
      cursor: 'opaque-cursor-token',
    });
  });

  it('accepts both limit and cursor', () => {
    expect(
      paginationQuerySchema.parse({
        limit: '10',
        cursor: 'opaque-cursor-token',
      }),
    ).toEqual({
      limit: 10,
      cursor: 'opaque-cursor-token',
    });
  });

  it('rejects a zero limit', () => {
    expect(paginationQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('rejects a negative limit', () => {
    expect(paginationQuerySchema.safeParse({ limit: '-5' }).success).toBe(false);
  });

  it('rejects a fractional limit', () => {
    expect(paginationQuerySchema.safeParse({ limit: '2.5' }).success).toBe(false);
  });

  it('rejects a non-numeric limit', () => {
    expect(paginationQuerySchema.safeParse({ limit: 'invalid' }).success).toBe(false);
  });

  it('rejects an empty cursor', () => {
    expect(paginationQuerySchema.safeParse({ cursor: '' }).success).toBe(false);
  });

  it('preserves cursor contents without transformation', () => {
    const cursor = '  opaque-token  ';

    expect(paginationQuerySchema.parse({ cursor }).cursor).toBe(cursor);
  });

  it('rejects hexadecimal limit notation', () => {
    expect(paginationQuerySchema.safeParse({ limit: '0x10' }).success).toBe(false);
  });

  it('rejects scientific notation', () => {
    expect(paginationQuerySchema.safeParse({ limit: '1e2' }).success).toBe(false);
  });

  it('rejects whitespace around the limit', () => {
    expect(paginationQuerySchema.safeParse({ limit: ' 10 ' }).success).toBe(false);
  });

  it('rejects unsafe integer values', () => {
    expect(paginationQuerySchema.safeParse({ limit: '9007199254740992' }).success).toBe(false);
  });

  it('rejects non-string limit values', () => {
    expect(paginationQuerySchema.safeParse({ limit: true }).success).toBe(false);
  });
});

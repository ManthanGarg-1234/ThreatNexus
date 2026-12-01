import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, login, listScans, resolveApiBaseUrl, submitScan } from './api';

afterEach(() => vi.restoreAllMocks());

describe('frontend API client', () => {
  it('uses a same-origin API path in production unless explicitly configured', () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe('/api/v1');
    expect(resolveApiBaseUrl('https://api.example.com/api/v1', true)).toBe(
      'https://api.example.com/api/v1',
    );
  });

  it('uses the local API in development when no base URL is configured', () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe('http://localhost:4000/api/v1');
  });

  it('submits login credentials and returns the bearer session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'A'.repeat(43), expiresAt: '2026-12-08T00:00:00.000Z' },
            meta: { requestId: 'request-1' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(login('person@example.com', 'password')).resolves.toMatchObject({
      accessToken: 'A'.repeat(43),
    });
  });

  it('maps login failures to a stable API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'The email or password is invalid.' },
            meta: { requestId: 'request-1' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(login('person@example.com', 'wrong')).rejects.toBeInstanceOf(ApiError);
  });

  it('submits a URL with bearer authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { scanId: '018e0000-0000-7000-8000-000000000002', status: 'PENDING' },
          meta: { requestId: 'request-1' },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await submitScan('https://example.com', 'B'.repeat(43));
    expect(fetchMock.mock.calls[0][1]?.headers).toBeInstanceOf(Headers);
  });

  it('requests bounded paginated scan history', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: {
              requestId: 'request-1',
              pagination: { limit: 20, hasMore: false, nextCursor: null, total: null },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const result = await listScans('B'.repeat(43), 20);
    expect(result.data).toEqual([]);
  });

  it('passes query cancellation through to the scan history request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: {
            requestId: 'request-1',
            pagination: { limit: 20, hasMore: false, nextCursor: null, total: null },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    await listScans('B'.repeat(43), 20, undefined, undefined, controller.signal);

    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
  });

  it('maps non-JSON service failures to a stable API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('upstream unavailable', {
          status: 502,
        }),
      ),
    );

    await expect(listScans('B'.repeat(43))).rejects.toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
    });
  });

  it('distinguishes network failures from API responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(login('person@example.com', 'password')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });
});

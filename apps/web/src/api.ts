import type { PaginatedResult, Scan } from './types';

const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
const API_BASE = resolveApiBaseUrl(configuredApiBase, import.meta.env.PROD);

interface Envelope<T> {
  success: boolean;
  data: T;
  error?: { code: string; message: string; details?: unknown[] };
  meta: { requestId: string };
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function resolveApiBaseUrl(configuredBase: string | undefined, production: boolean) {
  const normalizedBase = configuredBase?.trim();
  return normalizedBase || (production ? '/api/v1' : 'http://localhost:4000/api/v1');
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

async function request(path: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError('NETWORK_ERROR', 'The API could not be reached. Check your connection.');
  }
}

function notifyAuthorizationFailure(code: string) {
  if (code === 'UNAUTHENTICATED') {
    window.dispatchEvent(new CustomEvent('threatnexus:unauthorized'));
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await request(path, { ...options, headers });
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok || !body?.success) {
    const code = body?.error?.code ?? 'INTERNAL_SERVER_ERROR';
    notifyAuthorizationFailure(code);
    throw new ApiError(code, body?.error?.message ?? 'The request could not be completed.');
  }
  return body.data;
}

export async function login(email: string, password: string) {
  return apiRequest<{ accessToken: string; expiresAt: string }>('/identity/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(token: string) {
  return apiRequest<{ loggedOut: boolean }>('/identity/logout', { method: 'POST' }, token);
}

export async function submitScan(url: string, token: string) {
  return apiRequest<{ scanId: string; status: Scan['status'] }>(
    '/scans',
    { method: 'POST', body: JSON.stringify({ url }) },
    token,
  );
}

export async function listScans(
  token: string,
  limit = 20,
  cursor?: string,
  status?: Scan['status'],
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  if (status) params.set('status', status);
  return fetchPaginated<Scan>(`/scans?${params}`, token, signal);
}

async function fetchPaginated<T>(
  path: string,
  token: string,
  signal?: AbortSignal,
): Promise<PaginatedResult<T>> {
  const response = await request(path, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    signal,
  });
  const body = (await response.json().catch(() => null)) as
    | (PaginatedResult<T> & {
        success: boolean;
        error?: { code: string; message: string };
      })
    | null;
  if (!response.ok || !body?.success) {
    const code = body?.error?.code ?? 'INTERNAL_SERVER_ERROR';
    notifyAuthorizationFailure(code);
    throw new ApiError(code, body?.error?.message ?? 'The request could not be completed.');
  }
  return body;
}

export async function getScan(scanId: string, token: string, signal?: AbortSignal) {
  return apiRequest<Scan>(`/scans/${scanId}`, { signal }, token);
}

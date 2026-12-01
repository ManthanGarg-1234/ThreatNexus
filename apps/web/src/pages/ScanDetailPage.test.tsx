import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ScanDetailPage from './ScanDetailPage';
import { ApiError } from '../api';
import { AuthProvider } from '../auth/AuthContext';

const getScanMock = vi.hoisted(() => vi.fn());

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    getScan: getScanMock,
  };
});

function renderDetail(scan: Record<string, unknown> = {}, error?: Error) {
  if (error) getScanMock.mockRejectedValue(error);
  else getScanMock.mockResolvedValue(scan);
  sessionStorage.setItem('threatnexus.session', 'A'.repeat(43));
  sessionStorage.setItem('threatnexus.sessionExpiry', '2099-01-01T00:00:00.000Z');
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/scans/018e0000-0000-7000-8000-000000000002']}>
          <Routes>
            <Route path="/scans/:scanId" element={<ScanDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ScanDetailPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    getScanMock.mockReset();
  });

  it('shows processing honestly without an assessment', async () => {
    renderDetail({
      id: '018e0000-0000-7000-8000-000000000002',
      status: 'PROCESSING',
      submittedUrl: 'https://example.com',
      normalizedUrl: 'https://example.com',
      processingAt: '2026-12-01T00:00:00.000Z',
      completedAt: null,
      failureMessage: null,
      riskScore: null,
      confidence: null,
      riskClassification: null,
      finalUrl: null,
      findings: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:01.000Z',
    });
    expect(await screen.findByText('Assessment pending')).toBeInTheDocument();
  });

  it('renders no-findings as insufficient evidence rather than safe', async () => {
    renderDetail({
      id: '018e0000-0000-7000-8000-000000000002',
      status: 'COMPLETED',
      submittedUrl: 'https://example.com',
      normalizedUrl: 'https://example.com',
      processingAt: null,
      completedAt: '2026-12-01T00:01:00.000Z',
      failureMessage: null,
      riskScore: 0,
      confidence: 20,
      riskClassification: 'INSUFFICIENT_DATA',
      finalUrl: 'https://example.com',
      findings: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:01:00.000Z',
    });
    expect(await screen.findByText('No deterministic findings')).toBeInTheDocument();
    expect(screen.getByText(/not proof that the URL is safe/i)).toBeInTheDocument();
  });

  it('distinguishes API connection failures from unavailable scans', async () => {
    renderDetail({}, new ApiError('NETWORK_ERROR', 'The API could not be reached.'));

    expect(await screen.findByText(/Unable to connect to ThreatNexus/i)).toBeInTheDocument();
  });
});

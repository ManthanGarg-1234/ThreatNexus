import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { ApiError, listScans } from '../api';
import { useAuth } from '../auth/AuthContext';
import { ScanStatusBadge } from '../components/ScanStatus';
import type { ScanStatus } from '../types';

export default function ScanHistoryPage() {
  const { token } = useAuth();
  const [status, setStatus] = useState<ScanStatus | ''>('');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const cursor = cursorStack[cursorStack.length - 1];
  const query = useQuery({
    queryKey: ['scans', 'history', status, cursor],
    queryFn: ({ signal }) => listScans(token!, 20, cursor, status || undefined, signal),
  });

  function nextPage() {
    const next = query.data?.meta.pagination.nextCursor;
    if (next) setCursorStack((stack) => [...stack, next]);
  }

  function previousPage() {
    setCursorStack((stack) => stack.slice(0, -1));
  }

  return (
    <div>
      <div className="page-heading history-heading">
        <div>
          <span className="eyebrow">SCAN HISTORY</span>
          <h2>Previous assessments</h2>
        </div>
        <label>
          <span>Status filter</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as ScanStatus | '');
              setCursorStack([]);
            }}
          >
            <option value="">All statuses</option>
            <option value="PENDING">Submitted</option>
            <option value="QUEUED">Queued</option>
            <option value="PROCESSING">Processing</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>
      </div>

      {query.isLoading && (
        <div className="panel skeleton-table" aria-label="Loading scan history" />
      )}
      {query.isError && (
        <div className="error-state">
          <h3>Scan history unavailable</h3>
          <p>
            {query.error instanceof ApiError && query.error.code === 'NETWORK_ERROR'
              ? 'Unable to connect to ThreatNexus. Check your connection and retry.'
              : 'Unable to retrieve your scans.'}
          </p>
          <button className="secondary-button" onClick={() => query.refetch()}>
            Retry
          </button>
        </div>
      )}
      {!query.isLoading && !query.isError && query.data?.data.length === 0 && (
        <div className="empty-state panel">
          <h3>No matching scans</h3>
          <p>{status ? 'No scans have this status.' : 'Submit a URL to begin.'}</p>
          <Link className="secondary-button" to="/scans/new">
            Submit URL
          </Link>
        </div>
      )}
      {!query.isLoading && !query.isError && (query.data?.data.length ?? 0) > 0 && (
        <section className="panel table-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Submitted URL</th>
                  <th>Status</th>
                  <th>Risk</th>
                  <th>Submitted</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {query.data?.data.map((scan) => (
                  <tr key={scan.id}>
                    <td>
                      <Link className="url-link" to={`/scans/${scan.id}`}>
                        {scan.normalizedUrl}
                      </Link>
                    </td>
                    <td>
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td>{scan.riskClassification ?? '—'}</td>
                    <td className="mono">{formatDate(scan.createdAt)}</td>
                    <td className="mono">{scan.riskScore ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button
              className="secondary-button"
              onClick={previousPage}
              disabled={cursorStack.length === 0}
            >
              Previous
            </button>
            <button
              className="secondary-button"
              onClick={nextPage}
              disabled={!query.data?.meta.pagination.hasMore}
            >
              Next
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

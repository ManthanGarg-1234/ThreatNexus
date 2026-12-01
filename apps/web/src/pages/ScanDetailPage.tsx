import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, ShieldAlert } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import { ApiError, getScan } from '../api';
import { useAuth } from '../auth/AuthContext';
import { ScanStatusBadge } from '../components/ScanStatus';
import type { Finding } from '../types';

export default function ScanDetailPage() {
  const { scanId } = useParams();
  const { token } = useAuth();
  const query = useQuery({
    queryKey: ['scan', scanId],
    queryFn: ({ signal }) => getScan(scanId!, token!, signal),
    enabled: Boolean(scanId && token),
    refetchInterval: (query) => {
      const scan = query.state.data;
      return scan && ['PENDING', 'QUEUED', 'PROCESSING'].includes(scan.status) ? 5000 : false;
    },
  });

  if (query.isLoading)
    return (
      <div className="detail-loading panel" aria-label="Loading scan details">
        <div />
        <div />
        <div />
      </div>
    );
  if (query.isError)
    return (
      <div className="error-state">
        <h2>Scan unavailable</h2>
        <p>
          {query.error instanceof ApiError && query.error.code === 'NETWORK_ERROR'
            ? 'Unable to connect to ThreatNexus. Check your connection and retry.'
            : 'This scan could not be retrieved or is not accessible.'}
        </p>
        <button className="secondary-button" onClick={() => query.refetch()}>
          Retry
        </button>
      </div>
    );

  const scan = query.data!;
  const riskText = scan.riskClassification ?? 'Not assessed';
  const findings = scan.findings ?? [];

  return (
    <div className="detail-page">
      <Link className="back-link" to="/scans">
        <ArrowLeft size={16} />
        Back to scan history
      </Link>
      <div className="detail-heading">
        <div>
          <span className="eyebrow">SCAN INVESTIGATION</span>
          <h2>Assessment detail</h2>
        </div>
        <ScanStatusBadge status={scan.status} />
      </div>

      <section className="detail-grid">
        <article className="panel overview-panel">
          <h3>Scan overview</h3>
          <dl>
            <div>
              <dt>Submitted URL</dt>
              <dd className="mono break-anywhere">{scan.submittedUrl}</dd>
            </div>
            <div>
              <dt>Final URL</dt>
              <dd className="mono break-anywhere">{scan.finalUrl ?? 'No final URL recorded'}</dd>
            </div>
            <div>
              <dt>Scan ID</dt>
              <dd className="mono">{scan.id}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd className="mono">{formatDate(scan.createdAt)}</dd>
            </div>
            <div>
              <dt>Completed</dt>
              <dd className="mono">
                {scan.completedAt ? formatDate(scan.completedAt) : 'Not completed'}
              </dd>
            </div>
          </dl>
        </article>

        <article className="panel risk-panel">
          <h3>Risk assessment</h3>
          {scan.status !== 'COMPLETED' ? (
            <div className="assessment-pending">
              <Clock3 size={26} />
              <strong>
                {scan.status === 'FAILED' ? 'Assessment failed' : 'Assessment pending'}
              </strong>
              <p>
                {scan.status === 'FAILED'
                  ? (scan.failureMessage ?? 'The scan did not complete.')
                  : 'The secure analysis is still in progress.'}
              </p>
            </div>
          ) : (
            <div className="assessment-grid">
              <div className="score-ring" data-risk={riskText.toLowerCase()}>
                <strong>{scan.riskScore ?? 0}</strong>
                <span>/ 100</span>
              </div>
              <div>
                <span className={`risk-label risk-${riskText.toLowerCase().replace('_', '-')}`}>
                  {riskText.replace('_', ' ')}
                </span>
                <dl className="compact-dl">
                  <div>
                    <dt>Confidence</dt>
                    <dd>{scan.confidence ?? 0}%</dd>
                  </div>
                </dl>
              </div>
              <p className="confidence-note">
                Confidence indicates evidence strength, not the probability that the URL is
                malicious.
              </p>
            </div>
          )}
        </article>
      </section>

      {scan.status === 'COMPLETED' && (
        <section className="panel findings-panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">EVIDENCE</span>
              <h3>Findings</h3>
            </div>
            <span className="finding-count">
              {findings.length} finding{findings.length === 1 ? '' : 's'}
            </span>
          </div>
          {findings.length === 0 ? (
            <div className="empty-state findings-empty">
              <CheckCircle2 size={28} />
              <h3>No deterministic findings</h3>
              <p>
                No findings were produced by the available evidence. This is not proof that the URL
                is safe.
              </p>
            </div>
          ) : (
            <div className="findings-list">
              {findings.map((finding) => (
                <FindingCard key={finding.id} finding={finding} />
              ))}
            </div>
          )}
          {scan.riskClassification === 'INSUFFICIENT_DATA' && (
            <div className="alert warning" role="status">
              <AlertTriangle size={18} />
              Insufficient evidence: missing findings or weak observations must not be interpreted
              as a safe result.
            </div>
          )}
        </section>
      )}

      <section className="panel lifecycle-panel">
        <h3>Scan lifecycle</h3>
        <ol className="timeline">
          <TimelineItem label="Submitted" detail={formatDate(scan.createdAt)} complete />
          {scan.processingAt && (
            <TimelineItem label="Processing" detail={formatDate(scan.processingAt)} complete />
          )}
          {scan.completedAt ? (
            <TimelineItem label="Completed" detail={formatDate(scan.completedAt)} complete />
          ) : (
            <TimelineItem
              label={scan.status === 'FAILED' ? 'Failed' : 'Terminal state'}
              detail={
                scan.status === 'FAILED'
                  ? (scan.failureMessage ?? 'Analysis failed.')
                  : 'Waiting for processing'
              }
              complete={scan.status === 'FAILED'}
            />
          )}
        </ol>
      </section>
    </div>
  );
}

function FindingCard({ finding }: { finding: Finding }) {
  return (
    <article className="finding-card">
      <div className="finding-top">
        <span className={`severity-badge severity-${finding.severity.toLowerCase()}`}>
          {finding.severity}
        </span>
        <code>{finding.ruleId}</code>
      </div>
      <h4>{finding.title}</h4>
      <p>{finding.description}</p>
      <div className="evidence-summary">
        <span>Evidence summary</span>
        <p>{finding.evidenceSummary}</p>
      </div>
    </article>
  );
}

function TimelineItem({
  label,
  detail,
  complete,
}: {
  label: string;
  detail: string;
  complete: boolean;
}) {
  return (
    <li className={complete ? 'complete' : ''}>
      <span aria-hidden="true">{complete ? <ShieldAlert size={14} /> : null}</span>
      <div>
        <strong>{label}</strong>
        <small className="mono">{detail}</small>
      </div>
    </li>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

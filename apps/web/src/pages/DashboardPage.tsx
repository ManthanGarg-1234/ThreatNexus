import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Clock3, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

import { listScans } from '../api';
import { useAuth } from '../auth/AuthContext';
import { ScanStatusBadge } from '../components/ScanStatus';

export default function DashboardPage() {
  const { token } = useAuth();
  const query = useQuery({
    queryKey: ['scans', 'dashboard'],
    queryFn: () => listScans(token!, 20),
  });

  if (query.isLoading)
    return (
      <div className="skeleton-grid" aria-label="Loading dashboard">
        <div />
        <div />
        <div />
        <div />
      </div>
    );
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;

  const scans = query.data?.data ?? [];
  const completed = scans.filter((scan) => scan.status === 'COMPLETED').length;
  const pending = scans.filter((scan) =>
    ['PENDING', 'QUEUED', 'PROCESSING'].includes(scan.status),
  ).length;
  const highRisk = scans.filter((scan) =>
    ['HIGH', 'MALICIOUS'].includes(scan.riskClassification ?? ''),
  ).length;

  return (
    <div className="dashboard">
      <section className="welcome-panel">
        <div>
          <span className="eyebrow">INDIVIDUAL WORKSPACE</span>
          <h2>Detect the threat.</h2>
          <p>Submit a URL for secure static analysis and evidence-backed assessment.</p>
        </div>
        <Link className="primary-button" to="/scans/new">
          New URL scan
          <ArrowRight size={18} />
        </Link>
      </section>

      <section className="metric-grid" aria-label="Visible scan metrics">
        <Metric label="Scans loaded" value={scans.length} icon={<ScanMetricIcon />} />
        <Metric label="Completed" value={completed} icon={<CheckCircle2 size={20} />} />
        <Metric label="In progress" value={pending} icon={<Clock3 size={20} />} />
        <Metric label="High or malicious" value={highRisk} icon={<ShieldAlert size={20} />} />
      </section>

      <section className="panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">RECENT ACTIVITY</span>
            <h2>Recent scans</h2>
          </div>
          <Link to="/scans">View all</Link>
        </div>
        {scans.length === 0 ? (
          <div className="empty-state">
            <ShieldAlert size={28} />
            <h3>No scans yet</h3>
            <p>Submit a URL to begin your first assessment.</p>
            <Link className="secondary-button" to="/scans/new">
              Submit URL
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Submitted URL</th>
                  <th>Status</th>
                  <th>Risk</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {scans.slice(0, 8).map((scan) => (
                  <tr key={scan.id}>
                    <td>
                      <Link className="url-link" to={`/scans/${scan.id}`}>
                        {scan.normalizedUrl}
                      </Link>
                    </td>
                    <td>
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td>{scan.riskClassification ?? 'Pending assessment'}</td>
                    <td className="mono">{formatDate(scan.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <article className="metric-card">
      <div className="metric-icon">{icon}</div>
      <strong>{value}</strong>
      <span>{label}</span>
    </article>
  );
}

function ScanMetricIcon() {
  return <ActivityIcon />;
}

function ActivityIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="error-state">
      <h2>Dashboard unavailable</h2>
      <p>Scans could not be retrieved. Your authentication state has not been changed.</p>
      <button className="secondary-button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

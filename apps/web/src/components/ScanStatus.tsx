import type { ScanStatus } from '../types';

const labels: Record<ScanStatus, string> = {
  PENDING: 'Submitted',
  QUEUED: 'Queued',
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
};

export function ScanStatusBadge({ status }: { status: ScanStatus }) {
  return (
    <span className={`status-badge status-${status.toLowerCase()}`}>
      <i aria-hidden="true" />
      {labels[status]}
    </span>
  );
}

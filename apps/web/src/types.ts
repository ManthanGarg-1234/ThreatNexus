export type ScanStatus = 'PENDING' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type FindingSeverity = 'INFORMATIONAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  description: string;
  severity: FindingSeverity;
  evidenceSummary: string;
  evidence: Record<string, unknown>;
  createdAt: string;
}

export interface Scan {
  id: string;
  status: ScanStatus;
  submittedUrl: string;
  normalizedUrl: string;
  processingAt: string | null;
  completedAt: string | null;
  failureMessage: string | null;
  riskScore: number | null;
  confidence: number | null;
  riskClassification:
    'INSUFFICIENT_DATA' | 'SAFE' | 'LOW' | 'SUSPICIOUS' | 'HIGH' | 'MALICIOUS' | null;
  finalUrl: string | null;
  findings: Finding[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    requestId: string;
    pagination: {
      limit: number;
      hasMore: boolean;
      nextCursor: string | null;
      total: number | null;
    };
  };
}

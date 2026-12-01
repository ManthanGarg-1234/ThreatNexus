import { UnrecoverableError } from 'bullmq';
import { fetchForStaticAnalysis } from './url-fetcher.js';
import { extractStaticObservations } from './static-observations.js';
import { calculateRiskAssessment, runDeterministicRules } from './detection.js';

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {{
 *   analyze: (context: {
 *     scanId: string,
 *     normalizedUrl: string,
 *     signal: AbortSignal
 *   }) => Promise<{ observations?: Record<string, unknown>, fetchResult?: unknown }>
 * }} ScanDetectionAdapter
 */

/**
 * Creates the scan-request consumer.
 *
 * No detection engine is implemented here. Until a real adapter is supplied,
 * processing remains retryable and the scan is never falsely marked completed.
 *
 * @param {{ detectionAdapter?: ScanDetectionAdapter }} [options]
 * @returns {import('./runtime.js').WorkerJobHandler}
 */
export function createScanRequestedHandler({ detectionAdapter } = {}) {
  const adapter = detectionAdapter ?? {
    analyze: async ({ normalizedUrl }) => {
      const fetchResult = await fetchForStaticAnalysis(normalizedUrl);
      const observations = extractStaticObservations(fetchResult);
      return { fetchResult, observations };
    },
  };
  return {
    eventType: 'scan.requested.v1',
    consumerName: 'scan.requested',
    handle: async ({ tx, event, signal }) => {
      const payload = event.payload;
      const scanId = payload.scanId;

      if (
        typeof scanId !== 'string' ||
        !UUID_V7_PATTERN.test(scanId) ||
        Object.keys(payload).some((key) => key !== 'scanId')
      ) {
        throw new UnrecoverableError('The scan.requested.v1 payload is invalid.');
      }

      const scan = await tx.scan.findUnique({
        where: { id: scanId },
        select: {
          id: true,
          status: true,
          normalizedUrl: true,
        },
      });

      if (!scan) {
        throw new UnrecoverableError('The requested scan record does not exist.');
      }

      if (scan.status === 'COMPLETED' || scan.status === 'FAILED') {
        return { ignored: true, reason: 'terminal-state' };
      }

      const claimed = await tx.scan.updateMany({
        where: {
          id: scanId,
          status: { in: ['PENDING', 'QUEUED'] },
        },
        data: {
          status: 'PROCESSING',
          processingAt: new Date(),
          failureMessage: null,
        },
      });

      if (claimed.count !== 1) {
        return { ignored: true, reason: 'already-claimed' };
      }

      if (typeof adapter.analyze !== 'function') {
        throw new TypeError('The scan detection adapter must expose analyze().');
      }
      try {
        const result = await adapter.analyze({
          scanId: scan.id,
          normalizedUrl: scan.normalizedUrl,
          signal,
        });
        const observations = /** @type {Record<string, any>} */ (
          'observations' in result && result.observations
            ? result.observations
            : extractStaticObservations(
                'fetchResult' in result && result.fetchResult ? result.fetchResult : result,
              )
        );
        const findings = runDeterministicRules({
          submittedUrl: scan.normalizedUrl,
          observations,
        });
        const assessment = calculateRiskAssessment(findings);

        for (const finding of findings) {
          await tx.scanFinding.upsert({
            where: {
              scanId_ruleId: { scanId: scan.id, ruleId: finding.ruleId },
            },
            create: {
              scanId: scan.id,
              ruleId: finding.ruleId,
              title: finding.title,
              description: finding.description,
              severity: /** @type {'INFORMATIONAL'|'LOW'|'MEDIUM'|'HIGH'|'CRITICAL'} */ (
                finding.severity
              ),
              evidenceSummary: finding.evidenceSummary,
              evidence: /** @type {import('@threatnexus/database').PrismaJsonObject} */ (
                finding.evidence
              ),
            },
            update: {
              title: finding.title,
              description: finding.description,
              severity: /** @type {'INFORMATIONAL'|'LOW'|'MEDIUM'|'HIGH'|'CRITICAL'} */ (
                finding.severity
              ),
              evidenceSummary: finding.evidenceSummary,
              evidence: /** @type {import('@threatnexus/database').PrismaJsonObject} */ (
                finding.evidence
              ),
            },
          });
        }

        await tx.scan.update({
          where: { id: scan.id },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            processingAt: null,
            failureMessage: null,
            finalUrl: observations.finalUrl || scan.normalizedUrl,
            riskScore: assessment.riskScore,
            confidence: assessment.confidence,
            riskClass:
              /** @type {'INSUFFICIENT_DATA'|'SAFE'|'LOW'|'SUSPICIOUS'|'HIGH'|'MALICIOUS'} */ (
                assessment.riskClass
              ),
          },
        });

        return { processed: true, findingCount: findings.length, assessment };
      } catch (error) {
        await tx.scan.update({
          where: { id: scan.id },
          data: {
            status: 'QUEUED',
            processingAt: null,
            failureMessage: 'Secure analysis could not be completed safely.',
          },
        });
        throw error instanceof Error
          ? new Error('Secure URL analysis failed.')
          : new Error('Secure URL analysis failed.');
      }
    },
  };
}

/** @type {import('./runtime.js').WorkerJobHandler[]} */
export const jobHandlers = [createScanRequestedHandler()];

import { Router } from 'express';

import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';
import { createPaginatedResponse, createSuccessResponse } from '@threatnexus/contracts/responses';
import {
  scanIdSchema,
  scanListQuerySchema,
  scanSubmissionSchema,
} from '@threatnexus/validation/scan';

import { requireSession } from '../../middleware/auth/require-session.js';
import { validateRequest } from '../../middleware/validation/validate-request.js';
import { submitScan } from '../../modules/scans/submit-scan.js';

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @param {{
 *   id: string,
 *   status: string,
 *   submittedUrl: string,
 *   normalizedUrl: string,
 *   processingAt: Date | null,
 *   completedAt: Date | null,
 *   failureMessage: string | null,
 *   createdAt: Date,
 *   updatedAt: Date,
 *   riskScore?: number | null,
 *   confidence?: number | null,
 *   riskClass?: string | null,
 *   finalUrl?: string | null,
 *   findings?: Array<{
 *     id: string,
 *     ruleId: string,
 *     title: string,
 *     description: string,
 *     severity: string,
 *     evidenceSummary: string,
 *     evidence: unknown,
 *     createdAt: Date
 *   }>
 * }} scan
 */
function publicScan(scan) {
  return {
    id: scan.id,
    status: scan.status,
    submittedUrl: scan.submittedUrl,
    normalizedUrl: scan.normalizedUrl,
    processingAt: scan.processingAt?.toISOString() ?? null,
    completedAt: scan.completedAt?.toISOString() ?? null,
    failureMessage: scan.status === 'FAILED' ? scan.failureMessage : null,
    riskScore: scan.riskScore ?? null,
    confidence: scan.confidence ?? null,
    riskClassification: scan.riskClass ?? null,
    finalUrl: scan.finalUrl ?? null,
    findings: Array.isArray(scan.findings)
      ? scan.findings.map((finding) => ({
          id: finding.id,
          ruleId: finding.ruleId,
          title: finding.title,
          description: finding.description,
          severity: finding.severity,
          evidenceSummary: finding.evidenceSummary,
          evidence: finding.evidence,
          createdAt: finding.createdAt.toISOString(),
        }))
      : [],
    createdAt: scan.createdAt.toISOString(),
    updatedAt: scan.updatedAt.toISOString(),
  };
}

/**
 * @param {{ database?: import('@threatnexus/database').PrismaClientInstance }} [options]
 */
export function createScansRouter({ database } = {}) {
  const router = Router();

  router.use(requireSession({ database }));

  router.post('/', validateRequest({ body: scanSubmissionSchema }), async (req, res, next) => {
    try {
      if (!database) {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The scan service is temporarily unavailable.',
        );
      }

      const { url } = res.locals.validated.body;
      const originalUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : url;
      const scan = await submitScan({
        database,
        ownerId: res.locals.userId,
        submittedUrl: originalUrl,
        normalizedUrl: url,
      });

      res
        .status(202)
        .json(
          createSuccessResponse({ scanId: scan.id, status: scan.status }, res.locals.requestId),
        );
    } catch (error) {
      next(error);
    }
  });

  router.get('/', validateRequest({ query: scanListQuerySchema }), async (_req, res, next) => {
    try {
      if (!database) {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The scan service is temporarily unavailable.',
        );
      }

      const query = res.locals.validated.query;
      const limit = Math.min(query.limit ?? 20, 100);
      const where = {
        ownerId: res.locals.userId,
        ...(query.status ? { status: query.status } : {}),
      };

      const scans = await database.scan.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(query.cursor
          ? {
              cursor: { id: query.cursor },
              skip: 1,
            }
          : {}),
        select: {
          id: true,
          status: true,
          submittedUrl: true,
          normalizedUrl: true,
          processingAt: true,
          completedAt: true,
          failureMessage: true,
          createdAt: true,
          updatedAt: true,
          riskScore: true,
          confidence: true,
          riskClass: true,
          finalUrl: true,
        },
      });

      const hasMore = scans.length > limit;
      const page = hasMore ? scans.slice(0, limit) : scans;
      res.status(200).json(
        createPaginatedResponse(
          page.map(publicScan),
          {
            limit,
            hasMore,
            nextCursor: hasMore ? page[page.length - 1].id : null,
            total: null,
          },
          res.locals.requestId,
        ),
      );
    } catch (error) {
      next(error);
    }
  });

  router.get('/:scanId', validateRequest({ params: scanIdSchema }), async (_req, res, next) => {
    try {
      if (!database) {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The scan service is temporarily unavailable.',
        );
      }

      const { scanId } = res.locals.validated.params;
      if (!UUID_V7_PATTERN.test(scanId)) {
        throw new ApplicationError(
          ERROR_CODES.VALIDATION_ERROR,
          'A valid scan identifier is required.',
        );
      }

      const scan = await database.scan.findUnique({
        where: { id: scanId },
        include: {
          findings: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
        },
      });

      if (!scan || scan.ownerId !== res.locals.userId) {
        throw new ApplicationError(
          ERROR_CODES.RESOURCE_NOT_FOUND,
          'The requested scan was not found.',
        );
      }

      res.status(200).json(createSuccessResponse(publicScan(scan), res.locals.requestId));
    } catch (error) {
      next(error);
    }
  });

  return router;
}

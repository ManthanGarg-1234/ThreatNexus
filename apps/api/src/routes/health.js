import { Router } from 'express';

const router = Router();

/**
 * Liveness probe.
 * Indicates whether the API process is responding.
 */
router.get('/live', (_req, res) => {
  res.status(200).json({
    status: 'alive',
  });
});

/**
 * Readiness probe.
 * Dependency checks will be added with database and Redis integration.
 */
router.get('/ready', (_req, res) => {
  res.status(200).json({
    status: 'ready',
    checks: {
      application: 'healthy',
    },
  });
});

export default router;

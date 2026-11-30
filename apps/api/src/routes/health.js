import { Router } from 'express';

/**
 * Creates health routes with an injectable database connectivity check.
 *
 * @param {{ checkDatabase?: () => Promise<boolean> }} [options]
 */
export function createHealthRouter({ checkDatabase = async () => false } = {}) {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.status(200).json({
      status: 'alive',
    });
  });

  router.get('/ready', async (_req, res) => {
    try {
      const databaseHealthy = await checkDatabase();

      if (!databaseHealthy) {
        return res.status(503).json({
          status: 'not_ready',
          checks: {
            application: 'healthy',
            database: 'unhealthy',
          },
        });
      }

      return res.status(200).json({
        status: 'ready',
        checks: {
          application: 'healthy',
          database: 'healthy',
        },
      });
    } catch {
      return res.status(503).json({
        status: 'not_ready',
        checks: {
          application: 'healthy',
          database: 'unhealthy',
        },
      });
    }
  });

  return router;
}

export default createHealthRouter();

import { Router } from 'express';

/**
 * Creates health routes with injectable infrastructure checks.
 *
 * @param {{
 *   checkDatabase?: () => Promise<boolean>,
 *   checkRedis?: () => Promise<boolean>
 * }} [options]
 */
export function createHealthRouter({
  checkDatabase = async () => false,
  checkRedis = async () => false,
} = {}) {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.status(200).json({
      status: 'alive',
    });
  });

  router.get('/ready', async (_req, res) => {
    const [databaseResult, redisResult] = await Promise.allSettled([checkDatabase(), checkRedis()]);

    const databaseHealthy = databaseResult.status === 'fulfilled' && databaseResult.value === true;

    const redisHealthy = redisResult.status === 'fulfilled' && redisResult.value === true;

    const checks = {
      application: 'healthy',
      database: databaseHealthy ? 'healthy' : 'unhealthy',
      redis: redisHealthy ? 'healthy' : 'unhealthy',
    };

    if (!databaseHealthy || !redisHealthy) {
      return res.status(503).json({
        status: 'not_ready',
        checks,
      });
    }

    return res.status(200).json({
      status: 'ready',
      checks,
    });
  });

  return router;
}

export default createHealthRouter();

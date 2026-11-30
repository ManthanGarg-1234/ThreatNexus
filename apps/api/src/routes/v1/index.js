import { Router } from 'express';
import { createSuccessResponse } from '@threatnexus/contracts/responses';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json(
    createSuccessResponse(
      {
        version: 'v1',
        status: 'available',
      },
      res.locals.requestId,
    ),
  );
});

export default router;

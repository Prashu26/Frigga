import { Router } from 'express';
import * as monitorController from '../controllers/monitor.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createMonitorSchema,
  updateMonitorSchema,
  monitorIdParamSchema,
  listMonitorsQuerySchema,
  analyticsQuerySchema,
  logsQuerySchema,
} from '../utils/validators.js';

const router = Router();

router.use(authMiddleware);

router.get('/summary', monitorController.summary);
router.post('/', validate({ body: createMonitorSchema }), monitorController.create);
router.get('/', validate({ query: listMonitorsQuerySchema }), monitorController.list);
router.get('/:id', validate({ params: monitorIdParamSchema }), monitorController.getOne);
router.put('/:id', validate({ params: monitorIdParamSchema, body: updateMonitorSchema }), monitorController.update);
router.delete('/:id', validate({ params: monitorIdParamSchema }), monitorController.remove);
router.post('/:id/pause', validate({ params: monitorIdParamSchema }), monitorController.pause);
router.post('/:id/resume', validate({ params: monitorIdParamSchema }), monitorController.resume);
router.post('/:id/check-now', validate({ params: monitorIdParamSchema }), monitorController.checkNow);
router.get('/:id/logs', validate({ params: monitorIdParamSchema, query: logsQuerySchema }), monitorController.logs);
router.get('/:id/analytics', validate({ params: monitorIdParamSchema, query: analyticsQuerySchema }), monitorController.analytics);

export default router;

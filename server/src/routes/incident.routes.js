import { Router } from 'express';
import * as incidentController from '../controllers/incident.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { listIncidentsQuerySchema } from '../utils/validators.js';

const router = Router();

router.use(authMiddleware);
router.get('/', validate({ query: listIncidentsQuerySchema }), incidentController.list);

export default router;

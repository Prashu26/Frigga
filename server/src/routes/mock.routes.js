import { Router } from 'express';
import * as mockController from '../controllers/mock.controller.js';

const router = Router();

router.get('/healthy', mockController.healthy);
router.get('/slow', mockController.slow);
router.get('/down', mockController.down);
router.get('/flaky', mockController.flaky);

export default router;

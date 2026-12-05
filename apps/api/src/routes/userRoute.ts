import { Router } from 'express';
import {
  handleGetWorkers,
  handleInviteWorker,
  handleListInvites,
  handleRevokeInvite,
  handleDeactivateWorker,
} from '../controllers/userController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('SUPERVISOR'));

router.get('/workers', handleGetWorkers);
router.post('/workers/invite', handleInviteWorker);
router.get('/workers/invites', handleListInvites);
router.delete('/workers/invites/:id', handleRevokeInvite);
router.patch('/workers/:id/deactivate', handleDeactivateWorker);

export default router;

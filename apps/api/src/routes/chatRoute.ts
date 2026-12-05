import { Router } from 'express';
import { handleGetMyChatHistory, handleAskCopilot } from '../controllers/chatController.js';
import { requireAuth } from '../middlewares/auth.js';
import { aiRateLimiter } from '../middlewares/loginRateLimiter.js';

const router = Router();

router.use(requireAuth);

router.post('/ask', aiRateLimiter, handleAskCopilot);
router.get('/history', handleGetMyChatHistory);

export default router;

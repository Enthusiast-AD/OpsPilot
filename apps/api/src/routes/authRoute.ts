import { Router } from 'express';
import {
  handleSignUp,
  handleLogin,
  handleRefresh,
  handleLogout,
  handleLogoutAll,
  handleGetMe,
  handleAcceptInvite,
  handleForgotPassword,
  handleResetPassword,
} from '../controllers/authController.js';
import { authRateLimiter } from '../middlewares/loginRateLimiter.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.post('/signup', authRateLimiter, handleSignUp);
router.post('/login', authRateLimiter, handleLogin);
router.post('/refresh', authRateLimiter, handleRefresh);
router.post('/logout', handleLogout);
router.post('/logout-all', requireAuth, handleLogoutAll);
router.get('/me', requireAuth, handleGetMe);
router.post('/accept-invite', authRateLimiter, handleAcceptInvite);
router.post('/forgot-password', authRateLimiter, handleForgotPassword);
router.post('/reset-password', authRateLimiter, handleResetPassword);

export default router;

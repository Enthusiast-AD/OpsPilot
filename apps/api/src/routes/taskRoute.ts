import { Router } from 'express';
import {
  handleCreateTask,
  handleGetTasks,
  handleUpdateChecklistItem,
  handleGetTaskById,
  handleUpdateTask,
  handleDeleteTask,
  handleEscalateTask,
} from '../controllers/taskController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import {
  handleGenerateUploadRequest,
  handleConfirmUpload,
  handleGetTaskAttachments,
  handleGetAttachmentDownloadUrl,
  handleDeleteAttachment,
} from '../controllers/attachmentController.js';

const router = Router();

router.use(requireAuth);

// Static/prefixed sub-routes registered before parameterized /:taskId routes
router.get('/attachments/:id/url', handleGetAttachmentDownloadUrl);
router.delete('/attachments/:id', requireRole('SUPERVISOR'), handleDeleteAttachment);
router.patch('/checklist/:id', handleUpdateChecklistItem);

// Both workers and supervisors can fetch tasks, scoped by role
router.get('/', handleGetTasks);
router.get('/:taskId', handleGetTaskById);

router.post('/:taskId/escalate', handleEscalateTask);

// Attachment management routes scoped to a task
router.post('/:taskId/attachments/presign', handleGenerateUploadRequest);
router.post('/:taskId/attachments/confirm', handleConfirmUpload);
router.get('/:taskId/attachments', handleGetTaskAttachments);

// Only supervisors can create, update, or delete tasks
router.post('/', requireRole('SUPERVISOR'), handleCreateTask);
router.patch('/:taskId', requireRole('SUPERVISOR'), handleUpdateTask);
router.delete('/:taskId', requireRole('SUPERVISOR'), handleDeleteTask);

export default router;

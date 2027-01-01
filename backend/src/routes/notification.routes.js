import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  listNotificationsSchema,
  notificationIdParamSchema,
} from '../validators/notification.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged);

// Static paths declared before /:id
router.get('/unread-count', notificationController.getUnreadCount);
router.patch('/read-all', notificationController.markAllRead);

router.get('/', validateRequest(listNotificationsSchema), notificationController.listNotifications);
router.patch('/:id/read', validateRequest(notificationIdParamSchema), notificationController.markRead);
router.delete('/:id', validateRequest(notificationIdParamSchema), notificationController.deleteNotification);

export default router;

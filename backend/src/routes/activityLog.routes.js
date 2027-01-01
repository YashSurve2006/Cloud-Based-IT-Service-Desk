import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as activityLogController from '../controllers/activityLog.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { listActivityLogsSchema } from '../validators/activityLog.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged, authorizeRoles(ROLES.ADMIN));
router.get('/', validateRequest(listActivityLogsSchema), activityLogController.listActivityLogs);

export default router;

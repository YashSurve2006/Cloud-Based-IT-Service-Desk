import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as settingsController from '../controllers/settings.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { updateSettingsSchema } from '../validators/settings.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged, authorizeRoles(ROLES.ADMIN));
router.get('/', settingsController.listSettings);
router.patch('/', validateRequest(updateSettingsSchema), settingsController.updateSettings);

export default router;

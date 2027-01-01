import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as directoryController from '../controllers/directory.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { passwordResetLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  accountStatusSchema,
  accountUnlockSchema,
  listEmployeesSchema,
  listPasswordAuditSchema,
  passwordResetSchema,
  providerParamSchema,
  updateIntegrationSchema,
  upsertDirectoryProfileSchema,
  userIdParamSchema,
} from '../validators/directory.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged);

// Static paths first
router.get(
  '/employees',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(listEmployeesSchema),
  directoryController.listEmployees
);
router.get(
  '/employees/:userId',
  validateRequest(userIdParamSchema),
  directoryController.getEmployeeProfile
);
router.put(
  '/employees/:userId',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(upsertDirectoryProfileSchema),
  directoryController.updateEmployeeDirectoryProfile
);

// Authorized AD Password Reset & Account Unlock (Admin + permitted Technician)
router.post(
  '/employees/:userId/password-reset',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  passwordResetLimiter,
  validateRequest(passwordResetSchema),
  directoryController.resetPassword
);
router.post(
  '/employees/:userId/account-unlock',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  passwordResetLimiter,
  validateRequest(accountUnlockSchema),
  directoryController.unlockAccount
);
router.post(
  '/employees/:userId/account-status',
  authorizeRoles(ROLES.ADMIN),
  passwordResetLimiter,
  validateRequest(accountStatusSchema),
  directoryController.setAccountStatus
);

// Directory Integrations & Audit
router.get(
  '/integrations',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  directoryController.listIntegrations
);
router.patch(
  '/integrations/:provider',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(updateIntegrationSchema),
  directoryController.updateIntegration
);
router.post(
  '/integrations/:provider/sync',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(providerParamSchema),
  directoryController.triggerSync
);
router.get(
  '/password-resets',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(listPasswordAuditSchema),
  directoryController.listPasswordResetAudit
);

export default router;

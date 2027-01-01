import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as dashboardController from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  adminDashboardQuerySchema,
  technicianDashboardQuerySchema,
} from '../validators/dashboard.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged);

router.get(
  '/admin',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(adminDashboardQuerySchema),
  dashboardController.getAdminDashboard
);
router.get(
  '/technician',
  authorizeRoles(ROLES.TECHNICIAN),
  validateRequest(technicianDashboardQuerySchema),
  dashboardController.getTechnicianDashboard
);
router.get(
  '/employee',
  authorizeRoles(ROLES.EMPLOYEE),
  dashboardController.getEmployeeDashboard
);

export default router;

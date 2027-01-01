import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as softwareController from '../controllers/software.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  assignSoftwareSchema,
  createSoftwareSchema,
  listSoftwareAssignmentsSchema,
  listSoftwareSchema,
  revokeSoftwareSchema,
  softwareIdParamSchema,
  updateSoftwareSchema,
} from '../validators/software.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged);

// Static paths before /:id
router.get('/my', softwareController.listMySoftware);
router.get(
  '/assignments',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(listSoftwareAssignmentsSchema),
  softwareController.listAssignments
);
router.post(
  '/assignments/:assignmentId/revoke',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(revokeSoftwareSchema),
  softwareController.revokeSoftware
);

router.get(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(listSoftwareSchema),
  softwareController.listProducts
);
router.get(
  '/:id',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(softwareIdParamSchema),
  softwareController.getProduct
);
router.post(
  '/',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(createSoftwareSchema),
  softwareController.createProduct
);
router.patch(
  '/:id',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(updateSoftwareSchema),
  softwareController.updateProduct
);
router.post(
  '/:id/assignments',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(assignSoftwareSchema),
  softwareController.assignSoftware
);

export default router;

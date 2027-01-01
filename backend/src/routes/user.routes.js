import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { listTicketsSchema } from '../validators/ticket.validator.js';
import {
  createUserSchema,
  listUsersSchema,
  resetUserPasswordSchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '../validators/user.validator.js';

const router = Router();

// Default-deny: all /users endpoints require authenticated user with updated password
router.use(authenticate, requirePasswordChanged);

// Active technician lookup for ticket assignment dropdowns (ADMIN & TECHNICIAN)
router.get(
  '/technicians',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  userController.listTechnicians
);

// Per-user ticket history (ADMIN, or own user ID checked in service)
router.get(
  '/:id/tickets',
  validateRequest({ params: userIdParamSchema.params, query: listTicketsSchema.query }),
  userController.listUserTickets
);

// Administrative user management (ADMIN only)
router.get('/', authorizeRoles(ROLES.ADMIN), validateRequest(listUsersSchema), userController.listUsers);
router.get('/:id', authorizeRoles(ROLES.ADMIN), validateRequest(userIdParamSchema), userController.getUserById);
router.post('/', authorizeRoles(ROLES.ADMIN), validateRequest(createUserSchema), userController.createUser);
router.patch('/:id', authorizeRoles(ROLES.ADMIN), validateRequest(updateUserSchema), userController.updateUser);
router.patch(
  '/:id/status',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(updateUserStatusSchema),
  userController.updateUserStatus
);
router.post(
  '/:id/reset-password',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(resetUserPasswordSchema),
  userController.resetUserPassword
);

export default router;

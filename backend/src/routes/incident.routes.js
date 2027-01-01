import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as incidentController from '../controllers/incident.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  addIncidentNoteSchema,
  assignIncidentSchema,
  createIncidentSchema,
  incidentIdParamSchema,
  listIncidentsSchema,
  replaceIncidentAssetsSchema,
  transitionIncidentStatusSchema,
  updateIncidentSchema,
} from '../validators/incident.validator.js';

const router = Router();

// Strictly forbidden for EMPLOYEE role
router.use(authenticate, requirePasswordChanged, authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN));

router.get('/', validateRequest(listIncidentsSchema), incidentController.listIncidents);
router.post(
  '/',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(createIncidentSchema),
  incidentController.createIncident
);
router.get('/:id', validateRequest(incidentIdParamSchema), incidentController.getIncidentById);
router.patch('/:id', validateRequest(updateIncidentSchema), incidentController.updateIncident);
router.post(
  '/:id/assign',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(assignIncidentSchema),
  incidentController.assignIncident
);
router.post(
  '/:id/status',
  validateRequest(transitionIncidentStatusSchema),
  incidentController.transitionStatus
);
router.put(
  '/:id/assets',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(replaceIncidentAssetsSchema),
  incidentController.replaceAssets
);
router.post('/:id/notes', validateRequest(addIncidentNoteSchema), incidentController.addNote);
router.get('/:id/history', validateRequest(incidentIdParamSchema), incidentController.listHistory);

export default router;

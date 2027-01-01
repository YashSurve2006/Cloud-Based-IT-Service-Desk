import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { validateRequest } from '../middleware/validateRequest.js';
import * as m365Service from '../services/m365.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();
router.use(authenticate, requirePasswordChanged);

function ctx(req) {
  return { ipAddress: req.ip || null, userAgent: req.headers['user-agent'] || null };
}

router.get(
  '/licenses',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  asyncHandler(async (_req, res) => {
    sendSuccess(res, 200, await m365Service.listLicenses());
  })
);

router.get(
  '/assignments',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  asyncHandler(async (req, res) => {
    const { assignments, meta } = await m365Service.listAssignments({ query: req.query });
    sendSuccess(res, 200, { assignments }, meta);
  })
);

router.patch(
  '/licenses/:id',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(m365Service.updateCatalogSchema),
  asyncHandler(async (req, res) => {
    sendSuccess(res, 200, await m365Service.updateCatalog({ id: req.params.id, payload: req.body, actor: req.user, ...ctx(req) }));
  })
);

router.post(
  '/licenses/:id/assign',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(m365Service.assignM365Schema),
  asyncHandler(async (req, res) => {
    sendSuccess(res, 201, await m365Service.assignLicense({ catalogId: req.params.id, payload: req.body, actor: req.user, ...ctx(req) }));
  })
);

router.post(
  '/assignments/:assignmentId/revoke',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(m365Service.revokeM365Schema),
  asyncHandler(async (req, res) => {
    sendSuccess(res, 200, await m365Service.revokeLicense({ assignmentId: req.params.assignmentId, notes: req.body.notes, actor: req.user, ...ctx(req) }));
  })
);

export default router;

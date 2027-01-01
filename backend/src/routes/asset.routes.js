import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as assetController from '../controllers/asset.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { passwordResetLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  assetIdParamSchema,
  assignAssetSchema,
  createAssetSchema,
  hardwareSpecsSchema,
  lapsActionSchema,
  listAssetsSchema,
  maintenanceSchema,
  myAssetsSchema,
  networkInfoSchema,
  osInfoSchema,
  returnAssetSchema,
  securityInfoSchema,
  transferAssetSchema,
  updateAssetSchema,
} from '../validators/asset.validator.js';

const router = Router();

router.use(authenticate, requirePasswordChanged);

// Static paths MUST be declared before /:id
router.get('/my', validateRequest(myAssetsSchema), assetController.listMyAssets);
router.get('/summary', authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN), assetController.getAssetSummary);

router.get(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(listAssetsSchema),
  assetController.listAssets
);
router.get('/:id', validateRequest(assetIdParamSchema), assetController.getAssetById);

// Administrative mutations (ADMIN only)
router.post('/', authorizeRoles(ROLES.ADMIN), validateRequest(createAssetSchema), assetController.createAsset);
router.patch('/:id', authorizeRoles(ROLES.ADMIN), validateRequest(updateAssetSchema), assetController.updateAsset);
router.post(
  '/:id/assign',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(assignAssetSchema),
  assetController.assignAsset
);
router.post(
  '/:id/return',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(returnAssetSchema),
  assetController.returnAsset
);
router.get(
  '/:id/assignments',
  authorizeRoles(ROLES.ADMIN),
  validateRequest(assetIdParamSchema),
  assetController.listAssetAssignments
);

// Phase 7 — Complete Endpoint Profile, Specs, Maintenance, Transfer & Windows LAPS
router.get('/:id/profile', validateRequest(assetIdParamSchema), assetController.getEndpointProfile);
router.put('/:id/hardware', authorizeRoles(ROLES.ADMIN), validateRequest(hardwareSpecsSchema), assetController.saveHardwareSpecs);
router.put('/:id/os', authorizeRoles(ROLES.ADMIN), validateRequest(osInfoSchema), assetController.saveOsInfo);
router.put('/:id/network', authorizeRoles(ROLES.ADMIN), validateRequest(networkInfoSchema), assetController.saveNetworkInfo);
router.put('/:id/security', authorizeRoles(ROLES.ADMIN), validateRequest(securityInfoSchema), assetController.saveSecurityInfo);
router.post('/:id/maintenance', authorizeRoles(ROLES.ADMIN), validateRequest(maintenanceSchema), assetController.addMaintenance);
router.post('/:id/transfer', authorizeRoles(ROLES.ADMIN), validateRequest(transferAssetSchema), assetController.transferAsset);
router.post(
  '/:id/laps/retrieve',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  passwordResetLimiter,
  validateRequest(lapsActionSchema),
  assetController.retrieveLapsPassword
);
router.post(
  '/:id/laps/rotate',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  passwordResetLimiter,
  validateRequest(lapsActionSchema),
  assetController.rotateLapsPassword
);

export default router;

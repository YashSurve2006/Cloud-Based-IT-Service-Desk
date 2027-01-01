import * as assetService from '../services/asset.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export const listAssets = asyncHandler(async (req, res) => {
  const { assets, meta } = await assetService.listAssets({ query: req.query });
  sendSuccess(res, 200, { assets }, meta);
});

export const listMyAssets = asyncHandler(async (req, res) => {
  const data = await assetService.listMyAssets({
    userId: req.user.id,
    includeHistory: req.query.includeHistory,
  });
  sendSuccess(res, 200, data);
});

export const getAssetById = asyncHandler(async (req, res) => {
  const asset = await assetService.getAssetById({ assetId: req.params.id, actor: req.user });
  sendSuccess(res, 200, { asset });
});

export const createAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.createAsset({
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { asset });
});

export const updateAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.updateAsset({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { asset });
});

export const assignAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.assignAsset({
    assetId: req.params.id,
    userId: req.body.userId,
    conditionOut: req.body.conditionOut,
    accessories: req.body.accessories,
    notes: req.body.notes,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { asset });
});

export const returnAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.returnAsset({
    assetId: req.params.id,
    conditionIn: req.body.conditionIn,
    nextStatus: req.body.nextStatus,
    notes: req.body.notes,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { asset });
});

export const listAssetAssignments = asyncHandler(async (req, res) => {
  const data = await assetService.listAssetAssignments({ assetId: req.params.id });
  sendSuccess(res, 200, data);
});

export const getAssetSummary = asyncHandler(async (_req, res) => {
  const summary = await assetService.getAssetSummary();
  sendSuccess(res, 200, summary);
});

export const getEndpointProfile = asyncHandler(async (req, res) => {
  const profile = await assetService.getEndpointProfile({ assetId: req.params.id, actor: req.user });
  sendSuccess(res, 200, profile);
});

export const saveHardwareSpecs = asyncHandler(async (req, res) => {
  const data = await assetService.saveHardwareSpecs({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, data);
});

export const saveOsInfo = asyncHandler(async (req, res) => {
  const data = await assetService.saveOsInfo({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, data);
});

export const saveNetworkInfo = asyncHandler(async (req, res) => {
  const data = await assetService.saveNetworkInfo({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, data);
});

export const saveSecurityInfo = asyncHandler(async (req, res) => {
  const data = await assetService.saveSecurityInfo({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, data);
});

export const addMaintenance = asyncHandler(async (req, res) => {
  const data = await assetService.addMaintenance({
    assetId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, data);
});

export const transferAsset = asyncHandler(async (req, res) => {
  const asset = await assetService.transferAsset({
    assetId: req.params.id,
    newUserId: req.body.newUserId,
    department: req.body.department,
    location: req.body.location,
    conditionNote: req.body.conditionNote,
    accessories: req.body.accessories,
    notes: req.body.notes,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { asset });
});

export const retrieveLapsPassword = asyncHandler(async (req, res) => {
  const result = await assetService.runLapsOperation({
    assetId: req.params.id,
    operation: 'LAPS_PASSWORD_VIEW',
    reason: req.body.reason,
    allowSimulation: req.body.allowSimulation,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, result);
});

export const rotateLapsPassword = asyncHandler(async (req, res) => {
  const result = await assetService.runLapsOperation({
    assetId: req.params.id,
    operation: 'LAPS_PASSWORD_ROTATE',
    reason: req.body.reason,
    allowSimulation: req.body.allowSimulation,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, result);
});

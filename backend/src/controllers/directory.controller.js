import * as directoryService from '../services/directory.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function ctx(req) {
  return { ipAddress: req.ip || null, userAgent: req.headers['user-agent'] || null };
}

export const listEmployees = asyncHandler(async (req, res) => {
  const { employees, connectorStatus, meta } = await directoryService.listEmployees({ query: req.query });
  sendSuccess(res, 200, { employees, connectorStatus }, meta);
});

export const getEmployeeProfile = asyncHandler(async (req, res) => {
  const data = await directoryService.getEmployeeProfile({ userId: req.params.userId, actor: req.user });
  sendSuccess(res, 200, data);
});

export const updateEmployeeDirectoryProfile = asyncHandler(async (req, res) => {
  const data = await directoryService.updateEmployeeDirectoryProfile({
    userId: req.params.userId,
    payload: req.body,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const listIntegrations = asyncHandler(async (_req, res) => {
  const data = await directoryService.listIntegrations();
  sendSuccess(res, 200, data);
});

export const updateIntegration = asyncHandler(async (req, res) => {
  const data = await directoryService.updateIntegration({
    provider: req.params.provider,
    payload: req.body,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const triggerSync = asyncHandler(async (req, res) => {
  const data = await directoryService.triggerIntegrationSync({
    provider: req.params.provider,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const data = await directoryService.resetEmployeePassword({
    userId: req.params.userId,
    reason: req.body.reason,
    forceChangeNextLogin: req.body.forceChangeNextLogin,
    allowSimulation: req.body.allowSimulation,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const unlockAccount = asyncHandler(async (req, res) => {
  const data = await directoryService.unlockEmployeeAccount({
    userId: req.params.userId,
    reason: req.body.reason,
    allowSimulation: req.body.allowSimulation,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const setAccountStatus = asyncHandler(async (req, res) => {
  const data = await directoryService.setEmployeeAdStatus({
    userId: req.params.userId,
    enabled: req.body.enabled,
    reason: req.body.reason,
    allowSimulation: req.body.allowSimulation,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const listPasswordResetAudit = asyncHandler(async (req, res) => {
  const { audits, meta } = await directoryService.listPasswordResetAudit({ query: req.query });
  sendSuccess(res, 200, { audits }, meta);
});

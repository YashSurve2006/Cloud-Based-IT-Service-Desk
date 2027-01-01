import * as settingsService from '../services/settings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listSettings = asyncHandler(async (_req, res) => {
  const data = await settingsService.listSettings();
  sendSuccess(res, 200, data);
});

export const updateSettings = asyncHandler(async (req, res) => {
  const data = await settingsService.updateSettings({
    items: req.body.settings,
    actor: req.user,
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  });
  sendSuccess(res, 200, data);
});

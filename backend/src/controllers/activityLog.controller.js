import * as activityLogService from '../services/activityLog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listActivityLogs = asyncHandler(async (req, res) => {
  const { logs, facets, meta } = await activityLogService.listActivityLogs(req.query);
  sendSuccess(res, 200, { logs, facets }, meta);
});

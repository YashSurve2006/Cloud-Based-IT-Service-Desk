import * as dashboardService from '../services/dashboard.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getAdminDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardService.getAdminDashboard(req.query.days);
  sendSuccess(res, 200, data);
});

export const getTechnicianDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardService.getTechnicianDashboard(req.user.id, req.query.days);
  sendSuccess(res, 200, data);
});

export const getEmployeeDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardService.getEmployeeDashboard(req.user.id);
  sendSuccess(res, 200, data);
});

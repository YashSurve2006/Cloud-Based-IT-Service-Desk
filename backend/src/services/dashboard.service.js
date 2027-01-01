import * as dashboardRepository from '../repositories/dashboard.repository.js';

export async function getAdminDashboard(days) {
  return dashboardRepository.getAdminDashboardData({ days });
}

export async function getTechnicianDashboard(userId, days) {
  return dashboardRepository.getTechnicianDashboardData({ userId, days });
}

export async function getEmployeeDashboard(userId) {
  return dashboardRepository.getEmployeeDashboardData({ userId });
}

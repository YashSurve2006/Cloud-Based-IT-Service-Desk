import { axiosClient } from './axiosClient';

export async function getAdminDashboard(days = 30) {
  const res = await axiosClient.get('/dashboard/admin', { params: { days } });
  return res.data?.data;
}

export async function getTechnicianDashboard(days = 14) {
  const res = await axiosClient.get('/dashboard/technician', { params: { days } });
  return res.data?.data;
}

export async function getEmployeeDashboard() {
  const res = await axiosClient.get('/dashboard/employee');
  return res.data?.data;
}

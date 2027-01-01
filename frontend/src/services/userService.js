import { axiosClient } from './axiosClient';

export async function listUsers(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
  const res = await axiosClient.get('/users', { params: cleanParams });
  return {
    users: res.data?.data?.users || [],
    meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
  };
}

export async function getUserById(id) {
  const res = await axiosClient.get(`/users/${id}`);
  return res.data?.data;
}

export async function createUser(payload) {
  const res = await axiosClient.post('/users', payload);
  return res.data?.data?.user;
}

export async function updateUser(id, payload) {
  const res = await axiosClient.patch(`/users/${id}`, payload);
  return res.data?.data?.user;
}

export async function updateUserStatus(id, isActive) {
  const res = await axiosClient.patch(`/users/${id}/status`, { isActive });
  return res.data?.data?.user;
}

export async function resetUserPassword(id, temporaryPassword) {
  const res = await axiosClient.post(`/users/${id}/reset-password`, { temporaryPassword });
  return res.data?.data;
}

export async function listTechnicians() {
  const res = await axiosClient.get('/users/technicians');
  return res.data?.data?.technicians || [];
}

export async function listUserTickets(userId, params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
  const res = await axiosClient.get(`/users/${userId}/tickets`, { params: cleanParams });
  return {
    tickets: res.data?.data?.tickets || [],
    meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
  };
}

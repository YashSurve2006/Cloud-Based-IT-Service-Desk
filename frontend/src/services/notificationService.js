import { axiosClient } from './axiosClient';

export async function listNotifications({ page = 1, limit = 20, isRead } = {}) {
  const params = { page, limit };
  if (typeof isRead === 'boolean') params.isRead = String(isRead);
  const res = await axiosClient.get('/notifications', { params });
  return {
    notifications: res.data?.data?.notifications || [],
    meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1, unreadCount: 0 },
  };
}

export async function getUnreadCount() {
  const res = await axiosClient.get('/notifications/unread-count');
  return Number(res.data?.data?.unreadCount || 0);
}

export async function markNotificationRead(id) {
  const res = await axiosClient.patch(`/notifications/${id}/read`);
  return res.data?.data;
}

export async function markAllNotificationsRead() {
  const res = await axiosClient.patch('/notifications/read-all');
  return res.data?.data;
}

export async function deleteNotification(id) {
  const res = await axiosClient.delete(`/notifications/${id}`);
  return res.data?.data;
}

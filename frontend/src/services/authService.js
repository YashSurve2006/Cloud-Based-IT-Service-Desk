import { axiosClient, requestTokenRefresh, setAccessToken } from './axiosClient';

export async function login(email, password) {
  const res = await axiosClient.post('/auth/login', { email, password });
  const data = res.data?.data;
  if (data?.accessToken) {
    setAccessToken(data.accessToken);
  }
  return data;
}

export async function refreshSession() {
  return requestTokenRefresh();
}

export async function logout() {
  try {
    await axiosClient.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function logoutAllSessions() {
  try {
    const res = await axiosClient.post('/auth/logout-all');
    return res.data?.data;
  } finally {
    setAccessToken(null);
  }
}

export async function getMe() {
  const res = await axiosClient.get('/auth/me');
  return res.data?.data?.user;
}

export async function updateMe(payload) {
  const res = await axiosClient.patch('/auth/me', payload);
  return res.data?.data?.user;
}

export async function changePassword(currentPassword, newPassword) {
  const res = await axiosClient.post('/auth/change-password', { currentPassword, newPassword });
  const data = res.data?.data;
  if (data?.accessToken) {
    setAccessToken(data.accessToken);
  }
  return data;
}

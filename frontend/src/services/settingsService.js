import { axiosClient } from './axiosClient';

export async function listSettings() {
  const res = await axiosClient.get('/settings');
  return res.data?.data?.settings || [];
}

export async function updateSettings(settingsArray) {
  const res = await axiosClient.patch('/settings', { settings: settingsArray });
  return res.data?.data;
}

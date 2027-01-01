import { axiosClient } from './axiosClient';

export async function getHealthStatus() {
  const res = await axiosClient.get('/health');
  return res.data?.data;
}

export async function getReadinessStatus() {
  const res = await axiosClient.get('/health/ready');
  return res.data?.data;
}

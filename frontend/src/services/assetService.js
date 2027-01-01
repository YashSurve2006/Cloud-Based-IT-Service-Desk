import { axiosClient } from './axiosClient';

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
}

export async function listAssets(params = {}) {
  const res = await axiosClient.get('/assets', { params: cleanParams(params) });
  return {
    assets: res.data?.data?.assets || [],
    meta: res.data?.meta || { page: 1, limit: 15, totalItems: 0, totalPages: 1 },
  };
}

export async function listMyAssets(includeHistory = false) {
  const res = await axiosClient.get('/assets/my', {
    params: includeHistory ? { includeHistory: 'true' } : undefined,
  });
  return res.data?.data?.assignments || [];
}

export async function getAssetById(id) {
  const res = await axiosClient.get(`/assets/${id}`);
  return res.data?.data?.asset;
}

export async function createAsset(payload) {
  const res = await axiosClient.post('/assets', payload);
  return res.data?.data?.asset;
}

export async function updateAsset(id, payload) {
  const res = await axiosClient.patch(`/assets/${id}`, payload);
  return res.data?.data?.asset;
}

export async function assignAsset(id, payload) {
  const res = await axiosClient.post(`/assets/${id}/assign`, payload);
  return res.data?.data?.asset;
}

export async function returnAsset(id, payload) {
  const res = await axiosClient.post(`/assets/${id}/return`, payload);
  return res.data?.data?.asset;
}

export async function listAssetAssignments(id) {
  const res = await axiosClient.get(`/assets/${id}/assignments`);
  return res.data?.data?.assignments || [];
}

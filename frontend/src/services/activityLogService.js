import { axiosClient } from './axiosClient';

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
}

export async function listActivityLogs(params = {}) {
  const res = await axiosClient.get('/activity-logs', { params: cleanParams(params) });
  return {
    logs: res.data?.data?.logs || [],
    facets: res.data?.data?.facets || { actions: [], entityTypes: [] },
    meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
  };
}

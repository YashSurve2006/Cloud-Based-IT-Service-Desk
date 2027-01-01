import { axiosClient } from './axiosClient';

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
}

export async function listIncidents(params = {}) {
  const res = await axiosClient.get('/incidents', { params: cleanParams(params) });
  return {
    incidents: res.data?.data?.incidents || [],
    meta: res.data?.meta || { page: 1, limit: 15, totalItems: 0, totalPages: 1 },
  };
}

export async function getIncidentById(id) {
  const res = await axiosClient.get(`/incidents/${id}`);
  return res.data?.data?.incident;
}

export async function createIncident(payload) {
  const res = await axiosClient.post('/incidents', payload);
  return res.data?.data?.incident;
}

export async function updateIncident(id, payload) {
  const res = await axiosClient.patch(`/incidents/${id}`, payload);
  return res.data?.data?.incident;
}

export async function assignIncident(id, assigneeId, note) {
  const res = await axiosClient.post(`/incidents/${id}/assign`, {
    assigneeId,
    ...(note ? { note } : {}),
  });
  return res.data?.data?.incident;
}

export async function transitionIncidentStatus(id, { status, resolutionDetails, note }) {
  const res = await axiosClient.post(`/incidents/${id}/status`, {
    status,
    ...(resolutionDetails ? { resolutionDetails } : {}),
    ...(note ? { note } : {}),
  });
  return res.data?.data?.incident;
}

export async function replaceIncidentAssets(id, assetIds) {
  const res = await axiosClient.put(`/incidents/${id}/assets`, { assetIds });
  return res.data?.data?.incident;
}

export async function addIncidentNote(id, note) {
  const res = await axiosClient.post(`/incidents/${id}/notes`, { note });
  return res.data?.data?.history || [];
}

export async function listIncidentHistory(id) {
  const res = await axiosClient.get(`/incidents/${id}/history`);
  return res.data?.data?.history || [];
}

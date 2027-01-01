import { axiosClient as api } from './axiosClient';

// --- Assets & Endpoint Management ---
export async function getAssetSummary() {
  const { data } = await api.get('/assets/summary');
  return data.data;
}

export async function getEndpointProfile(assetId) {
  const { data } = await api.get(`/assets/${assetId}/profile`);
  return data.data;
}

export async function saveHardwareSpecs(assetId, payload) {
  const { data } = await api.put(`/assets/${assetId}/hardware`, payload);
  return data.data.hardware;
}

export async function saveOsInfo(assetId, payload) {
  const { data } = await api.put(`/assets/${assetId}/os`, payload);
  return data.data.osInfo;
}

export async function saveNetworkInfo(assetId, payload) {
  const { data } = await api.put(`/assets/${assetId}/network`, payload);
  return data.data.networkInfo;
}

export async function saveSecurityInfo(assetId, payload) {
  const { data } = await api.put(`/assets/${assetId}/security`, payload);
  return data.data.securityInfo;
}

export async function addMaintenanceRecord(assetId, payload) {
  const { data } = await api.post(`/assets/${assetId}/maintenance`, payload);
  return data.data.record;
}

export async function transferAsset(assetId, payload) {
  const { data } = await api.post(`/assets/${assetId}/transfer`, payload);
  return data.data.asset;
}

export async function retrieveLapsPassword(assetId, payload) {
  const { data } = await api.post(`/assets/${assetId}/laps/retrieve`, payload);
  return data.data;
}

export async function rotateLapsPassword(assetId, payload) {
  const { data } = await api.post(`/assets/${assetId}/laps/rotate`, payload);
  return data.data;
}

// --- Employee Directory & Active Directory / Entra ID ---
export async function listDirectoryEmployees(params = {}) {
  const { data } = await api.get('/directory/employees', { params });
  return {
    employees: data.data.employees,
    connectorStatus: data.data.connectorStatus,
    meta: data.meta,
  };
}

export async function getEmployeeProfile(userId) {
  const { data } = await api.get(`/directory/employees/${userId}`);
  return data.data;
}

export async function updateEmployeeDirectoryProfile(userId, payload) {
  const { data } = await api.put(`/directory/employees/${userId}`, payload);
  return data.data.employee;
}

export async function listIntegrations() {
  const { data } = await api.get('/directory/integrations');
  return data.data;
}

export async function updateIntegration(provider, payload) {
  const { data } = await api.patch(`/directory/integrations/${provider}`, payload);
  return data.data.integration;
}

export async function syncIntegration(provider) {
  const { data } = await api.post(`/directory/integrations/${provider}/sync`);
  return data.data;
}

export async function resetEmployeePassword(userId, payload) {
  const { data } = await api.post(`/directory/employees/${userId}/password-reset`, payload);
  return data.data;
}

export async function unlockEmployeeAccount(userId, payload) {
  const { data } = await api.post(`/directory/employees/${userId}/account-unlock`, payload);
  return data.data;
}

export async function setEmployeeAccountStatus(userId, payload) {
  const { data } = await api.post(`/directory/employees/${userId}/account-status`, payload);
  return data.data;
}

export async function listPasswordResetAudit(params = {}) {
  const { data } = await api.get('/directory/password-resets', { params });
  return { audits: data.data.audits, meta: data.meta };
}

// --- Software Inventory & Assignments ---
export async function listSoftware(params = {}) {
  const { data } = await api.get('/software', { params });
  return { products: data.data.products, meta: data.meta };
}

export async function listSoftwareAssignments(params = {}) {
  const { data } = await api.get('/software/assignments', { params });
  return { assignments: data.data.assignments, meta: data.meta };
}

export async function createSoftware(payload) {
  const { data } = await api.post('/software', payload);
  return data.data.product;
}

export async function updateSoftware(id, payload) {
  const { data } = await api.patch(`/software/${id}`, payload);
  return data.data.product;
}

export async function assignSoftware(softwareId, payload) {
  const { data } = await api.post(`/software/${softwareId}/assignments`, payload);
  return data.data;
}

export async function revokeSoftware(assignmentId, notes = '') {
  const { data } = await api.post(`/software/assignments/${assignmentId}/revoke`, { notes });
  return data.data;
}

// --- Microsoft 365 License Management ---
export async function listM365Licenses() {
  const { data } = await api.get('/m365/licenses');
  return data.data;
}

export async function listM365Assignments(params = {}) {
  const { data } = await api.get('/m365/assignments', { params });
  return { assignments: data.data.assignments, meta: data.meta };
}

export async function updateM365Catalog(id, payload) {
  const { data } = await api.patch(`/m365/licenses/${id}`, payload);
  return data.data.license;
}

export async function assignM365License(catalogId, payload) {
  const { data } = await api.post(`/m365/licenses/${catalogId}/assign`, payload);
  return data.data;
}

export async function revokeM365License(assignmentId, notes = '') {
  const { data } = await api.post(`/m365/assignments/${assignmentId}/revoke`, { notes });
  return data.data;
}

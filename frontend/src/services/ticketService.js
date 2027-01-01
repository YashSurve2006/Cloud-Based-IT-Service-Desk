import { axiosClient } from './axiosClient';

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );
}

export async function listTickets(params = {}) {
  const res = await axiosClient.get('/tickets', { params: cleanParams(params) });
  return {
    tickets: res.data?.data?.tickets || [],
    permissions: res.data?.data?.permissions || { canSelfAssign: false },
    meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
  };
}

export async function getTicketById(id) {
  const res = await axiosClient.get(`/tickets/${id}`);
  return res.data?.data?.ticket;
}

export async function createTicket(payload) {
  const res = await axiosClient.post('/tickets', payload);
  return res.data?.data?.ticket;
}

export async function updateTicket(id, payload) {
  const res = await axiosClient.patch(`/tickets/${id}`, payload);
  return res.data?.data?.ticket;
}

export async function assignTicket(id, assigneeId, note) {
  const res = await axiosClient.post(`/tickets/${id}/assign`, {
    assigneeId,
    ...(note ? { note } : {}),
  });
  return res.data?.data?.ticket;
}

export async function transitionTicketStatus(id, { status, resolutionNotes, reason }) {
  const res = await axiosClient.post(`/tickets/${id}/status`, {
    status,
    ...(resolutionNotes ? { resolutionNotes } : {}),
    ...(reason ? { reason } : {}),
  });
  return res.data?.data?.ticket;
}

export async function listTicketComments(id) {
  const res = await axiosClient.get(`/tickets/${id}/comments`);
  return res.data?.data?.comments || [];
}

export async function addTicketComment(id, { body, isInternal = false }) {
  const res = await axiosClient.post(`/tickets/${id}/comments`, { body, isInternal });
  return res.data?.data?.comment;
}

export async function listTicketHistory(id) {
  const res = await axiosClient.get(`/tickets/${id}/history`);
  return res.data?.data?.history || [];
}

import * as ticketService from '../services/ticket.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export const listTickets = asyncHandler(async (req, res) => {
  const { tickets, meta, permissions } = await ticketService.listTickets({
    query: req.query,
    actor: req.user,
  });
  sendSuccess(res, 200, { tickets, permissions }, meta);
});

export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await ticketService.getTicketById({
    ticketId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, { ticket });
});

export const createTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.createTicket({
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { ticket });
});

export const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.updateTicket({
    ticketId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { ticket });
});

export const assignTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.assignTicket({
    ticketId: req.params.id,
    assigneeId: req.body.assigneeId,
    note: req.body.note,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { ticket });
});

export const transitionStatus = asyncHandler(async (req, res) => {
  const ticket = await ticketService.transitionStatus({
    ticketId: req.params.id,
    nextStatus: req.body.status,
    resolutionNotes: req.body.resolutionNotes,
    reason: req.body.reason,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { ticket });
});

export const listComments = asyncHandler(async (req, res) => {
  const comments = await ticketService.listComments({
    ticketId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, { comments });
});

export const addComment = asyncHandler(async (req, res) => {
  const comment = await ticketService.addComment({
    ticketId: req.params.id,
    body: req.body.body,
    isInternal: req.body.isInternal,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { comment });
});

export const listHistory = asyncHandler(async (req, res) => {
  const history = await ticketService.listHistory({
    ticketId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, { history });
});

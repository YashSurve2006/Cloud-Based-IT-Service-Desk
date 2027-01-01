import * as ticketService from '../services/ticket.service.js';
import * as userService from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export const listUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await userService.listUsers(req.query);
  sendSuccess(res, 200, { users }, meta);
});

export const getUserById = asyncHandler(async (req, res) => {
  const data = await userService.getUserById(req.params.id);
  sendSuccess(res, 200, data);
});

export const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser({
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { user });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser({
    userId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { user });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateUserStatus({
    userId: req.params.id,
    isActive: req.body.isActive,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { user });
});

export const resetUserPassword = asyncHandler(async (req, res) => {
  const result = await userService.resetUserPassword({
    userId: req.params.id,
    temporaryPassword: req.body.temporaryPassword,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, result);
});

export const listTechnicians = asyncHandler(async (_req, res) => {
  const technicians = await userService.listTechniciansWithWorkload();
  sendSuccess(res, 200, { technicians });
});

export const listUserTickets = asyncHandler(async (req, res) => {
  const { tickets, meta } = await ticketService.listTicketsForUser({
    targetUserId: req.params.id,
    query: req.query,
    actor: req.user,
  });
  sendSuccess(res, 200, { tickets }, meta);
});

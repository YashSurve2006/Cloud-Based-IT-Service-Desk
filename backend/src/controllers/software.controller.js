import * as softwareService from '../services/software.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function ctx(req) {
  return { ipAddress: req.ip || null, userAgent: req.headers['user-agent'] || null };
}

export const listProducts = asyncHandler(async (req, res) => {
  const { products, meta } = await softwareService.listProducts({ query: req.query });
  sendSuccess(res, 200, { products }, meta);
});

export const getProduct = asyncHandler(async (req, res) => {
  const data = await softwareService.getProduct({ id: req.params.id });
  sendSuccess(res, 200, data);
});

export const createProduct = asyncHandler(async (req, res) => {
  const data = await softwareService.createProduct({ payload: req.body, actor: req.user, ...ctx(req) });
  sendSuccess(res, 201, data);
});

export const updateProduct = asyncHandler(async (req, res) => {
  const data = await softwareService.updateProduct({
    id: req.params.id,
    payload: req.body,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

export const listAssignments = asyncHandler(async (req, res) => {
  const { assignments, meta } = await softwareService.listAssignments({ query: req.query });
  sendSuccess(res, 200, { assignments }, meta);
});

export const listMySoftware = asyncHandler(async (req, res) => {
  const data = await softwareService.listMySoftware(req.user.id);
  sendSuccess(res, 200, data);
});

export const assignSoftware = asyncHandler(async (req, res) => {
  const data = await softwareService.assignSoftware({
    softwareId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 201, data);
});

export const revokeSoftware = asyncHandler(async (req, res) => {
  const data = await softwareService.revokeSoftware({
    assignmentId: req.params.assignmentId,
    notes: req.body.notes,
    actor: req.user,
    ...ctx(req),
  });
  sendSuccess(res, 200, data);
});

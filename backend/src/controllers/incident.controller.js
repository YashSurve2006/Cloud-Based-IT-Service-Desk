import * as incidentService from '../services/incident.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export const listIncidents = asyncHandler(async (req, res) => {
  const { incidents, meta } = await incidentService.listIncidents({
    query: req.query,
    actor: req.user,
  });
  sendSuccess(res, 200, { incidents }, meta);
});

export const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await incidentService.getIncidentById({
    incidentId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, { incident });
});

export const createIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.createIncident({
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { incident });
});

export const updateIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.updateIncident({
    incidentId: req.params.id,
    payload: req.body,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { incident });
});

export const assignIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.assignIncident({
    incidentId: req.params.id,
    assigneeId: req.body.assigneeId,
    note: req.body.note,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { incident });
});

export const transitionStatus = asyncHandler(async (req, res) => {
  const incident = await incidentService.transitionStatus({
    incidentId: req.params.id,
    nextStatus: req.body.status,
    resolutionDetails: req.body.resolutionDetails,
    note: req.body.note,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { incident });
});

export const replaceAssets = asyncHandler(async (req, res) => {
  const incident = await incidentService.replaceIncidentAssets({
    incidentId: req.params.id,
    assetIds: req.body.assetIds,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { incident });
});

export const addNote = asyncHandler(async (req, res) => {
  const history = await incidentService.addNote({
    incidentId: req.params.id,
    note: req.body.note,
    actor: req.user,
    ...getRequestContext(req),
  });
  sendSuccess(res, 201, { history });
});

export const listHistory = asyncHandler(async (req, res) => {
  const history = await incidentService.listHistory({
    incidentId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, { history });
});

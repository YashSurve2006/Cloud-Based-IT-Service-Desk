import { z } from 'zod';
import {
  ALL_INCIDENT_SEVERITIES,
  ALL_INCIDENT_STATUSES,
} from '../constants/incidentStates.js';

const isoDateParam = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid date string.')
  .transform((val) => new Date(val));

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const incidentIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Incident ID must be a positive integer.'),
  }),
};

export const listIncidentsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum(['created_at', 'detected_at', 'severity', 'status', 'incident_number']).optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
    severity: z.enum(ALL_INCIDENT_SEVERITIES).optional(),
    status: z.enum(ALL_INCIDENT_STATUSES).optional(),
    assignedTo: z.coerce.number().int().positive().optional(),
    fromDate: isoDateParam.optional(),
    toDate: isoDateParam.optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const createIncidentSchema = {
  body: z
    .object({
      title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(160),
      description: z.string().trim().min(10, 'Provide at least 10 characters describing impact.').max(5000),
      severity: z.enum(ALL_INCIDENT_SEVERITIES),
      affectedService: optionalText(120),
      assignedTo: z.coerce.number().int().positive().nullable().optional(),
      affectedAssetIds: z.array(z.coerce.number().int().positive()).max(50).optional().default([]),
      detectedAt: isoDateParam.optional(),
    })
    .strict(),
};

export const updateIncidentSchema = {
  params: incidentIdParamSchema.params,
  body: z
    .object({
      title: z.string().trim().min(5).max(160).optional(),
      description: z.string().trim().min(10).max(5000).optional(),
      severity: z.enum(ALL_INCIDENT_SEVERITIES).optional(),
      affectedService: optionalText(120),
      investigationNotes: optionalText(5000),
      rootCause: optionalText(5000),
      resolutionDetails: optionalText(5000),
    })
    .strict()
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update.',
    }),
};

export const assignIncidentSchema = {
  params: incidentIdParamSchema.params,
  body: z
    .object({
      assigneeId: z.coerce.number().int().positive('A valid assignee ID is required.'),
      note: optionalText(1000),
    })
    .strict(),
};

export const transitionIncidentStatusSchema = {
  params: incidentIdParamSchema.params,
  body: z
    .object({
      status: z.enum(ALL_INCIDENT_STATUSES),
      resolutionDetails: z.string().trim().max(5000).optional(),
      note: z.string().trim().max(2000).optional(),
    })
    .strict(),
};

export const replaceIncidentAssetsSchema = {
  params: incidentIdParamSchema.params,
  body: z
    .object({
      assetIds: z.array(z.coerce.number().int().positive()).max(50),
    })
    .strict(),
};

export const addIncidentNoteSchema = {
  params: incidentIdParamSchema.params,
  body: z
    .object({
      note: z.string().trim().min(3, 'Note must be at least 3 characters.').max(5000),
    })
    .strict(),
};

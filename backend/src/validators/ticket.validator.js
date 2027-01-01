import { z } from 'zod';
import {
  ALL_TICKET_CATEGORIES,
  ALL_TICKET_PRIORITIES,
  ALL_TICKET_STATUSES,
} from '../constants/ticketStates.js';

const isoDateParam = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid date string.')
  .transform((val) => new Date(val));

export const ticketIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Ticket ID must be a positive integer.'),
  }),
};

export const listTicketsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum(['created_at', 'updated_at', 'due_at', 'priority', 'status', 'ticket_number']).optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
    scope: z.enum(['assigned', 'queue', 'all']).optional(),
    status: z.enum(ALL_TICKET_STATUSES).optional(),
    priority: z.enum(ALL_TICKET_PRIORITIES).optional(),
    category: z.enum(ALL_TICKET_CATEGORIES).optional(),
    assignedTo: z.coerce.number().int().positive().optional(),
    requesterId: z.coerce.number().int().positive().optional(),
    unassigned: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    overdue: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    fromDate: isoDateParam.optional(),
    toDate: isoDateParam.optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const createTicketSchema = {
  body: z
    .object({
      title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(160),
      description: z.string().trim().min(10, 'Please provide at least 10 characters describing the issue.').max(5000),
      category: z.enum(ALL_TICKET_CATEGORIES),
      priority: z.enum(ALL_TICKET_PRIORITIES).default('MEDIUM'),
      assetId: z.coerce.number().int().positive().nullable().optional(),
      requesterId: z.coerce.number().int().positive().optional(),
    })
    .strict(),
};

export const updateTicketSchema = {
  params: ticketIdParamSchema.params,
  body: z
    .object({
      title: z.string().trim().min(5).max(160).optional(),
      description: z.string().trim().min(10).max(5000).optional(),
      category: z.enum(ALL_TICKET_CATEGORIES).optional(),
      priority: z.enum(ALL_TICKET_PRIORITIES).optional(),
      assetId: z.coerce.number().int().positive().nullable().optional(),
    })
    .strict()
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update.',
    }),
};

export const assignTicketSchema = {
  params: ticketIdParamSchema.params,
  body: z
    .object({
      assigneeId: z.coerce.number().int().positive('A valid assignee ID is required.'),
      note: z.string().trim().max(1000).optional(),
    })
    .strict(),
};

export const transitionStatusSchema = {
  params: ticketIdParamSchema.params,
  body: z
    .object({
      status: z.enum(ALL_TICKET_STATUSES),
      resolutionNotes: z.string().trim().max(5000).optional(),
      reason: z.string().trim().max(2000).optional(),
    })
    .strict(),
};

export const addCommentSchema = {
  params: ticketIdParamSchema.params,
  body: z
    .object({
      body: z.string().trim().min(1, 'Comment cannot be empty.').max(5000),
      isInternal: z.boolean().optional().default(false),
    })
    .strict(),
};

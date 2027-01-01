import { z } from 'zod';

const isoDateParam = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid date string.')
  .transform((val) => new Date(val));

export const listActivityLogsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    actorId: z.coerce.number().int().positive().optional(),
    action: z.string().trim().max(60).optional(),
    entityType: z.string().trim().max(30).optional(),
    entityId: z.coerce.number().int().positive().optional(),
    fromDate: isoDateParam.optional(),
    toDate: isoDateParam.optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

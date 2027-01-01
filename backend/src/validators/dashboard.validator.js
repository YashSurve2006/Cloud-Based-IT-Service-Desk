import { z } from 'zod';

export const adminDashboardQuerySchema = {
  query: z.object({
    days: z.coerce.number().int().min(7).max(90).optional().default(30),
  }),
};

export const technicianDashboardQuerySchema = {
  query: z.object({
    days: z.coerce.number().int().min(7).max(60).optional().default(14),
  }),
};

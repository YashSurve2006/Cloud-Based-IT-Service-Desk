import { z } from 'zod';

export const notificationIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Notification ID must be a positive integer.'),
  }),
};

export const listNotificationsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    isRead: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
};

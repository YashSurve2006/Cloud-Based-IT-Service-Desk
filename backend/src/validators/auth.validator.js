import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character.');

export const loginSchema = {
  body: z
    .object({
      email: z.string().trim().email('Enter a valid email address.').max(190).transform((v) => v.toLowerCase()),
      password: z.string().min(1, 'Password is required.').max(128),
    })
    .strict(),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required.').max(128),
      newPassword: passwordPolicySchema,
    })
    .strict()
    .refine((data) => data.currentPassword !== data.newPassword, {
      path: ['newPassword'],
      message: 'New password must be different from your current password.',
    }),
};

export const updateProfileSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
      phone: z
        .string()
        .trim()
        .max(30)
        .regex(/^[0-9+\-()\s]*$/, 'Phone number contains invalid characters.')
        .nullable()
        .optional(),
      location: z.string().trim().max(100).nullable().optional(),
    })
    .strict()
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one profile field must be provided.',
    }),
};

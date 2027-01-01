import { z } from 'zod';
import { ALL_ROLES } from '../constants/roles.js';
import { passwordPolicySchema } from './auth.validator.js';

const optionalTrimmed = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const userIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('User ID must be a positive integer.'),
  }),
};

export const listUsersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum(['created_at', 'full_name', 'email', 'employee_code', 'last_login_at']).optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
    role: z.enum(ALL_ROLES).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    department: z.string().trim().max(100).optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const createUserSchema = {
  body: z
    .object({
      employeeCode: z
        .string()
        .trim()
        .min(3, 'Employee code must be at least 3 characters.')
        .max(30)
        .regex(/^[A-Za-z0-9_-]+$/, 'Employee code may contain letters, numbers, hyphens, and underscores.')
        .transform((v) => v.toUpperCase()),
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
      email: z.string().trim().email('Enter a valid email address.').max(190).transform((v) => v.toLowerCase()),
      roleCode: z.enum(ALL_ROLES),
      department: optionalTrimmed(100),
      jobTitle: optionalTrimmed(100),
      phone: z
        .string()
        .trim()
        .max(30)
        .regex(/^[0-9+\-()\s]*$/, 'Phone number contains invalid characters.')
        .transform((v) => (v === '' ? null : v))
        .nullable()
        .optional(),
      location: optionalTrimmed(100),
      temporaryPassword: passwordPolicySchema,
    })
    .strict(),
};

export const updateUserSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      fullName: z.string().trim().min(2).max(120).optional(),
      email: z.string().trim().email().max(190).transform((v) => v.toLowerCase()).optional(),
      employeeCode: z
        .string()
        .trim()
        .min(3)
        .max(30)
        .regex(/^[A-Za-z0-9_-]+$/)
        .transform((v) => v.toUpperCase())
        .optional(),
      roleCode: z.enum(ALL_ROLES).optional(),
      department: optionalTrimmed(100),
      jobTitle: optionalTrimmed(100),
      phone: z
        .string()
        .trim()
        .max(30)
        .regex(/^[0-9+\-()\s]*$/)
        .transform((v) => (v === '' ? null : v))
        .nullable()
        .optional(),
      location: optionalTrimmed(100),
    })
    .strict()
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update.',
    }),
};

export const updateUserStatusSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      isActive: z.boolean(),
    })
    .strict(),
};

export const resetUserPasswordSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      temporaryPassword: passwordPolicySchema,
    })
    .strict(),
};

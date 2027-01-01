import { z } from 'zod';

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const userIdParamSchema = {
  params: z.object({
    userId: z.coerce.number().int().positive('User ID must be a positive integer.'),
  }),
};

export const providerParamSchema = {
  params: z.object({
    provider: z.enum(['ACTIVE_DIRECTORY', 'ENTRA_ID', 'WINDOWS_LAPS']),
  }),
};

export const listEmployeesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
    roleCode: z.enum(['ADMIN', 'TECHNICIAN', 'EMPLOYEE']).optional(),
    employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED', 'CONTRACTOR']).optional(),
    adLocked: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    adEnabled: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  }),
};

export const upsertDirectoryProfileSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      designation: optionalText(120),
      managerId: z.union([z.coerce.number().int().positive(), z.literal(''), z.null()]).transform((v) => (v === '' || v === null ? null : Number(v))).optional(),
      officeLocation: optionalText(120),
      employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED', 'CONTRACTOR']).default('ACTIVE'),
      joiningDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).transform((v) => (v === '' ? null : v)).nullable().optional(),
      adUsername: optionalText(100),
      upn: optionalText(190),
      domainName: optionalText(120),
      organizationalUnit: optionalText(255),
      adAccountStatus: z.enum(['MANAGED_LOCAL', 'ACTIVE', 'DISABLED', 'LOCKED', 'EXPIRED']).default('MANAGED_LOCAL'),
      adAccountEnabled: z.boolean().default(true),
      adAccountLocked: z.boolean().default(false),
      adPasswordLastChanged: optionalText(40),
      adPasswordExpiry: optionalText(40),
      groups: z.array(z.string().trim().max(120)).max(50).optional(),
      entraObjectId: optionalText(80),
      sourceMode: z.enum(['LOCAL_MANAGED', 'ACTIVE_DIRECTORY', 'ENTRA_ID']).default('LOCAL_MANAGED'),
    })
    .strict(),
};

export const updateIntegrationSchema = {
  params: providerParamSchema.params,
  body: z
    .object({
      isEnabled: z.boolean().optional(),
      endpointOrDomain: optionalText(190),
      tenantOrBaseDn: optionalText(255),
      syncIntervalMinutes: z.coerce.number().int().min(5).max(1440).optional(),
      allowTechPasswordReset: z.boolean().optional(),
      allowTechAccountUnlock: z.boolean().optional(),
      allowTechLapsAccess: z.boolean().optional(),
    })
    .strict(),
};

export const passwordResetSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      reason: z.string().trim().min(5, 'Provide a ticket reference or reason (min 5 chars).').max(300),
      forceChangeNextLogin: z.boolean().optional().default(true),
      allowSimulation: z.boolean().optional().default(false),
    })
    .strict(),
};

export const accountUnlockSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      reason: z.string().trim().min(5, 'Provide a reason for unlocking the account.').max(300),
      allowSimulation: z.boolean().optional().default(false),
    })
    .strict(),
};

export const accountStatusSchema = {
  params: userIdParamSchema.params,
  body: z
    .object({
      enabled: z.boolean(),
      reason: z.string().trim().min(5).max(300),
      allowSimulation: z.boolean().optional().default(false),
    })
    .strict(),
};

export const listPasswordAuditSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    targetUserId: z.coerce.number().int().positive().optional(),
    operationType: z
      .enum([
        'AD_PASSWORD_RESET',
        'AD_ACCOUNT_UNLOCK',
        'AD_ACCOUNT_ENABLE',
        'AD_ACCOUNT_DISABLE',
        'LAPS_PASSWORD_VIEW',
        'LAPS_PASSWORD_ROTATE',
      ])
      .optional(),
  }),
};

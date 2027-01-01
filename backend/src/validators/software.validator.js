import { z } from 'zod';

const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
  .or(z.literal(''))
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const softwareIdParamSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export const assignmentIdParamSchema = {
  params: z.object({ assignmentId: z.coerce.number().int().positive() }),
};

export const listSoftwareSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(100).optional(),
    category: z
      .enum(['OFFICE_SUITE', 'PRODUCTIVITY', 'DESIGN_CAD', 'SECURITY_AV', 'VPN', 'ENTERPRISE_APP', 'DEV_TOOLS', 'OTHER'])
      .optional(),
    status: z.enum(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'RETIRED']).optional(),
  }),
};

export const listSoftwareAssignmentsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    softwareId: z.coerce.number().int().positive().optional(),
    userId: z.coerce.number().int().positive().optional(),
    assetId: z.coerce.number().int().positive().optional(),
    status: z.enum(['ACTIVE', 'REVOKED', 'EXPIRED']).optional(),
  }),
};

export const createSoftwareSchema = {
  body: z
    .object({
      softwareName: z.string().trim().min(2).max(150),
      publisher: z.string().trim().min(1).max(120),
      version: optionalText(60),
      edition: optionalText(80),
      category: z
        .enum(['OFFICE_SUITE', 'PRODUCTIVITY', 'DESIGN_CAD', 'SECURITY_AV', 'VPN', 'ENTERPRISE_APP', 'DEV_TOOLS', 'OTHER'])
        .default('OTHER'),
      licenseType: z
        .enum(['PER_USER', 'PER_DEVICE', 'SUBSCRIPTION', 'PERPETUAL', 'VOLUME', 'OPEN_SOURCE'])
        .default('SUBSCRIPTION'),
      licenseKey: optionalText(80),
      totalLicenses: z.coerce.number().int().min(0).max(100000),
      purchaseDate: optionalDate,
      expiryDate: optionalDate,
      renewalDate: optionalDate,
      vendor: optionalText(120),
      costPerLicense: z.union([z.coerce.number().nonnegative(), z.literal(''), z.null()]).transform((v) => (v === '' || v === null ? null : Number(v))).optional(),
      licenseStatus: z.enum(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'RETIRED']).default('ACTIVE'),
      notes: optionalText(2000),
    })
    .strict(),
};

export const updateSoftwareSchema = {
  params: softwareIdParamSchema.params,
  body: createSoftwareSchema.body.partial().strict(),
};

export const assignSoftwareSchema = {
  params: softwareIdParamSchema.params,
  body: z
    .object({
      userId: z.coerce.number().int().positive().nullable().optional(),
      assetId: z.coerce.number().int().positive().nullable().optional(),
      expiryDate: optionalDate,
      notes: optionalText(300),
    })
    .strict()
    .refine((d) => Boolean(d.userId || d.assetId), {
      message: 'Assign software to an employee and/or a device.',
    }),
};

export const revokeSoftwareSchema = {
  params: assignmentIdParamSchema.params,
  body: z
    .object({
      notes: optionalText(300),
    })
    .strict(),
};

import { z } from 'zod';
import {
  ALL_ASSET_CATEGORIES,
  ALL_ASSET_STATUSES,
  RETURN_NEXT_STATUSES,
} from '../constants/assetStates.js';

const optionalDateString = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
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

const specsSchema = z
  .record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean(), z.null()]))
  .nullable()
  .optional();

export const assetIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Asset ID must be a positive integer.'),
  }),
};

export const listAssetsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum(['created_at', 'asset_tag', 'asset_name', 'category', 'status', 'warranty_expiry']).optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
    category: z.enum(ALL_ASSET_CATEGORIES).optional(),
    status: z.enum(ALL_ASSET_STATUSES).optional(),
    location: z.string().trim().max(120).optional(),
    warrantyExpiringDays: z.coerce.number().int().min(1).max(365).optional(),
    search: z.string().trim().max(100).optional(),
  }),
};

export const myAssetsSchema = {
  query: z.object({
    includeHistory: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
};

const optionalNumber = z
  .union([z.coerce.number().nonnegative(), z.literal(''), z.null()])
  .transform((v) => (v === '' || v === null ? null : Number(v)))
  .optional();

export const createAssetSchema = {
  body: z
    .object({
      assetName: z.string().trim().min(2, 'Asset name is required.').max(150),
      hostname: optionalText(120),
      category: z.enum(ALL_ASSET_CATEGORIES),
      brand: z.string().trim().min(1, 'Brand is required.').max(80),
      manufacturer: optionalText(80),
      model: z.string().trim().min(1, 'Model is required.').max(100),
      serialNumber: z.string().trim().min(2, 'Serial number is required.').max(120),
      purchaseDate: optionalDateString,
      purchaseCost: optionalNumber,
      warrantyExpiry: optionalDateString,
      vendor: optionalText(120),
      location: optionalText(120),
      department: optionalText(100),
      specifications: specsSchema,
      notes: optionalText(2000),
    })
    .strict(),
};

export const updateAssetSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      assetName: z.string().trim().min(2).max(150).optional(),
      hostname: optionalText(120),
      category: z.enum(ALL_ASSET_CATEGORIES).optional(),
      brand: z.string().trim().min(1).max(80).optional(),
      manufacturer: optionalText(80),
      model: z.string().trim().min(1).max(100).optional(),
      serialNumber: z.string().trim().min(2).max(120).optional(),
      status: z.enum(ALL_ASSET_STATUSES).optional(),
      purchaseDate: optionalDateString,
      purchaseCost: optionalNumber,
      warrantyExpiry: optionalDateString,
      vendor: optionalText(120),
      location: optionalText(120),
      department: optionalText(100),
      specifications: specsSchema,
      notes: optionalText(2000),
    })
    .strict()
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update.',
    }),
};

export const assignAssetSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      userId: z.coerce.number().int().positive('Select a valid employee.'),
      conditionOut: optionalText(255),
      accessories: optionalText(500),
      notes: optionalText(1000),
    })
    .strict(),
};

export const transferAssetSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      newUserId: z.coerce.number().int().positive('Select a valid receiving employee.'),
      department: optionalText(100),
      location: optionalText(120),
      conditionNote: optionalText(255),
      accessories: optionalText(500),
      notes: optionalText(1000),
    })
    .strict(),
};

export const hardwareSpecsSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      processor: optionalText(160),
      ram: optionalText(60),
      storageCapacity: optionalText(60),
      storageType: optionalText(40),
      graphicsCard: optionalText(120),
      motherboard: optionalText(120),
      macAddress: optionalText(40),
      ipAddress: optionalText(45),
      biosVersion: optionalText(80),
      deviceArchitecture: optionalText(40),
    })
    .strict(),
};

export const osInfoSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      operatingSystem: optionalText(100),
      windowsEdition: optionalText(80),
      windowsVersion: optionalText(60),
      osBuild: optionalText(60),
      productKeyStatus: z.enum(['UNKNOWN', 'OEM_EMBEDDED', 'VOLUME_LICENSE', 'RETAIL', 'UNLICENSED']).default('UNKNOWN'),
      productKey: optionalText(40),
      productKeyMasked: optionalText(30),
      activationStatus: z.enum(['UNKNOWN', 'ACTIVATED', 'PENDING', 'EXPIRED', 'UNLICENSED']).default('UNKNOWN'),
      osInstallDate: optionalDateString,
    })
    .strict(),
};

export const networkInfoSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      hostname: optionalText(120),
      domainName: optionalText(120),
      ipAddress: optionalText(45),
      macAddress: optionalText(40),
      dnsServer: optionalText(120),
      gateway: optionalText(45),
      networkAdapter: optionalText(150),
      connectionType: z.enum(['UNKNOWN', 'ETHERNET', 'WIFI', 'BOTH', 'CELLULAR']).default('UNKNOWN'),
      vpnStatus: z.enum(['UNKNOWN', 'CONNECTED', 'DISCONNECTED', 'NOT_CONFIGURED']).default('UNKNOWN'),
      lastNetworkCheck: optionalText(40),
      lastDeviceCheckin: optionalText(40),
    })
    .strict(),
};

export const securityInfoSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      localAdminAccount: optionalText(80),
      localAdminStatus: z.enum(['UNKNOWN', 'ENABLED', 'DISABLED', 'NOT_MANAGED']).default('UNKNOWN'),
      lapsEnabled: z.boolean().default(false),
      lapsManagementStatus: z.enum(['NOT_CONFIGURED', 'MANAGED_LOCAL', 'MANAGED_AD', 'MANAGED_ENTRA', 'ERROR']).default('NOT_CONFIGURED'),
      lapsLastRotatedAt: optionalText(40),
      lapsPasswordExpiry: optionalText(40),
      bitlockerStatus: z.enum(['UNKNOWN', 'ENCRYPTED', 'NOT_ENCRYPTED', 'SUSPENDED']).default('UNKNOWN'),
      antivirusStatus: z.enum(['UNKNOWN', 'HEALTHY', 'OUTDATED', 'DISABLED']).default('UNKNOWN'),
      complianceStatus: z.enum(['UNKNOWN', 'COMPLIANT', 'NON_COMPLIANT', 'GRACE_PERIOD']).default('UNKNOWN'),
      lapsAuthorizedRoles: z.string().trim().max(100).optional(),
      notes: optionalText(1000),
    })
    .strict(),
};

export const maintenanceSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      maintenanceType: z.enum(['PREVENTIVE', 'REPAIR', 'UPGRADE', 'WARRANTY_CLAIM', 'INSPECTION', 'RETIREMENT', 'TRANSFER']),
      summary: z.string().trim().min(3).max(200),
      details: optionalText(2000),
      vendor: optionalText(120),
      cost: optionalNumber,
      performedAt: optionalText(40),
      nextDueDate: optionalDateString,
    })
    .strict(),
};

export const lapsActionSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      reason: z.string().trim().min(5, 'Provide a reason for this privileged LAPS action.').max(300),
      allowSimulation: z.boolean().optional().default(false),
    })
    .strict(),
};

export const returnAssetSchema = {
  params: assetIdParamSchema.params,
  body: z
    .object({
      conditionIn: optionalText(255),
      nextStatus: z.enum(RETURN_NEXT_STATUSES).default('AVAILABLE'),
      notes: optionalText(1000),
    })
    .strict(),
};

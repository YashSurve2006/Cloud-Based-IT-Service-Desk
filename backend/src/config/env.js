import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanFromEnv = (defaultValue) =>
  z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined || val === '') return defaultValue;
      return val.toLowerCase() === 'true' || val === '1';
    });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    HOST: z.string().min(1).default('127.0.0.1'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    TRUST_PROXY: booleanFromEnv(false),
    FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL').default('http://localhost:5173'),

    DB_HOST: z.string().min(1, 'DB_HOST is required'),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
    DB_NAME: z.string().min(1, 'DB_NAME is required'),
    DB_USER: z.string().min(1, 'DB_USER is required'),
    DB_PASSWORD: z.string().default(''),
    DB_SSL: booleanFromEnv(false),
    DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(50).default(10),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRES_IN: z.string().min(2).default('15m'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(30).default(7),

    COOKIE_NAME: z.string().min(1).default('itdesk_rt'),
    COOKIE_SECURE: booleanFromEnv(false),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_DOMAIN: z.string().optional().default(''),

    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

    // Phase 6 — Attachment storage & optional AWS integrations
    FILE_STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    LOCAL_UPLOAD_DIR: z.string().min(1).default('storage/uploads'),
    MAX_ATTACHMENT_SIZE_MB: z.coerce.number().int().min(1).max(25).default(10),

    AWS_REGION: z.string().trim().default('ap-southeast-2'),
    AWS_S3_ENABLED: booleanFromEnv(false),
    AWS_S3_BUCKET: z.string().trim().default(''),
    AWS_SNS_ENABLED: booleanFromEnv(false),
    AWS_SNS_TOPIC_ARN: z.string().trim().default(''),
    AWS_SNS_CRITICAL_TOPIC_ARN: z.string().trim().default(''),

    // Phase 7 — Optional Enterprise Directory, Entra ID / Graph & Windows LAPS connectors
    AD_CONNECTOR_ENABLED: booleanFromEnv(false),
    AD_DEV_SIMULATION_MODE: booleanFromEnv(false),
    AD_DOMAIN: z.string().trim().default(''),
    AD_LDAP_URL: z.string().trim().default(''),
    AD_BASE_DN: z.string().trim().default(''),
    AD_SERVICE_ACCOUNT: z.string().trim().default(''),

    ENTRA_GRAPH_ENABLED: booleanFromEnv(false),
    ENTRA_TENANT_ID: z.string().trim().default(''),
    ENTRA_CLIENT_ID: z.string().trim().default(''),
    ENTRA_CLIENT_SECRET: z.string().trim().default(''),

    LAPS_CONNECTOR_ENABLED: booleanFromEnv(false),
    LAPS_CONNECTOR_ENDPOINT: z.string().trim().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.DB_PASSWORD) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DB_PASSWORD'],
        message: 'DB_PASSWORD is required in production',
      });
    }
    if (data.NODE_ENV === 'production' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in production',
      });
    }
    if (data.COOKIE_SAMESITE === 'none' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAMESITE=none',
      });
    }
    if (data.NODE_ENV !== 'test' && data.BCRYPT_SALT_ROUNDS < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['BCRYPT_SALT_ROUNDS'],
        message: 'BCRYPT_SALT_ROUNDS must be at least 10 outside tests',
      });
    }
    if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET',
      });
    }
  });

const LEGACY_AWS_ENV_ALIASES = Object.freeze([
  ['AWS_S3_ENABLED', 'S3_ENABLED'],
  ['AWS_S3_BUCKET', 'S3_BUCKET_NAME'],
  ['AWS_SNS_ENABLED', 'SNS_ENABLED'],
  ['AWS_SNS_TOPIC_ARN', 'SNS_TICKET_TOPIC_ARN'],
  ['AWS_SNS_CRITICAL_TOPIC_ARN', 'SNS_CRITICAL_TOPIC_ARN'],
]);

export function normalizeEnv(rawEnv = process.env) {
  const normalized = { ...rawEnv };
  for (const [canonical, legacy] of LEGACY_AWS_ENV_ALIASES) {
    const canonicalUnset = normalized[canonical] === undefined || normalized[canonical] === '';
    const legacySet = normalized[legacy] !== undefined && normalized[legacy] !== '';
    if (canonicalUnset && legacySet) {
      normalized[canonical] = normalized[legacy];
    }
  }
  return normalized;
}

const parsed = envSchema.safeParse(normalizeEnv(process.env));

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${formatted}`);
}

export const env = Object.freeze(parsed.data);

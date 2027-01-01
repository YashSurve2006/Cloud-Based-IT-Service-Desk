import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../../config/env.js';
import { LocalStorageProvider } from './localStorage.provider.js';
import { S3StorageProvider } from './s3Storage.provider.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..', '..', '..');

let cachedProviders = null;

export function resolveLocalUploadBaseDir() {
  return path.isAbsolute(env.LOCAL_UPLOAD_DIR)
    ? env.LOCAL_UPLOAD_DIR
    : path.resolve(backendRoot, env.LOCAL_UPLOAD_DIR);
}

export function getStorageProviders() {
  if (!cachedProviders) {
    cachedProviders = {
      local: new LocalStorageProvider(resolveLocalUploadBaseDir()),
      s3: new S3StorageProvider({
        region: env.AWS_REGION,
        bucket: env.AWS_S3_BUCKET,
      }),
    };
  }
  return cachedProviders;
}

export function getActiveStorageProvider() {
  const providers = getStorageProviders();
  if (env.FILE_STORAGE_PROVIDER === 's3' && env.AWS_S3_ENABLED && env.AWS_S3_BUCKET) {
    return providers.s3;
  }
  return providers.local;
}

export function getProviderByName(name) {
  const providers = getStorageProviders();
  return name === 's3' ? providers.s3 : providers.local;
}

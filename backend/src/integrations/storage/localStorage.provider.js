import fs from 'node:fs';
import path from 'node:path';
import { resolveSafeLocalPath } from '../../utils/fileSecurity.js';

export class LocalStorageProvider {
  constructor(baseDir) {
    this.name = 'local';
    this.baseDir = path.resolve(baseDir);
    this.bucketLabel = 'local';
  }

  async ensureReady() {
    await fs.promises.mkdir(this.baseDir, { recursive: true });
  }

  async putFromTempFile({ tempFilePath, storageKey }) {
    const targetPath = resolveSafeLocalPath(this.baseDir, storageKey);
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });

    try {
      await fs.promises.rename(tempFilePath, targetPath);
    } catch (err) {
      if (err?.code === 'EXDEV') {
        await fs.promises.copyFile(tempFilePath, targetPath);
        await fs.promises.unlink(tempFilePath);
      } else {
        throw err;
      }
    }

    return {
      provider: 'local',
      bucket: this.bucketLabel,
      key: storageKey,
    };
  }

  async createDownload({ storageKey }) {
    const targetPath = resolveSafeLocalPath(this.baseDir, storageKey);
    await fs.promises.access(targetPath, fs.constants.R_OK);
    return {
      mode: 'stream',
      stream: fs.createReadStream(targetPath),
    };
  }

  async deleteObject({ storageKey }) {
    const targetPath = resolveSafeLocalPath(this.baseDir, storageKey);
    try {
      await fs.promises.unlink(targetPath);
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
  }
}

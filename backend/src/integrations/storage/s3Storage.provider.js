import fs from 'node:fs';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { buildContentDisposition } from '../../utils/fileSecurity.js';

export class S3StorageProvider {
  constructor({ region, bucket, client = null }) {
    this.name = 's3';
    this.region = region;
    this.bucket = bucket;
    this.bucketLabel = bucket;
    this.client = client;
  }

  getClient() {
    if (!this.bucket) {
      throw new Error('AWS_S3_BUCKET is not configured.');
    }
    if (!this.client) {
      this.client = new S3Client({ region: this.region });
    }
    return this.client;
  }

  async ensureReady() {
    this.getClient();
  }

  async putFromTempFile({ tempFilePath, storageKey, mimeType, sha256 }) {
    const client = this.getClient();
    let streamError = null;
    const stream = fs.createReadStream(tempFilePath);
    stream.on('error', (err) => {
      streamError = err;
    });
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: stream,
          ContentType: mimeType,
          ServerSideEncryption: 'AES256',
          Metadata: sha256 ? { sha256 } : undefined,
        })
      );
      if (streamError) throw streamError;
    } finally {
      if (!stream.destroyed) {
        stream.destroy();
      }
      await fs.promises.unlink(tempFilePath).catch(() => {});
    }

    return {
      provider: 's3',
      bucket: this.bucket,
      key: storageKey,
    };
  }

  async createDownload({ storageKey, originalName, mimeType, expiresInSeconds = 300 }) {
    const client = this.getClient();
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ResponseContentDisposition: buildContentDisposition(originalName),
      ResponseContentType: mimeType,
    });
    const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
    return {
      mode: 'presigned_url',
      downloadUrl: url,
      expiresInSeconds,
    };
  }

  async deleteObject({ storageKey }) {
    const client = this.getClient();
    await client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
  }
}

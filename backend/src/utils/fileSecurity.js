import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Strictly allowlisted safe document/image types for Phase 6
export const ALLOWED_FILE_TYPES = Object.freeze({
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.txt': ['text/plain'],
});

export const ALLOWED_EXTENSIONS = Object.freeze(Object.keys(ALLOWED_FILE_TYPES));

export function sanitizeDisplayFilename(rawName) {
  const base = path.basename(String(rawName || 'attachment'));
  const cleaned = base
    .replace(/[\r\n\t\0]/g, '')
    .replace(/[^\w.\- ()]/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim();
  return (cleaned || 'attachment').slice(0, 200);
}

export function getSafeExtension(rawName) {
  const ext = path.extname(path.basename(String(rawName || ''))).toLowerCase();
  return ALLOWED_EXTENSIONS.includes(ext) ? ext : null;
}

export function isAllowedMimeForExt(ext, mimeType) {
  const allowed = ALLOWED_FILE_TYPES[ext];
  if (!allowed) return false;
  return allowed.includes(String(mimeType || '').toLowerCase());
}

export function buildStorageKey(ticketId, ext) {
  const numericId = Number(ticketId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error('Invalid ticket ID for storage key');
  }
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error('Unsupported file extension for storage key');
  }
  return `tickets/${numericId}/${crypto.randomUUID()}${ext}`;
}

export function resolveSafeLocalPath(baseDir, storageKey) {
  if (!storageKey || typeof storageKey !== 'string' || storageKey.includes('\0')) {
    throw new Error('Invalid storage key');
  }
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, storageKey);
  if (!resolved.startsWith(`${normalizedBase}${path.sep}`)) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

function bufferMatchesMagic(ext, header) {
  if (!header || header.length === 0) return false;
  if (ext === '.pdf') {
    // %PDF-
    return header.length >= 4 && header.slice(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.png') {
    // 89 50 4E 47 0D 0A 1A 0A
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return header.length >= 8 && header.subarray(0, 8).equals(sig);
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    // FF D8 FF
    return header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (ext === '.txt') {
    // Reject obvious binary files (NUL byte) or disguised executables
    return !header.includes(0x00);
  }
  return false;
}

export async function verifyFileMagicAndHash(filePath, ext) {
  const fd = await fs.promises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await fd.read(header, 0, 16, 0);
    if (bytesRead === 0) {
      return { valid: false, reason: 'EMPTY_FILE', sha256: null };
    }
    if (!bufferMatchesMagic(ext, header.subarray(0, bytesRead))) {
      return { valid: false, reason: 'SIGNATURE_MISMATCH', sha256: null };
    }
  } finally {
    await fd.close();
  }

  const sha256 = await new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });

  return { valid: true, sha256 };
}

export function buildContentDisposition(originalName) {
  const safe = sanitizeDisplayFilename(originalName).replace(/"/g, "'");
  return `attachment; filename="${safe}"`;
}

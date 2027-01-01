import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { resolveLocalUploadBaseDir } from '../integrations/storage/storageFactory.js';
import { ApiError } from '../utils/ApiError.js';
import { getSafeExtension, isAllowedMimeForExt } from '../utils/fileSecurity.js';

export function getTempUploadDir() {
  return path.join(resolveLocalUploadBaseDir(), '.tmp');
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const tmpDir = getTempUploadDir();
    fs.mkdir(tmpDir, { recursive: true }, (err) => {
      cb(err, tmpDir);
    });
  },
  filename: (_req, _file, cb) => {
    cb(null, `${crypto.randomUUID()}.upload`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = getSafeExtension(file.originalname);
  if (!ext) {
    return cb(
      ApiError.badRequest(
        'Unsupported file type. Allowed formats: PDF, PNG, JPG/JPEG, and TXT.',
        [{ field: 'file', message: 'Only PDF, PNG, JPG/JPEG, and TXT files are allowed.' }],
        ERROR_CODES.VALIDATION_ERROR
      )
    );
  }
  if (!isAllowedMimeForExt(ext, file.mimetype)) {
    return cb(
      ApiError.badRequest(
        'File MIME type does not match its extension.',
        [{ field: 'file', message: `Unexpected MIME type "${file.mimetype}" for ${ext} file.` }],
        ERROR_CODES.VALIDATION_ERROR
      )
    );
  }
  return cb(null, true);
}

const maxFileSizeBytes = env.MAX_ATTACHMENT_SIZE_MB * 1024 * 1024;

const multerInstance = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxFileSizeBytes,
    files: 1,
    fields: 5,
  },
});

export function uploadSingleAttachment(req, res, next) {
  multerInstance.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new ApiError(
            413,
            ERROR_CODES.VALIDATION_ERROR,
            `File exceeds the maximum allowed size of ${env.MAX_ATTACHMENT_SIZE_MB} MB.`
          )
        );
      }
      return next(ApiError.badRequest(`Upload error: ${err.message}`, undefined, ERROR_CODES.VALIDATION_ERROR));
    }
    return next(err);
  });
}

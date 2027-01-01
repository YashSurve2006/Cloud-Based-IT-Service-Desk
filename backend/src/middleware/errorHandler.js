import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export function errorHandler(err, req, res, _next) {
  let statusCode = err?.statusCode || 500;
  let code = err?.code || ERROR_CODES.INTERNAL_ERROR;
  let message = err?.isOperational ? err.message : 'An unexpected server error occurred.';
  let details = err?.details;

  if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = 'Malformed JSON request body.';
  } else if (err?.type === 'entity.too.large') {
    statusCode = 413;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'Request payload exceeds the maximum allowed size.';
  } else if (err?.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    code = ERROR_CODES.CONFLICT;
    message = 'A record with the provided unique value already exists.';
  } else if (err?.code === 'ER_NO_REFERENCED_ROW_2') {
    statusCode = 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = 'Referenced record does not exist.';
  } else if (err?.name === 'ZodError') {
    statusCode = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'Request validation failed.';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'root',
      message: issue.message,
    }));
  }

  if (statusCode >= 500) {
    logger.error(
      {
        requestId: req.id,
        errName: err?.name,
        errCode: err?.code,
        errMessage: env.NODE_ENV === 'production' ? 'Internal error' : err?.message,
        stack: env.NODE_ENV === 'production' ? undefined : err?.stack,
        method: req.method,
        path: req.originalUrl.split('?')[0],
      },
      'Unhandled server error'
    );
  }

  const errorPayload = {
    code,
    message,
    requestId: req.id,
  };
  if (details !== undefined) {
    errorPayload.details = details;
  }

  res.status(statusCode).json({
    success: false,
    error: errorPayload,
  });
}

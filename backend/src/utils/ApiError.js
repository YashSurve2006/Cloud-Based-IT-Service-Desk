import { ERROR_CODES } from '../constants/errorCodes.js';

export class ApiError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code || ERROR_CODES.INTERNAL_ERROR;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message, details, code = ERROR_CODES.BAD_REQUEST) {
    return new ApiError(400, code, message, details);
  }

  static unauthorized(message = 'Authentication required.', code = ERROR_CODES.UNAUTHENTICATED) {
    return new ApiError(401, code, message);
  }

  static forbidden(message = 'You do not have permission to perform this action.', code = ERROR_CODES.FORBIDDEN) {
    return new ApiError(403, code, message);
  }

  static notFound(message = 'Requested resource was not found.') {
    return new ApiError(404, ERROR_CODES.NOT_FOUND, message);
  }

  static conflict(message, code = ERROR_CODES.CONFLICT) {
    return new ApiError(409, code, message);
  }

  static serviceUnavailable(message = 'Service temporarily unavailable.') {
    return new ApiError(503, ERROR_CODES.SERVICE_UNAVAILABLE, message);
  }
}

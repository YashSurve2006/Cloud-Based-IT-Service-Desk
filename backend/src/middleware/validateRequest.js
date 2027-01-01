import { ERROR_CODES } from '../constants/errorCodes.js';
import { ApiError } from '../utils/ApiError.js';

export function validateRequest(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body ?? {});
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query ?? {});
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params ?? {});
      }
      next();
    } catch (err) {
      if (err?.name === 'ZodError') {
        const details = err.issues.map((issue) => ({
          field: issue.path.join('.') || 'root',
          message: issue.message,
        }));
        return next(ApiError.badRequest('Request validation failed.', details, ERROR_CODES.VALIDATION_ERROR));
      }
      return next(err);
    }
  };
}

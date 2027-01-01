import { ERROR_CODES } from '../constants/errorCodes.js';
import { ApiError } from '../utils/ApiError.js';

export function requirePasswordChanged(req, _res, next) {
  if (req.user?.mustChangePassword) {
    return next(
      ApiError.forbidden(
        'Password change is required before accessing this resource.',
        ERROR_CODES.PASSWORD_CHANGE_REQUIRED
      )
    );
  }
  return next();
}

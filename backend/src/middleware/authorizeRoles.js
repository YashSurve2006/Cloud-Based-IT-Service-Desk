import { ApiError } from '../utils/ApiError.js';

export function authorizeRoles(...allowedRoles) {
  const allowedSet = new Set(allowedRoles);

  return (req, _res, next) => {
    if (!req.user || !req.user.roleCode) {
      return next(ApiError.unauthorized());
    }
    if (!allowedSet.has(req.user.roleCode)) {
      return next(ApiError.forbidden('You do not have permission to access this resource.'));
    }
    return next();
  };
}

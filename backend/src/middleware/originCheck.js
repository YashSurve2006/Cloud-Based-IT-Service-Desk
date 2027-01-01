import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function verifyCookieOrigin(req, _res, next) {
  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  let allowedOrigin;
  try {
    allowedOrigin = new URL(env.FRONTEND_URL).origin;
  } catch {
    allowedOrigin = env.FRONTEND_URL;
  }

  if (origin !== allowedOrigin) {
    return next(ApiError.forbidden('Cross-origin cookie request rejected.'));
  }

  return next();
}

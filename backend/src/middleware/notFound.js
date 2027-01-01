import { ERROR_CODES } from '../constants/errorCodes.js';

export function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: ERROR_CODES.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl.split('?')[0]} was not found.`,
      requestId: req.id,
    },
  });
}

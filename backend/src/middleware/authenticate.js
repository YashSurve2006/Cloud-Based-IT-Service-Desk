import { ERROR_CODES } from '../constants/errorCodes.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { toSafeUser } from '../utils/userMapper.js';
import * as userRepository from '../repositories/user.repository.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Authentication token is missing.', ERROR_CODES.UNAUTHENTICATED);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw ApiError.unauthorized('Authentication token is missing.', ERROR_CODES.UNAUTHENTICATED);
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Access token has expired.', ERROR_CODES.TOKEN_EXPIRED);
      }
      throw ApiError.unauthorized('Invalid authentication token.', ERROR_CODES.UNAUTHENTICATED);
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw ApiError.unauthorized('Invalid authentication token.', ERROR_CODES.UNAUTHENTICATED);
    }

    const row = await userRepository.findByIdWithRole(userId);
    if (!row || !row.is_active) {
      throw ApiError.unauthorized('Account is inactive or no longer exists.', ERROR_CODES.UNAUTHENTICATED);
    }

    req.user = toSafeUser(row);
    req.auth = { tokenIssuedAt: payload.iat ?? null };
    return next();
  } catch (err) {
    return next(err);
  }
}

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function generateOpaqueToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashRefreshToken(rawToken) {
  return crypto
    .createHmac('sha256', env.JWT_REFRESH_SECRET)
    .update(String(rawToken))
    .digest('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.roleCode,
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      algorithm: 'HS256',
      issuer: 'it-service-desk-api',
      audience: 'it-service-desk-web',
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: 'it-service-desk-api',
    audience: 'it-service-desk-web',
  });
}

export function getRefreshTokenCookieOptions() {
  const maxAge = env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
    maxAge,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function getClearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

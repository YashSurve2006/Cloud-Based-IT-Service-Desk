import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getClearRefreshCookieOptions, getRefreshTokenCookieOptions } from '../utils/tokens.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export const login = asyncHandler(async (req, res) => {
  const { accessToken, rawRefreshToken, user } = await authService.login({
    email: req.body.email,
    password: req.body.password,
    ...getRequestContext(req),
  });

  res.cookie(env.COOKIE_NAME, rawRefreshToken, getRefreshTokenCookieOptions());
  sendSuccess(res, 200, { accessToken, user });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[env.COOKIE_NAME] || null;
  try {
    const { accessToken, rawRefreshToken: newRefreshToken, user } = await authService.refreshSession({
      rawRefreshToken,
      ...getRequestContext(req),
    });

    res.cookie(env.COOKIE_NAME, newRefreshToken, getRefreshTokenCookieOptions());
    sendSuccess(res, 200, { accessToken, user });
  } catch (err) {
    res.clearCookie(env.COOKIE_NAME, getClearRefreshCookieOptions());
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[env.COOKIE_NAME] || null;
  const result = await authService.logout({
    rawRefreshToken,
    actor: req.user || null,
    ...getRequestContext(req),
  });

  res.clearCookie(env.COOKIE_NAME, getClearRefreshCookieOptions());
  sendSuccess(res, 200, result);
});

export const logoutAll = asyncHandler(async (req, res) => {
  const result = await authService.logoutAll({
    actor: req.user,
    ...getRequestContext(req),
  });

  res.clearCookie(env.COOKIE_NAME, getClearRefreshCookieOptions());
  sendSuccess(res, 200, result);
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user.id);
  sendSuccess(res, 200, { user });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateOwnProfile({
    actor: req.user,
    fields: req.body,
    ...getRequestContext(req),
  });
  sendSuccess(res, 200, { user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { changed, accessToken, rawRefreshToken, user } = await authService.changePassword({
    actor: req.user,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ...getRequestContext(req),
  });

  res.cookie(env.COOKIE_NAME, rawRefreshToken, getRefreshTokenCookieOptions());
  sendSuccess(res, 200, { changed, accessToken, user });
});

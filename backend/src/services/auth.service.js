import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as refreshTokenRepository from '../repositories/refreshToken.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { generateOpaqueToken, hashRefreshToken, signAccessToken } from '../utils/tokens.js';
import { toSafeUser } from '../utils/userMapper.js';

// Precomputed dummy bcrypt hash (computed lazily once) to equalize login timing for unknown emails
let dummyHashPromise = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('dummy-timing-equalizer-value', env.BCRYPT_SALT_ROUNDS);
  }
  return dummyHashPromise;
}

function computeRefreshExpiry() {
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + env.REFRESH_TOKEN_DAYS);
  return expiresAt;
}

export async function login({ email, password, ipAddress, userAgent }) {
  const userRow = await userRepository.findByEmailForAuth(email);

  if (!userRow) {
    await bcrypt.compare(password, await getDummyHash());
    await activityLogRepository.recordActivity({
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      description: 'Failed login attempt for unknown account.',
      metadata: { reason: 'UNKNOWN_EMAIL' },
      ipAddress,
      userAgent,
    });
    throw ApiError.unauthorized('Invalid email or password.', ERROR_CODES.INVALID_CREDENTIALS);
  }

  const passwordValid = await bcrypt.compare(password, userRow.password_hash);
  if (!passwordValid) {
    await activityLogRepository.recordActivity({
      actorId: Number(userRow.id),
      actorRole: userRow.role_code,
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      entityId: Number(userRow.id),
      description: 'Failed login attempt due to invalid password.',
      metadata: { reason: 'BAD_PASSWORD' },
      ipAddress,
      userAgent,
    });
    throw ApiError.unauthorized('Invalid email or password.', ERROR_CODES.INVALID_CREDENTIALS);
  }

  if (!userRow.is_active) {
    await activityLogRepository.recordActivity({
      actorId: Number(userRow.id),
      actorRole: userRow.role_code,
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      entityId: Number(userRow.id),
      description: 'Blocked login attempt for inactive account.',
      metadata: { reason: 'ACCOUNT_INACTIVE' },
      ipAddress,
      userAgent,
    });
    throw ApiError.unauthorized('Invalid email or password.', ERROR_CODES.INVALID_CREDENTIALS);
  }

  const safeUser = toSafeUser(userRow);
  const rawRefreshToken = generateOpaqueToken();
  const refreshHash = hashRefreshToken(rawRefreshToken);
  const expiresAt = computeRefreshExpiry();

  await withTransaction(async (conn) => {
    await refreshTokenRepository.createToken(
      {
        userId: safeUser.id,
        tokenHash: refreshHash,
        expiresAt,
        userAgent,
        ipAddress,
      },
      conn
    );
    await userRepository.updateLastLogin(safeUser.id, conn);
    await activityLogRepository.recordActivity(
      {
        actorId: safeUser.id,
        actorRole: safeUser.roleCode,
        action: 'LOGIN_SUCCESS',
        entityType: 'AUTH',
        entityId: safeUser.id,
        description: `User ${safeUser.employeeCode} signed in.`,
        ipAddress,
        userAgent,
      },
      conn
    );
  });

  const refreshedRow = await userRepository.findByIdWithRole(safeUser.id);
  const finalUser = toSafeUser(refreshedRow);
  const accessToken = signAccessToken(finalUser);

  return {
    accessToken,
    rawRefreshToken,
    user: finalUser,
  };
}

export async function refreshSession({ rawRefreshToken, ipAddress, userAgent }) {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized('Refresh token is missing.', ERROR_CODES.UNAUTHENTICATED);
  }

  const incomingHash = hashRefreshToken(rawRefreshToken);

  const txResult = await withTransaction(async (conn) => {
    const tokenRow = await refreshTokenRepository.findByHashForUpdate(incomingHash, conn);
    if (!tokenRow) {
      return { status: 'NOT_FOUND' };
    }

    const userId = Number(tokenRow.user_id);

    // Reuse detection: presenting a previously revoked/rotated token invalidates all active sessions
    if (tokenRow.revoked_at !== null) {
      await refreshTokenRepository.revokeAllForUser(userId, conn);
      await activityLogRepository.recordActivity(
        {
          actorId: userId,
          action: 'TOKEN_REUSE_DETECTED',
          entityType: 'AUTH',
          entityId: userId,
          description: 'Revoked refresh token was reused; all active sessions revoked.',
          ipAddress,
          userAgent,
        },
        conn
      );
      return { status: 'REUSED' };
    }

    if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
      await refreshTokenRepository.revokeByHash(incomingHash, conn);
      return { status: 'EXPIRED' };
    }

    const userRow = await userRepository.findByIdWithRole(userId, conn);
    if (!userRow || !userRow.is_active) {
      await refreshTokenRepository.revokeAllForUser(userId, conn);
      return { status: 'INACTIVE' };
    }

    const newRawToken = generateOpaqueToken();
    const newHash = hashRefreshToken(newRawToken);
    const expiresAt = computeRefreshExpiry();

    await refreshTokenRepository.markRotated(Number(tokenRow.id), newHash, conn);
    await refreshTokenRepository.createToken(
      {
        userId,
        tokenHash: newHash,
        expiresAt,
        userAgent,
        ipAddress,
      },
      conn
    );

    const safeUser = toSafeUser(userRow);
    return {
      status: 'OK',
      newRawToken,
      user: safeUser,
    };
  });

  if (txResult.status !== 'OK') {
    if (txResult.status === 'EXPIRED') {
      throw ApiError.unauthorized('Refresh session has expired. Please sign in again.', ERROR_CODES.TOKEN_EXPIRED);
    }
    throw ApiError.unauthorized('Invalid or revoked refresh session.', ERROR_CODES.UNAUTHENTICATED);
  }

  return {
    accessToken: signAccessToken(txResult.user),
    rawRefreshToken: txResult.newRawToken,
    user: txResult.user,
  };
}

export async function logout({ rawRefreshToken, actor, ipAddress, userAgent }) {
  if (rawRefreshToken) {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await refreshTokenRepository.revokeByHash(tokenHash);
  }

  if (actor) {
    await activityLogRepository.recordActivity({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'LOGOUT',
      entityType: 'AUTH',
      entityId: actor.id,
      description: `User ${actor.employeeCode} signed out.`,
      ipAddress,
      userAgent,
    });
  }

  return { loggedOut: true };
}

export async function logoutAll({ actor, ipAddress, userAgent }) {
  const revokedCount = await withTransaction(async (conn) => {
    const count = await refreshTokenRepository.revokeAllForUser(actor.id, conn);
    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'LOGOUT_ALL',
        entityType: 'AUTH',
        entityId: actor.id,
        description: `User ${actor.employeeCode} revoked all active sessions (${count}).`,
        metadata: { revokedCount: count },
        ipAddress,
        userAgent,
      },
      conn
    );
    return count;
  });

  return { revokedCount };
}

export async function getCurrentUser(userId) {
  const row = await userRepository.findByIdWithRole(userId);
  if (!row || !row.is_active) {
    throw ApiError.unauthorized('Account is inactive or no longer exists.');
  }
  return toSafeUser(row);
}

export async function updateOwnProfile({ actor, fields, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    await userRepository.updateUserById(actor.id, fields, conn);
    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'PROFILE_UPDATED',
        entityType: 'USER',
        entityId: actor.id,
        description: `User ${actor.employeeCode} updated profile details.`,
        metadata: { fields: Object.keys(fields) },
        ipAddress,
        userAgent,
      },
      conn
    );
    return userRepository.findByIdWithRole(actor.id, conn);
  });

  return toSafeUser(updated);
}

export async function changePassword({ actor, currentPassword, newPassword, ipAddress, userAgent }) {
  const authRow = await userRepository.findByIdForAuth(actor.id);
  if (!authRow || !authRow.is_active) {
    throw ApiError.unauthorized('Account is inactive or no longer exists.');
  }

  const matches = await bcrypt.compare(currentPassword, authRow.password_hash);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect.', undefined, ERROR_CODES.INVALID_CREDENTIALS);
  }

  const newHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
  const newRawRefreshToken = generateOpaqueToken();
  const newRefreshHash = hashRefreshToken(newRawRefreshToken);
  const expiresAt = computeRefreshExpiry();

  const updatedUser = await withTransaction(async (conn) => {
    await userRepository.updatePassword(actor.id, newHash, false, conn);
    await refreshTokenRepository.revokeAllForUser(actor.id, conn);
    await refreshTokenRepository.createToken(
      {
        userId: actor.id,
        tokenHash: newRefreshHash,
        expiresAt,
        userAgent,
        ipAddress,
      },
      conn
    );
    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'PASSWORD_CHANGED',
        entityType: 'AUTH',
        entityId: actor.id,
        description: `User ${actor.employeeCode} changed their password and rotated sessions.`,
        ipAddress,
        userAgent,
      },
      conn
    );
    return userRepository.findByIdWithRole(actor.id, conn);
  });

  const safeUser = toSafeUser(updatedUser);
  return {
    changed: true,
    accessToken: signAccessToken(safeUser),
    rawRefreshToken: newRawRefreshToken,
    user: safeUser,
  };
}

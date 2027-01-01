import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { ROLES } from '../constants/roles.js';
import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as refreshTokenRepository from '../repositories/refreshToken.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';
import { toSafeUser } from '../utils/userMapper.js';

export async function listUsers(query) {
  const { page, limit, offset, sortBy, sortDir } = parsePagination(
    query,
    userRepository.ALLOWED_USER_SORT_COLUMNS,
    'created_at'
  );

  const { rows, totalItems } = await userRepository.listUsers({
    role: query.role,
    isActive: query.isActive,
    department: query.department,
    search: query.search,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  return {
    users: rows.map(toSafeUser),
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

export async function getUserById(userId) {
  const row = await userRepository.findByIdWithRole(userId);
  if (!row) {
    throw ApiError.notFound('User not found.');
  }

  const summary = await userRepository.getUserSummaryStats(userId);
  return {
    user: toSafeUser(row),
    summary,
  };
}

export async function createUser({ payload, actor, ipAddress, userAgent }) {
  const roleRow = await userRepository.findRoleByCode(payload.roleCode);
  if (!roleRow) {
    throw ApiError.badRequest('Specified role does not exist.');
  }

  const passwordHash = await bcrypt.hash(payload.temporaryPassword, env.BCRYPT_SALT_ROUNDS);

  const createdRow = await withTransaction(async (conn) => {
    const newUserId = await userRepository.createUser(
      {
        employeeCode: payload.employeeCode,
        fullName: payload.fullName,
        email: payload.email,
        passwordHash,
        roleId: roleRow.id,
        department: payload.department ?? null,
        jobTitle: payload.jobTitle ?? null,
        phone: payload.phone ?? null,
        location: payload.location ?? null,
        mustChangePassword: true,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: newUserId,
        description: `Created user ${payload.employeeCode} (${payload.roleCode}).`,
        metadata: {
          employeeCode: payload.employeeCode,
          roleCode: payload.roleCode,
          department: payload.department ?? null,
        },
        ipAddress,
        userAgent,
      },
      conn
    );

    return userRepository.findByIdWithRole(newUserId, conn);
  });

  return toSafeUser(createdRow);
}

export async function updateUser({ userId, payload, actor, ipAddress, userAgent }) {
  const updatedRow = await withTransaction(async (conn) => {
    const existing = await userRepository.findByIdWithRole(userId, conn);
    if (!existing) {
      throw ApiError.notFound('User not found.');
    }

    const updateFields = {};
    if (payload.fullName !== undefined) updateFields.fullName = payload.fullName;
    if (payload.email !== undefined) updateFields.email = payload.email;
    if (payload.employeeCode !== undefined) updateFields.employeeCode = payload.employeeCode;
    if (payload.department !== undefined) updateFields.department = payload.department;
    if (payload.jobTitle !== undefined) updateFields.jobTitle = payload.jobTitle;
    if (payload.phone !== undefined) updateFields.phone = payload.phone;
    if (payload.location !== undefined) updateFields.location = payload.location;

    let roleChanged = false;
    if (payload.roleCode !== undefined && payload.roleCode !== existing.role_code) {
      if (existing.role_code === ROLES.ADMIN && payload.roleCode !== ROLES.ADMIN) {
        if (Number(existing.id) === actor.id) {
          throw ApiError.conflict('Administrators cannot demote their own account.');
        }
        const activeAdmins = await userRepository.countActiveAdminsForUpdate(conn);
        if (existing.is_active && activeAdmins <= 1) {
          throw ApiError.conflict('Cannot demote the last active administrator.');
        }
      }

      const roleRow = await userRepository.findRoleByCode(payload.roleCode, conn);
      if (!roleRow) {
        throw ApiError.badRequest('Specified role does not exist.');
      }
      updateFields.roleId = roleRow.id;
      roleChanged = true;
    }

    await userRepository.updateUserById(userId, updateFields, conn);

    if (roleChanged) {
      await refreshTokenRepository.revokeAllForUser(userId, conn);
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: roleChanged ? 'USER_ROLE_CHANGED' : 'USER_UPDATED',
        entityType: 'USER',
        entityId: userId,
        description: roleChanged
          ? `Changed role for ${existing.employee_code} from ${existing.role_code} to ${payload.roleCode}.`
          : `Updated user ${existing.employee_code}.`,
        metadata: {
          updatedFields: Object.keys(payload),
          ...(roleChanged ? { previousRole: existing.role_code, newRole: payload.roleCode } : {}),
        },
        ipAddress,
        userAgent,
      },
      conn
    );

    return userRepository.findByIdWithRole(userId, conn);
  });

  return toSafeUser(updatedRow);
}

export async function updateUserStatus({ userId, isActive, actor, ipAddress, userAgent }) {
  const updatedRow = await withTransaction(async (conn) => {
    const existing = await userRepository.findByIdWithRole(userId, conn);
    if (!existing) {
      throw ApiError.notFound('User not found.');
    }

    if (!isActive) {
      if (Number(existing.id) === actor.id) {
        throw ApiError.conflict('Administrators cannot deactivate their own account.');
      }
      if (existing.role_code === ROLES.ADMIN && existing.is_active) {
        const activeAdmins = await userRepository.countActiveAdminsForUpdate(conn);
        if (activeAdmins <= 1) {
          throw ApiError.conflict('Cannot deactivate the last active administrator.');
        }
      }
    }

    await userRepository.updateUserStatus(userId, isActive, conn);
    let revokedSessions = 0;
    if (!isActive) {
      revokedSessions = await refreshTokenRepository.revokeAllForUser(userId, conn);
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        entityType: 'USER',
        entityId: userId,
        description: isActive
          ? `Activated user ${existing.employee_code}.`
          : `Deactivated user ${existing.employee_code} and revoked ${revokedSessions} session(s).`,
        metadata: { isActive, revokedSessions },
        ipAddress,
        userAgent,
      },
      conn
    );

    return userRepository.findByIdWithRole(userId, conn);
  });

  return toSafeUser(updatedRow);
}

export async function resetUserPassword({ userId, temporaryPassword, actor, ipAddress, userAgent }) {
  const passwordHash = await bcrypt.hash(temporaryPassword, env.BCRYPT_SALT_ROUNDS);

  await withTransaction(async (conn) => {
    const existing = await userRepository.findByIdWithRole(userId, conn);
    if (!existing) {
      throw ApiError.notFound('User not found.');
    }

    await userRepository.updatePassword(userId, passwordHash, true, conn);
    const revokedSessions = await refreshTokenRepository.revokeAllForUser(userId, conn);

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'PASSWORD_RESET',
        entityType: 'USER',
        entityId: userId,
        description: `Admin reset temporary password for ${existing.employee_code}.`,
        metadata: { revokedSessions },
        ipAddress,
        userAgent,
      },
      conn
    );
  });

  return { reset: true, mustChangePassword: true };
}

export async function listTechniciansWithWorkload() {
  return userRepository.listActiveTechniciansWithWorkload();
}

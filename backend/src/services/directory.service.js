import { ROLES } from '../constants/roles.js';
import {
  executeAdOperation,
  getAdConnectorStatus,
  syncActiveDirectoryUsers,
} from '../integrations/directory/adConnector.js';
import {
  getEntraGraphStatus,
  syncEntraDirectory,
} from '../integrations/directory/entraGraph.service.js';
import { getLapsConnectorStatus } from '../integrations/directory/lapsConnector.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as assetRepository from '../repositories/asset.repository.js';
import * as directoryRepository from '../repositories/directory.repository.js';
import * as m365Repository from '../repositories/m365.repository.js';
import * as softwareRepository from '../repositories/software.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

export async function listEmployees({ query }) {
  const { page, limit, offset } = parsePagination(query, { full_name: 'u.full_name' }, 'full_name');
  const { rows, totalItems } = await directoryRepository.listDirectoryEmployees({
    search: query.search,
    department: query.department,
    roleCode: query.roleCode,
    adLocked: query.adLocked,
    adEnabled: query.adEnabled,
    employmentStatus: query.employmentStatus,
    limit,
    offset,
  });

  return {
    employees: rows,
    connectorStatus: {
      activeDirectory: getAdConnectorStatus(),
      entraGraph: getEntraGraphStatus(),
      windowsLaps: getLapsConnectorStatus(),
    },
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

export async function getEmployeeProfile({ userId, actor }) {
  if (actor.roleCode === ROLES.EMPLOYEE && actor.id !== userId) {
    throw ApiError.forbidden('You can only view your own employee IT profile.');
  }

  const employee = await directoryRepository.getDirectoryProfileByUserId(userId);
  if (!employee) throw ApiError.notFound('Employee not found.');

  const isStaff = actor.roleCode === ROLES.ADMIN || actor.roleCode === ROLES.TECHNICIAN;

  const [assets, software, m365Licenses, passwordHistory] = await Promise.all([
    assetRepository.listAssetsForUser(userId, { includeHistory: true }),
    softwareRepository.listAssignments({ userId, limit: 100, offset: 0 }),
    m365Repository.listAssignments({ userId, limit: 50, offset: 0 }),
    isStaff
      ? directoryRepository.listPasswordAudit({ targetUserId: userId, limit: 25, offset: 0 })
      : Promise.resolve({ rows: [] }),
  ]);

  if (!isStaff) {
    // Limit directory internals returned to Employee role
    employee.directory = {
      adUsername: employee.directory.adUsername,
      upn: employee.directory.upn,
      accountStatus: employee.directory.accountStatus,
      accountEnabled: employee.directory.accountEnabled,
      passwordExpiry: employee.directory.passwordExpiry,
      sourceMode: employee.directory.sourceMode,
    };
  }

  return {
    employee,
    assignedResources: {
      assets,
      software: software.rows,
      m365Licenses: m365Licenses.rows,
    },
    passwordResetHistory: passwordHistory.rows,
    connectorStatus: {
      activeDirectory: getAdConnectorStatus(),
      entraGraph: getEntraGraphStatus(),
    },
  };
}

export async function updateEmployeeDirectoryProfile({ userId, payload, actor, ipAddress, userAgent }) {
  const user = await userRepository.findByIdWithRole(userId);
  if (!user) throw ApiError.notFound('Employee not found.');

  if (payload.managerId && payload.managerId === userId) {
    throw ApiError.badRequest('An employee cannot be assigned as their own reporting manager.');
  }

  const employee = await directoryRepository.upsertDirectoryProfile(userId, payload);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'DIRECTORY_PROFILE_UPDATED',
    entityType: 'USER',
    entityId: userId,
    description: `Updated directory profile for ${user.employee_code} (${user.full_name}).`,
    metadata: { sourceMode: payload.sourceMode, adAccountStatus: payload.adAccountStatus },
    ipAddress,
    userAgent,
  });

  return { employee };
}

export async function listIntegrations() {
  const integrations = await directoryRepository.listIntegrations();
  return {
    integrations,
    envStatus: {
      ACTIVE_DIRECTORY: getAdConnectorStatus(),
      ENTRA_ID: getEntraGraphStatus(),
      WINDOWS_LAPS: getLapsConnectorStatus(),
    },
  };
}

export async function updateIntegration({ provider, payload, actor, ipAddress, userAgent }) {
  const updated = await directoryRepository.updateIntegration(provider, payload, actor.id);
  if (!updated) throw ApiError.notFound('Integration provider not found.');

  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'DIRECTORY_INTEGRATION_UPDATED',
    entityType: 'SYSTEM',
    description: `Updated ${provider} integration settings.`,
    metadata: { provider, fields: Object.keys(payload) },
    ipAddress,
    userAgent,
  });

  return { integration: updated };
}

export async function triggerIntegrationSync({ provider, actor, ipAddress, userAgent }) {
  let result;
  if (provider === 'ACTIVE_DIRECTORY') {
    result = await syncActiveDirectoryUsers();
  } else if (provider === 'ENTRA_ID') {
    result = await syncEntraDirectory();
  } else {
    result = {
      synced: false,
      status: 'NOT_CONFIGURED',
      message: 'Windows LAPS status sync requires a configured endpoint LAPS connector.',
    };
  }

  await directoryRepository.updateIntegrationSyncStatus(provider, {
    status: result.status,
    message: result.message,
  });

  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'DIRECTORY_SYNC_ATTEMPTED',
    entityType: 'SYSTEM',
    description: `Sync attempted for ${provider} [${result.status}].`,
    metadata: { provider, status: result.status },
    ipAddress,
    userAgent,
  });

  return result;
}

export async function resetEmployeePassword({
  userId,
  reason,
  forceChangeNextLogin,
  allowSimulation,
  actor,
  ipAddress,
  userAgent,
}) {
  const profile = await directoryRepository.getDirectoryProfileByUserId(userId);
  if (!profile) throw ApiError.notFound('Employee not found.');

  if (actor.roleCode === ROLES.TECHNICIAN) {
    const adInt = await directoryRepository.getIntegrationByProvider('ACTIVE_DIRECTORY');
    if (adInt && !adInt.allowTechPasswordReset) {
      throw ApiError.forbidden('Technician AD password reset permission is currently disabled by an Administrator.');
    }
  }

  const result = await executeAdOperation({
    operation: 'AD_PASSWORD_RESET',
    adUsername: profile.directory.adUsername || profile.employeeCode,
    forceChangeNextLogin,
    allowSimulation,
  });

  await directoryRepository.recordPasswordAudit({
    targetUserId: userId,
    performedBy: actor.id,
    operationType: 'AD_PASSWORD_RESET',
    connectorMode: result.connectorMode,
    executionStatus: result.status,
    forceChangeNextLogin,
    reason,
    resultMessage: result.message,
    ipAddress,
  });

  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'AD_PASSWORD_RESET',
    entityType: 'USER',
    entityId: userId,
    description: `Initiated AD password reset for ${profile.employeeCode} [${result.status}].`,
    metadata: {
      employeeCode: profile.employeeCode,
      connectorMode: result.connectorMode,
      executionStatus: result.status,
      forceChangeNextLogin,
    },
    ipAddress,
    userAgent,
  });

  // Return temporary password ONLY once in the immediate response when connector/simulation generated one.
  return result;
}

export async function unlockEmployeeAccount({ userId, reason, allowSimulation, actor, ipAddress, userAgent }) {
  const profile = await directoryRepository.getDirectoryProfileByUserId(userId);
  if (!profile) throw ApiError.notFound('Employee not found.');

  if (actor.roleCode === ROLES.TECHNICIAN) {
    const adInt = await directoryRepository.getIntegrationByProvider('ACTIVE_DIRECTORY');
    if (adInt && !adInt.allowTechAccountUnlock) {
      throw ApiError.forbidden('Technician AD account unlock permission is currently disabled by an Administrator.');
    }
  }

  const result = await executeAdOperation({
    operation: 'AD_ACCOUNT_UNLOCK',
    adUsername: profile.directory.adUsername || profile.employeeCode,
    allowSimulation,
  });

  if (result.status === 'SUCCESS' || result.status === 'SIMULATED') {
    if (result.status === 'SUCCESS') {
      await directoryRepository.upsertDirectoryProfile(userId, {
        ...profile.directory,
        designation: profile.designation,
        managerId: profile.manager?.id ?? null,
        officeLocation: profile.officeLocation,
        employmentStatus: profile.employmentStatus,
        joiningDate: profile.joiningDate,
        adAccountLocked: false,
        adAccountStatus: 'ACTIVE',
      });
    }
  }

  await directoryRepository.recordPasswordAudit({
    targetUserId: userId,
    performedBy: actor.id,
    operationType: 'AD_ACCOUNT_UNLOCK',
    connectorMode: result.connectorMode,
    executionStatus: result.status,
    reason,
    resultMessage: result.message,
    ipAddress,
  });

  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'AD_ACCOUNT_UNLOCK',
    entityType: 'USER',
    entityId: userId,
    description: `Initiated AD account unlock for ${profile.employeeCode} [${result.status}].`,
    metadata: { connectorMode: result.connectorMode, executionStatus: result.status },
    ipAddress,
    userAgent,
  });

  return result;
}

export async function setEmployeeAdStatus({ userId, enabled, reason, allowSimulation, actor, ipAddress, userAgent }) {
  const profile = await directoryRepository.getDirectoryProfileByUserId(userId);
  if (!profile) throw ApiError.notFound('Employee not found.');

  const operation = enabled ? 'AD_ACCOUNT_ENABLE' : 'AD_ACCOUNT_DISABLE';
  const result = await executeAdOperation({
    operation,
    adUsername: profile.directory.adUsername || profile.employeeCode,
    allowSimulation,
  });

  await directoryRepository.recordPasswordAudit({
    targetUserId: userId,
    performedBy: actor.id,
    operationType: operation,
    connectorMode: result.connectorMode,
    executionStatus: result.status,
    reason,
    resultMessage: result.message,
    ipAddress,
  });

  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: operation,
    entityType: 'USER',
    entityId: userId,
    description: `Attempted AD account ${enabled ? 'enable' : 'disable'} for ${profile.employeeCode} [${result.status}].`,
    metadata: { connectorMode: result.connectorMode, executionStatus: result.status },
    ipAddress,
    userAgent,
  });

  return result;
}

export async function listPasswordResetAudit({ query }) {
  const { page, limit, offset } = parsePagination(query, { created_at: 'pra.created_at' }, 'created_at');
  const { rows, totalItems } = await directoryRepository.listPasswordAudit({
    targetUserId: query.targetUserId,
    operationType: query.operationType,
    limit,
    offset,
  });
  return {
    audits: rows,
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

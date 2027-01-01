import { ASSET_STATUS } from '../constants/assetStates.js';
import { ROLES } from '../constants/roles.js';
import { withTransaction } from '../database/connection.js';
import { executeLapsOperation, getLapsConnectorStatus } from '../integrations/directory/lapsConnector.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as assetRepository from '../repositories/asset.repository.js';
import * as directoryRepository from '../repositories/directory.repository.js';
import * as endpointRepository from '../repositories/endpoint.repository.js';
import * as m365Repository from '../repositories/m365.repository.js';
import * as notificationRepository from '../repositories/notification.repository.js';
import * as softwareRepository from '../repositories/software.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { generateBusinessId } from '../utils/idGenerator.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

export async function listAssets({ query }) {
  const { page, limit, offset, sortBy, sortDir } = parsePagination(
    query,
    assetRepository.ALLOWED_ASSET_SORT_COLUMNS,
    'created_at'
  );

  const { rows, totalItems } = await assetRepository.listAssets({
    category: query.category,
    status: query.status,
    location: query.location,
    warrantyExpiringDays: query.warrantyExpiringDays,
    search: query.search,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  return {
    assets: rows,
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

export async function listMyAssets({ userId, includeHistory }) {
  const items = await assetRepository.listAssetsForUser(userId, { includeHistory });
  return { assignments: items };
}

export async function getAssetById({ assetId, actor }) {
  const asset = await assetRepository.findById(assetId);
  if (!asset) {
    throw ApiError.notFound('IT asset not found.');
  }

  if (actor.roleCode === ROLES.EMPLOYEE) {
    if (!asset.currentAssignee || asset.currentAssignee.userId !== actor.id) {
      throw ApiError.forbidden('You can only view IT assets assigned to you.');
    }
  }

  return asset;
}

export async function createAsset({ payload, actor, ipAddress, userAgent }) {
  const created = await withTransaction(async (conn) => {
    const assetTag = await generateBusinessId('AST', conn);
    const id = await assetRepository.createAsset(
      {
        assetTag,
        assetName: payload.assetName,
        hostname: payload.hostname ?? null,
        category: payload.category,
        brand: payload.brand,
        manufacturer: payload.manufacturer ?? null,
        model: payload.model,
        serialNumber: payload.serialNumber,
        purchaseDate: payload.purchaseDate ?? null,
        purchaseCost: payload.purchaseCost ?? null,
        warrantyExpiry: payload.warrantyExpiry ?? null,
        vendor: payload.vendor ?? null,
        location: payload.location ?? null,
        department: payload.department ?? null,
        specifications: payload.specifications ?? null,
        notes: payload.notes ?? null,
        createdBy: actor.id,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ASSET_CREATED',
        entityType: 'ASSET',
        entityId: id,
        description: `Registered asset ${assetTag} (${payload.category} — ${payload.brand} ${payload.model}).`,
        metadata: { assetTag, category: payload.category, serialNumber: payload.serialNumber },
        ipAddress,
        userAgent,
      },
      conn
    );

    return assetRepository.findById(id, conn);
  });

  return created;
}

export async function updateAsset({ assetId, payload, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await assetRepository.findRawByIdForUpdate(assetId, conn);
    if (!raw) {
      throw ApiError.notFound('IT asset not found.');
    }

    if (payload.status !== undefined && payload.status !== raw.status) {
      const activeAssignment = await assetRepository.findActiveAssignmentForUpdate(assetId, conn);
      if (payload.status === ASSET_STATUS.ASSIGNED) {
        throw ApiError.conflict('Use the Assign workflow to assign an asset to an employee.');
      }
      if (
        activeAssignment &&
        (payload.status === ASSET_STATUS.AVAILABLE || payload.status === ASSET_STATUS.RETIRED)
      ) {
        throw ApiError.conflict(
          'This asset has an active employee assignment. Return the asset before changing its status.'
        );
      }
    }

    await assetRepository.updateAsset(assetId, payload, conn);

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ASSET_UPDATED',
        entityType: 'ASSET',
        entityId: assetId,
        description: `Updated asset ${raw.asset_tag} (${Object.keys(payload).join(', ')}).`,
        metadata: { assetTag: raw.asset_tag, fields: Object.keys(payload) },
        ipAddress,
        userAgent,
      },
      conn
    );

    return assetRepository.findById(assetId, conn);
  });

  return updated;
}

export async function assignAsset({ assetId, userId, conditionOut, accessories, notes, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await assetRepository.findRawByIdForUpdate(assetId, conn);
    if (!raw) {
      throw ApiError.notFound('IT asset not found.');
    }

    const activeAssignment = await assetRepository.findActiveAssignmentForUpdate(assetId, conn);
    if (activeAssignment || raw.status !== ASSET_STATUS.AVAILABLE) {
      throw ApiError.conflict(
        `Asset ${raw.asset_tag} is not AVAILABLE for assignment (current status: ${raw.status}).`
      );
    }

    const holder = await userRepository.findByIdWithRole(userId, conn);
    if (!holder || !holder.is_active) {
      throw ApiError.badRequest('Selected employee account is invalid or inactive.');
    }

    const handoverNumber = await generateBusinessId('HND', conn);
    await assetRepository.createAssignment(
      {
        assetId,
        userId,
        assignedBy: actor.id,
        handoverNumber,
        accessories,
        departmentAtAssign: holder.department ?? raw.department ?? null,
        conditionOut,
        notes,
      },
      conn
    );
    await assetRepository.updateAssetStatus(assetId, ASSET_STATUS.ASSIGNED, conn);

    await notificationRepository.createNotification(
      {
        userId,
        type: 'ASSET_ASSIGNED',
        title: `IT asset assigned: ${raw.asset_tag}`,
        message: `${raw.asset_name} (${raw.brand} ${raw.model}) has been assigned to you.`,
        entityType: 'ASSET',
        entityId: assetId,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ASSET_ASSIGNED',
        entityType: 'ASSET',
        entityId: assetId,
        description: `Assigned asset ${raw.asset_tag} to ${holder.employee_code}.`,
        metadata: { assetTag: raw.asset_tag, holderId: userId, holderCode: holder.employee_code },
        ipAddress,
        userAgent,
      },
      conn
    );

    return assetRepository.findById(assetId, conn);
  });

  return updated;
}

export async function returnAsset({ assetId, conditionIn, nextStatus, notes, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await assetRepository.findRawByIdForUpdate(assetId, conn);
    if (!raw) {
      throw ApiError.notFound('IT asset not found.');
    }

    const activeAssignment = await assetRepository.findActiveAssignmentForUpdate(assetId, conn);
    if (!activeAssignment) {
      throw ApiError.conflict(`Asset ${raw.asset_tag} does not have an active assignment to return.`);
    }

    await assetRepository.closeAssignment(
      Number(activeAssignment.id),
      { returnedTo: actor.id, conditionIn, notes },
      conn
    );
    await assetRepository.updateAssetStatus(assetId, nextStatus, conn);

    await notificationRepository.createNotification(
      {
        userId: Number(activeAssignment.user_id),
        type: 'ASSET_RETURNED',
        title: `IT asset returned: ${raw.asset_tag}`,
        message: `${raw.asset_name} return recorded (status: ${nextStatus}).`,
        entityType: 'ASSET',
        entityId: assetId,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ASSET_RETURNED',
        entityType: 'ASSET',
        entityId: assetId,
        description: `Returned asset ${raw.asset_tag} (new status: ${nextStatus}).`,
        metadata: { assetTag: raw.asset_tag, previousHolderId: Number(activeAssignment.user_id), nextStatus },
        ipAddress,
        userAgent,
      },
      conn
    );

    return assetRepository.findById(assetId, conn);
  });

  return updated;
}

export async function listAssetAssignments({ assetId }) {
  const asset = await assetRepository.findById(assetId);
  if (!asset) {
    throw ApiError.notFound('IT asset not found.');
  }
  const assignments = await assetRepository.listAssignmentsByAsset(assetId);
  return { assignments };
}

export async function getAssetSummary() {
  return endpointRepository.getAssetSummaryStats();
}

export async function getEndpointProfile({ assetId, actor }) {
  const asset = await getAssetById({ assetId, actor });
  const isStaff = actor.roleCode === ROLES.ADMIN || actor.roleCode === ROLES.TECHNICIAN;
  const assignedUserId = asset.currentAssignee?.userId || null;

  const [
    hardware,
    osInfo,
    networkInfo,
    securityInfo,
    maintenance,
    assignments,
    activity,
    softwareAssignments,
    assigneeProfile,
    m365Assignments,
    lapsAudit,
  ] = await Promise.all([
    endpointRepository.getHardwareSpecs(assetId),
    endpointRepository.getOsInfo(assetId),
    endpointRepository.getNetworkInfo(assetId),
    isStaff ? endpointRepository.getSecurityInfo(assetId) : Promise.resolve(null),
    isStaff ? endpointRepository.listMaintenanceHistory(assetId) : Promise.resolve([]),
    isStaff ? assetRepository.listAssignmentsByAsset(assetId) : Promise.resolve([]),
    isStaff ? endpointRepository.listAssetActivity(assetId) : Promise.resolve([]),
    softwareRepository.listAssignments({ assetId, limit: 100, offset: 0 }),
    assignedUserId && isStaff ? directoryRepository.getDirectoryProfileByUserId(assignedUserId) : Promise.resolve(null),
    assignedUserId && isStaff
      ? m365Repository.listAssignments({ userId: assignedUserId, status: 'ACTIVE', limit: 20, offset: 0 })
      : Promise.resolve({ rows: [] }),
    isStaff
      ? directoryRepository.listPasswordAudit({ targetAssetId: assetId, limit: 20, offset: 0 })
      : Promise.resolve({ rows: [] }),
  ]);

  return {
    asset,
    hardware,
    osInfo,
    networkInfo,
    securityInfo,
    maintenanceHistory: maintenance,
    assignmentHistory: assignments,
    activityHistory: activity,
    installedSoftware: softwareAssignments.rows,
    assignedEmployeeProfile: assigneeProfile,
    microsoftLicenses: m365Assignments.rows,
    lapsStatus: getLapsConnectorStatus(),
    lapsAudit: lapsAudit.rows,
  };
}

export async function saveHardwareSpecs({ assetId, payload, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');
  const hardware = await endpointRepository.upsertHardwareSpecs(assetId, payload);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ASSET_HARDWARE_UPDATED',
    entityType: 'ASSET',
    entityId: assetId,
    description: `Updated hardware specs for ${existing.assetTag}.`,
    ipAddress,
    userAgent,
  });
  return { hardware };
}

export async function saveOsInfo({ assetId, payload, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');
  const osInfo = await endpointRepository.upsertOsInfo(assetId, payload);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ASSET_OS_UPDATED',
    entityType: 'ASSET',
    entityId: assetId,
    description: `Updated operating system info for ${existing.assetTag} (${payload.operatingSystem || 'unspecified'}).`,
    ipAddress,
    userAgent,
  });
  return { osInfo };
}

export async function saveNetworkInfo({ assetId, payload, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');
  const networkInfo = await endpointRepository.upsertNetworkInfo(assetId, payload);
  if (payload.hostname) {
    await assetRepository.updateAsset(assetId, { hostname: payload.hostname });
  }
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ASSET_NETWORK_UPDATED',
    entityType: 'ASSET',
    entityId: assetId,
    description: `Updated network profile for ${existing.assetTag}.`,
    ipAddress,
    userAgent,
  });
  return { networkInfo };
}

export async function saveSecurityInfo({ assetId, payload, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');
  const securityInfo = await endpointRepository.upsertSecurityInfo(assetId, payload);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ASSET_SECURITY_UPDATED',
    entityType: 'ASSET',
    entityId: assetId,
    description: `Updated endpoint security & LAPS metadata for ${existing.assetTag}.`,
    ipAddress,
    userAgent,
  });
  return { securityInfo };
}

export async function addMaintenance({ assetId, payload, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');
  const record = await endpointRepository.addMaintenanceRecord(assetId, { ...payload, performedBy: actor.id });
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ASSET_MAINTENANCE_ADDED',
    entityType: 'ASSET',
    entityId: assetId,
    description: `Logged ${payload.maintenanceType} maintenance on ${existing.assetTag}: ${payload.summary}.`,
    ipAddress,
    userAgent,
  });
  return { record };
}

export async function transferAsset({ assetId, newUserId, department, location, conditionNote, accessories, notes, actor, ipAddress, userAgent }) {
  return withTransaction(async (conn) => {
    const raw = await assetRepository.findRawByIdForUpdate(assetId, conn);
    if (!raw) throw ApiError.notFound('IT asset not found.');
    const active = await assetRepository.findActiveAssignmentForUpdate(assetId, conn);
    const recipient = await userRepository.findByIdWithRole(newUserId, conn);
    if (!recipient || !recipient.is_active) {
      throw ApiError.badRequest('Receiving employee account is invalid or inactive.');
    }
    if (active) {
      await assetRepository.closeAssignment(
        Number(active.id),
        { returnedTo: actor.id, conditionIn: conditionNote || 'Transferred', handoverStatus: 'TRANSFERRED', notes },
        conn
      );
    }
    const handoverNumber = await generateBusinessId('HND', conn);
    await assetRepository.createAssignment(
      {
        assetId,
        userId: newUserId,
        assignedBy: actor.id,
        handoverNumber,
        accessories,
        departmentAtAssign: department || recipient.department || raw.department || null,
        conditionOut: conditionNote || 'Transferred',
        notes,
      },
      conn
    );
    await assetRepository.updateAssetStatus(assetId, ASSET_STATUS.ASSIGNED, conn);
    if (department || location) {
      await assetRepository.updateAsset(assetId, { ...(department ? { department } : {}), ...(location ? { location } : {}) }, conn);
    }
    await endpointRepository.addMaintenanceRecord(
      assetId,
      {
        performedBy: actor.id,
        maintenanceType: 'TRANSFER',
        summary: `Transferred to ${recipient.full_name} (${handoverNumber})`,
        details: notes || conditionNote || null,
      },
      conn
    );
    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ASSET_TRANSFERRED',
        entityType: 'ASSET',
        entityId: assetId,
        description: `Transferred asset ${raw.asset_tag} to ${recipient.employee_code} (${handoverNumber}).`,
        metadata: { assetTag: raw.asset_tag, newUserId, handoverNumber },
        ipAddress,
        userAgent,
      },
      conn
    );
    return assetRepository.findById(assetId, conn);
  });
}

export async function runLapsOperation({ assetId, operation, reason, allowSimulation, actor, ipAddress, userAgent }) {
  const existing = await assetRepository.findById(assetId);
  if (!existing) throw ApiError.notFound('IT asset not found.');

  const integration = await directoryRepository.getIntegrationByProvider('WINDOWS_LAPS');
  if (actor.roleCode === ROLES.TECHNICIAN && !integration?.allowTechLapsAccess) {
    throw ApiError.forbidden('Technicians are not currently authorized for Windows LAPS access. Contact an Administrator.');
  }
  if (actor.roleCode !== ROLES.ADMIN && actor.roleCode !== ROLES.TECHNICIAN) {
    throw ApiError.forbidden();
  }

  const result = await executeLapsOperation({
    operation,
    hostname: existing.hostname || existing.assetTag,
    allowSimulation: Boolean(allowSimulation),
  });

  await directoryRepository.recordPasswordAudit({
    targetAssetId: assetId,
    targetUserId: existing.currentAssignee?.userId ?? null,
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
    entityType: 'ASSET',
    entityId: assetId,
    description: `${operation} on ${existing.assetTag} [${result.status}] (${result.connectorMode}).`,
    metadata: { assetTag: existing.assetTag, executionStatus: result.status, connectorMode: result.connectorMode },
    ipAddress,
    userAgent,
  });

  // Never store or log ephemeralPassword!
  return result;
}

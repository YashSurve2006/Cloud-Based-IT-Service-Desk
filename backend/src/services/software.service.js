import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as assetRepository from '../repositories/asset.repository.js';
import * as softwareRepository from '../repositories/software.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

export async function listProducts({ query }) {
  const { page, limit, offset } = parsePagination(query, { software_name: 'sp.software_name' }, 'software_name');
  const { rows, totalItems } = await softwareRepository.listProducts({
    search: query.search,
    category: query.category,
    status: query.status,
    limit,
    offset,
  });
  return { products: rows, meta: buildPaginationMeta(page, limit, totalItems) };
}

export async function getProduct({ id }) {
  const product = await softwareRepository.findProductById(id);
  if (!product) throw ApiError.notFound('Software product not found.');
  const { rows: assignments } = await softwareRepository.listAssignments({ softwareId: id, limit: 100, offset: 0 });
  return { product, assignments };
}

export async function createProduct({ payload, actor, ipAddress, userAgent }) {
  const product = await softwareRepository.createProduct(payload, actor.id);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SOFTWARE_CREATED',
    entityType: 'SOFTWARE',
    entityId: product.id,
    description: `Added software "${product.softwareName}" (${product.totalLicenses} license seats).`,
    ipAddress,
    userAgent,
  });
  return { product };
}

export async function updateProduct({ id, payload, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const existing = await softwareRepository.findProductById(id, conn, { forUpdate: true });
    if (!existing) throw ApiError.notFound('Software product not found.');
    if (payload.totalLicenses !== undefined && payload.totalLicenses < existing.assignedLicenses) {
      throw ApiError.conflict(
        `Cannot reduce total licenses below currently assigned count (${existing.assignedLicenses}). Revoke assignments first.`
      );
    }
    const product = await softwareRepository.updateProduct(id, payload, conn);
    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'SOFTWARE_UPDATED',
        entityType: 'SOFTWARE',
        entityId: id,
        description: `Updated software "${existing.softwareName}".`,
        ipAddress,
        userAgent,
      },
      conn
    );
    return product;
  });
  return { product: updated };
}

export async function listAssignments({ query }) {
  const { page, limit, offset } = parsePagination(query, { assigned_at: 'sa.assigned_at' }, 'assigned_at');
  const { rows, totalItems } = await softwareRepository.listAssignments({
    softwareId: query.softwareId,
    userId: query.userId,
    assetId: query.assetId,
    status: query.status,
    limit,
    offset,
  });
  return { assignments: rows, meta: buildPaginationMeta(page, limit, totalItems) };
}

export async function listMySoftware(userId) {
  const { rows } = await softwareRepository.listAssignments({ userId, status: 'ACTIVE', limit: 100, offset: 0 });
  return { assignments: rows };
}

export async function assignSoftware({ softwareId, payload, actor, ipAddress, userAgent }) {
  return withTransaction(async (conn) => {
    const product = await softwareRepository.findProductById(softwareId, conn, { forUpdate: true });
    if (!product) throw ApiError.notFound('Software product not found.');
    if (product.licenseStatus === 'RETIRED' || product.licenseStatus === 'EXPIRED') {
      throw ApiError.conflict(`Software "${product.softwareName}" is ${product.licenseStatus} and cannot be assigned.`);
    }
    if (product.licenseType !== 'OPEN_SOURCE' && product.availableLicenses <= 0) {
      throw ApiError.conflict(
        `No available licenses remaining for "${product.softwareName}" (${product.assignedLicenses}/${product.totalLicenses} used).`
      );
    }

    if (payload.userId) {
      const user = await userRepository.findByIdWithRole(payload.userId, conn);
      if (!user || !user.is_active) throw ApiError.badRequest('Selected employee is invalid or inactive.');
    }
    if (payload.assetId) {
      const asset = await assetRepository.findRawByIdForUpdate(payload.assetId, conn);
      if (!asset) throw ApiError.badRequest('Selected device was not found.');
    }

    const assignmentId = await softwareRepository.createAssignment(
      {
        softwareId,
        userId: payload.userId ?? null,
        assetId: payload.assetId ?? null,
        assignedBy: actor.id,
        expiryDate: payload.expiryDate ?? null,
        notes: payload.notes ?? null,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'SOFTWARE_ASSIGNED',
        entityType: 'SOFTWARE',
        entityId: softwareId,
        description: `Assigned "${product.softwareName}" (${payload.userId ? `user #${payload.userId}` : ''}${payload.assetId ? ` asset #${payload.assetId}` : ''}).`,
        metadata: { assignmentId, userId: payload.userId ?? null, assetId: payload.assetId ?? null },
        ipAddress,
        userAgent,
      },
      conn
    );

    return { assignmentId };
  });
}

export async function revokeSoftware({ assignmentId, notes, actor, ipAddress, userAgent }) {
  const revoked = await softwareRepository.revokeAssignment(assignmentId, actor.id, notes);
  if (!revoked) throw ApiError.notFound('Active software assignment not found.');
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SOFTWARE_REVOKED',
    entityType: 'SOFTWARE',
    entityId: assignmentId,
    description: `Revoked software assignment #${assignmentId}.`,
    ipAddress,
    userAgent,
  });
  return { revoked: true };
}

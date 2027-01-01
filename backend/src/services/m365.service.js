import { z } from 'zod';
import { withTransaction } from '../database/connection.js';
import { assignGraphLicense, getEntraGraphStatus } from '../integrations/directory/entraGraph.service.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as directoryRepository from '../repositories/directory.repository.js';
import * as m365Repository from '../repositories/m365.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

export const catalogIdParam = { params: z.object({ id: z.coerce.number().int().positive() }) };
export const m365AssignmentIdParam = { params: z.object({ assignmentId: z.coerce.number().int().positive() }) };

export const updateCatalogSchema = {
  params: catalogIdParam.params,
  body: z
    .object({
      totalPurchased: z.coerce.number().int().min(0).max(100000).optional(),
      subscriptionStatus: z.enum(['ACTIVE', 'WARNING', 'SUSPENDED', 'EXPIRED', 'NOT_SYNCED']).optional(),
      expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).transform((v) => (v === '' ? null : v)).nullable().optional(),
      enabledServicePlans: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    })
    .strict(),
};

export const assignM365Schema = {
  params: catalogIdParam.params,
  body: z
    .object({
      userId: z.coerce.number().int().positive(),
      enabledServices: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
      notes: z.string().trim().max(300).optional(),
    })
    .strict(),
};

export const revokeM365Schema = {
  params: m365AssignmentIdParam.params,
  body: z.object({ notes: z.string().trim().max(300).optional() }).strict(),
};

export async function listLicenses() {
  const licenses = await m365Repository.listCatalog();
  return { licenses, graphStatus: getEntraGraphStatus() };
}

export async function listAssignments({ query }) {
  const { page, limit, offset } = parsePagination(query, { assigned_at: 'ma.assigned_at' }, 'assigned_at');
  const { rows, totalItems } = await m365Repository.listAssignments({
    catalogId: query.catalogId ? Number(query.catalogId) : undefined,
    userId: query.userId ? Number(query.userId) : undefined,
    status: query.status,
    limit,
    offset,
  });
  return { assignments: rows, meta: buildPaginationMeta(page, limit, totalItems) };
}

export async function updateCatalog({ id, payload, actor, ipAddress, userAgent }) {
  const existing = await m365Repository.findCatalogById(id);
  if (!existing) throw ApiError.notFound('Microsoft 365 license plan not found.');
  if (payload.totalPurchased !== undefined && payload.totalPurchased < existing.assignedCount) {
    throw ApiError.conflict(`Cannot reduce purchased seats below assigned count (${existing.assignedCount}).`);
  }
  const license = await m365Repository.updateCatalog(id, payload);
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'M365_CATALOG_UPDATED',
    entityType: 'M365_LICENSE',
    entityId: id,
    description: `Updated ${existing.licenseName} seat/subscription metadata.`,
    ipAddress,
    userAgent,
  });
  return { license };
}

export async function assignLicense({ catalogId, payload, actor, ipAddress, userAgent }) {
  const graphStatus = getEntraGraphStatus();
  const profile = await directoryRepository.getDirectoryProfileByUserId(payload.userId);
  if (!profile) throw ApiError.badRequest('Employee not found.');

  // Optional live Graph attempt — never fabricates live success
  const graphResult = await assignGraphLicense({
    entraObjectId: profile.directory?.entraObjectId,
    skuId: null,
    action: 'ASSIGN',
  });

  const saved = await withTransaction(async (conn) => {
    const plan = await m365Repository.findCatalogById(catalogId, conn, { forUpdate: true });
    if (!plan) throw ApiError.notFound('Microsoft 365 license plan not found.');
    const existing = await m365Repository.findActiveForUserAndCatalog(payload.userId, catalogId, conn);
    if (existing) throw ApiError.conflict(`Employee already has an active ${plan.licenseName} assignment.`);
    if (plan.totalPurchased > 0 && plan.availableCount <= 0) {
      throw ApiError.conflict(`No available ${plan.licenseName} seats remaining.`);
    }

    const user = await userRepository.findByIdWithRole(payload.userId, conn);
    if (!user || !user.is_active) throw ApiError.badRequest('Selected employee account is inactive.');

    const assignmentId = await m365Repository.createAssignment(
      {
        catalogId,
        userId: payload.userId,
        assignedBy: actor.id,
        enabledServices: payload.enabledServices || plan.enabledServicePlans,
        sourceMode: graphResult.executed ? 'MICROSOFT_GRAPH' : 'LOCAL_MANAGED',
        notes: payload.notes ?? null,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'M365_LICENSE_ASSIGNED',
        entityType: 'M365_LICENSE',
        entityId: catalogId,
        description: `Assigned ${plan.licenseName} to ${profile.employeeCode} (${graphResult.executed ? 'MICROSOFT_GRAPH' : 'LOCAL_MANAGED'}).`,
        ipAddress,
        userAgent,
      },
      conn
    );

    return { assignmentId, sourceMode: graphResult.executed ? 'MICROSOFT_GRAPH' : 'LOCAL_MANAGED' };
  });

  return {
    ...saved,
    graphStatus,
    message: graphResult.message,
  };
}

export async function revokeLicense({ assignmentId, notes, actor, ipAddress, userAgent }) {
  const revoked = await m365Repository.revokeAssignment(assignmentId, actor.id, notes);
  if (!revoked) throw ApiError.notFound('Active Microsoft 365 assignment not found.');
  await activityLogRepository.recordActivity({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'M365_LICENSE_REVOKED',
    entityType: 'M365_LICENSE',
    entityId: assignmentId,
    description: `Revoked Microsoft 365 assignment #${assignmentId}.`,
    ipAddress,
    userAgent,
  });
  return { revoked: true };
}

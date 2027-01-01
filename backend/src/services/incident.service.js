import { ERROR_CODES } from '../constants/errorCodes.js';
import {
  INCIDENT_SEVERITY,
  INCIDENT_STATUS,
  isValidIncidentTransition,
} from '../constants/incidentStates.js';
import { ROLES } from '../constants/roles.js';
import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as assetRepository from '../repositories/asset.repository.js';
import * as incidentRepository from '../repositories/incident.repository.js';
import * as notificationRepository from '../repositories/notification.repository.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { dispatchSnsSafely } from './notification.service.js';
import { ApiError } from '../utils/ApiError.js';
import { generateBusinessId } from '../utils/idGenerator.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

function assertCanAccessIncident(rawRow, actor) {
  if (actor.roleCode === ROLES.ADMIN) return;
  if (actor.roleCode === ROLES.TECHNICIAN) {
    if (Number(rawRow.assigned_to) === actor.id) return;
    throw ApiError.forbidden('You can only access incidents assigned to you.');
  }
  throw ApiError.forbidden('Employees cannot access incident management.');
}

async function validateAssetIdsExist(assetIds, conn) {
  const uniqueIds = [...new Set((assetIds || []).map(Number))];
  if (uniqueIds.length === 0) return [];
  const count = await assetRepository.countExistingAssetIds(uniqueIds, conn);
  if (count !== uniqueIds.length) {
    throw ApiError.badRequest('One or more referenced IT assets do not exist.');
  }
  return uniqueIds;
}

export async function listIncidents({ query, actor }) {
  const { page, limit, offset, sortBy, sortDir } = parsePagination(
    query,
    incidentRepository.ALLOWED_INCIDENT_SORT_COLUMNS,
    'detected_at'
  );

  const assignedTo = actor.roleCode === ROLES.TECHNICIAN ? actor.id : query.assignedTo;

  const { rows, totalItems } = await incidentRepository.listIncidents({
    severity: query.severity,
    status: query.status,
    assignedTo,
    fromDate: query.fromDate,
    toDate: query.toDate,
    search: query.search,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  return {
    incidents: rows,
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

export async function getIncidentById({ incidentId, actor }) {
  const raw = await incidentRepository.findRawByIdForUpdate(incidentId);
  if (!raw) {
    throw ApiError.notFound('Incident not found.');
  }
  assertCanAccessIncident(raw, actor);
  return incidentRepository.findById(incidentId);
}

export async function createIncident({ payload, actor, ipAddress, userAgent }) {
  const created = await withTransaction(async (conn) => {
    let assignee = null;
    if (payload.assignedTo) {
      assignee = await userRepository.findByIdWithRole(payload.assignedTo, conn);
      if (!assignee || !assignee.is_active) {
        throw ApiError.badRequest('Selected technician account is invalid or inactive.');
      }
      if (assignee.role_code !== ROLES.TECHNICIAN && assignee.role_code !== ROLES.ADMIN) {
        throw ApiError.badRequest('Incidents can only be assigned to active Technicians or Administrators.');
      }
    }

    const assetIds = await validateAssetIdsExist(payload.affectedAssetIds, conn);
    const incidentNumber = await generateBusinessId('INC', conn);

    const id = await incidentRepository.createIncident(
      {
        incidentNumber,
        title: payload.title,
        description: payload.description,
        severity: payload.severity,
        affectedService: payload.affectedService ?? null,
        reportedBy: actor.id,
        assignedTo: payload.assignedTo ?? null,
        detectedAt: payload.detectedAt ?? new Date(),
      },
      conn
    );

    if (assetIds.length > 0) {
      await incidentRepository.replaceLinkedAssets(id, assetIds, conn);
    }

    await incidentRepository.addHistory(
      {
        incidentId: id,
        actorId: actor.id,
        action: 'CREATED',
        newValue: INCIDENT_STATUS.OPEN,
        note: `Severity: ${payload.severity}${payload.affectedService ? ` | Service: ${payload.affectedService}` : ''}`,
      },
      conn
    );

    if (assignee) {
      await incidentRepository.addHistory(
        {
          incidentId: id,
          actorId: actor.id,
          action: 'ASSIGNED',
          fieldName: 'assigned_to',
          oldValue: 'Unassigned',
          newValue: `${assignee.full_name} (${assignee.employee_code})`,
        },
        conn
      );
      if (Number(assignee.id) !== actor.id) {
        await notificationRepository.createNotification(
          {
            userId: Number(assignee.id),
            type: 'INCIDENT_ASSIGNED',
            title: `Incident assigned: ${incidentNumber}`,
            message: `${payload.severity} — ${payload.title}`,
            entityType: 'INCIDENT',
            entityId: id,
          },
          conn
        );
      }
    }

    const alertSettings = await settingsRepository.getSettingsMap(['incident_auto_alert_severity'], conn);
    const minAlertSeverity = alertSettings.incident_auto_alert_severity === 'HIGH' ? 'HIGH' : 'CRITICAL';
    const shouldAlertAdmins =
      payload.severity === INCIDENT_SEVERITY.CRITICAL ||
      (minAlertSeverity === 'HIGH' && payload.severity === INCIDENT_SEVERITY.HIGH);

    let alertNotificationIds = [];
    if (shouldAlertAdmins) {
      const adminIds = await userRepository.listActiveAdminIds(conn);
      alertNotificationIds = await notificationRepository.createNotificationsForUsers(
        adminIds,
        {
          type: payload.severity === INCIDENT_SEVERITY.CRITICAL ? 'CRITICAL_INCIDENT' : 'INCIDENT_ALERT',
          title: `${payload.severity} Incident: ${incidentNumber}`,
          message: payload.title,
          entityType: 'INCIDENT',
          entityId: id,
        },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_CREATED',
        entityType: 'INCIDENT',
        entityId: id,
        description: `Created ${payload.severity} incident ${incidentNumber}.`,
        metadata: { incidentNumber, severity: payload.severity, affectedAssetCount: assetIds.length },
        ipAddress,
        userAgent,
      },
      conn
    );

    const incidentRecord = await incidentRepository.findById(id, conn);
    return { incidentRecord, shouldAlertAdmins, alertNotificationIds };
  });

  if (created.shouldAlertAdmins) {
    await dispatchSnsSafely({
      notificationIds: created.alertNotificationIds,
      eventType: payload.severity === INCIDENT_SEVERITY.CRITICAL ? 'CRITICAL_INCIDENT' : 'INCIDENT_ALERT',
      subject: `[CloudDesk] ${payload.severity} Incident ${created.incidentRecord.incidentNumber}`,
      message: `${created.incidentRecord.incidentNumber}: ${payload.title}\nSeverity: ${payload.severity}\nService: ${payload.affectedService || 'General'}`,
      entityType: 'INCIDENT',
      entityId: created.incidentRecord.id,
      isCritical: payload.severity === INCIDENT_SEVERITY.CRITICAL,
    });
  }

  return created.incidentRecord;
}

export async function updateIncident({ incidentId, payload, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await incidentRepository.findRawByIdForUpdate(incidentId, conn);
    if (!raw) {
      throw ApiError.notFound('Incident not found.');
    }
    assertCanAccessIncident(raw, actor);

    const fieldsToUpdate = { ...payload };
    if (actor.roleCode === ROLES.TECHNICIAN) {
      const forbidden = Object.keys(fieldsToUpdate).filter(
        (k) => !['investigationNotes', 'rootCause', 'resolutionDetails'].includes(k)
      );
      if (forbidden.length > 0) {
        throw ApiError.forbidden(`Technicians cannot modify: ${forbidden.join(', ')}.`);
      }
    }

    await incidentRepository.updateIncident(incidentId, fieldsToUpdate, conn);

    let escalated = false;
    let escalatedNotifIds = [];
    if (fieldsToUpdate.severity && fieldsToUpdate.severity !== raw.severity) {
      const sevRank = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
      await incidentRepository.addHistory(
        {
          incidentId,
          actorId: actor.id,
          action: 'SEVERITY_CHANGED',
          fieldName: 'severity',
          oldValue: raw.severity,
          newValue: fieldsToUpdate.severity,
        },
        conn
      );
      if ((sevRank[fieldsToUpdate.severity] || 0) > (sevRank[raw.severity] || 0)) {
        escalated = true;
        const adminIds = await userRepository.listActiveAdminIds(conn);
        const recipients = [...adminIds, raw.assigned_to ? Number(raw.assigned_to) : null].filter(
          (id) => id && id !== actor.id
        );
        escalatedNotifIds = await notificationRepository.createNotificationsForUsers(
          recipients,
          {
            type: 'INCIDENT_ESCALATED',
            title: `Escalated ${raw.incident_number}: ${fieldsToUpdate.severity}`,
            message: `Severity increased from ${raw.severity} to ${fieldsToUpdate.severity}.`,
            entityType: 'INCIDENT',
            entityId: incidentId,
          },
          conn
        );
      }
    } else {
      await incidentRepository.addHistory(
        {
          incidentId,
          actorId: actor.id,
          action: 'UPDATED',
          note: `Updated fields: ${Object.keys(fieldsToUpdate).join(', ')}`,
        },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_UPDATED',
        entityType: 'INCIDENT',
        entityId: incidentId,
        description: `Updated incident ${raw.incident_number} (${Object.keys(fieldsToUpdate).join(', ')}).`,
        ipAddress,
        userAgent,
      },
      conn
    );

    const inc = await incidentRepository.findById(incidentId, conn);
    return { inc, escalated, escalatedNotifIds, previousSeverity: raw.severity };
  });

  if (updated.escalated) {
    await dispatchSnsSafely({
      notificationIds: updated.escalatedNotifIds,
      eventType: 'INCIDENT_ESCALATED',
      subject: `[CloudDesk] Incident Escalated: ${updated.inc.incidentNumber}`,
      message: `${updated.inc.incidentNumber} escalated from ${updated.previousSeverity} to ${updated.inc.severity}.`,
      entityType: 'INCIDENT',
      entityId: updated.inc.id,
      isCritical: updated.inc.severity === INCIDENT_SEVERITY.CRITICAL,
    });
  }

  return updated.inc;
}

export async function assignIncident({ incidentId, assigneeId, note, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await incidentRepository.findRawByIdForUpdate(incidentId, conn);
    if (!raw) {
      throw ApiError.notFound('Incident not found.');
    }

    const assignee = await userRepository.findByIdWithRole(assigneeId, conn);
    if (!assignee || !assignee.is_active) {
      throw ApiError.badRequest('Selected assignee account is invalid or inactive.');
    }
    if (assignee.role_code !== ROLES.TECHNICIAN && assignee.role_code !== ROLES.ADMIN) {
      throw ApiError.badRequest('Incidents can only be assigned to active Technicians or Administrators.');
    }

    await incidentRepository.updateAssignment(incidentId, assigneeId, conn);
    await incidentRepository.addHistory(
      {
        incidentId,
        actorId: actor.id,
        action: 'ASSIGNED',
        fieldName: 'assigned_to',
        oldValue: raw.assigned_to ? String(raw.assigned_to) : 'Unassigned',
        newValue: `${assignee.full_name} (${assignee.employee_code})`,
        note: note || null,
      },
      conn
    );

    if (Number(assignee.id) !== actor.id) {
      await notificationRepository.createNotification(
        {
          userId: Number(assignee.id),
          type: 'INCIDENT_ASSIGNED',
          title: `Incident assigned: ${raw.incident_number}`,
          message: raw.title,
          entityType: 'INCIDENT',
          entityId: incidentId,
        },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_ASSIGNED',
        entityType: 'INCIDENT',
        entityId: incidentId,
        description: `Assigned incident ${raw.incident_number} to ${assignee.employee_code}.`,
        ipAddress,
        userAgent,
      },
      conn
    );

    return incidentRepository.findById(incidentId, conn);
  });

  return updated;
}

export async function transitionStatus({
  incidentId,
  nextStatus,
  resolutionDetails,
  note,
  actor,
  ipAddress,
  userAgent,
}) {
  const updated = await withTransaction(async (conn) => {
    const raw = await incidentRepository.findRawByIdForUpdate(incidentId, conn);
    if (!raw) {
      throw ApiError.notFound('Incident not found.');
    }
    assertCanAccessIncident(raw, actor);

    const currentStatus = raw.status;
    if (currentStatus === nextStatus) {
      throw ApiError.conflict(`Incident is already in ${currentStatus} status.`);
    }
    if (!isValidIncidentTransition(currentStatus, nextStatus)) {
      throw ApiError.conflict(`Invalid incident transition from ${currentStatus} to ${nextStatus}.`);
    }

    if (actor.roleCode === ROLES.TECHNICIAN) {
      if (nextStatus === INCIDENT_STATUS.CLOSED || currentStatus === INCIDENT_STATUS.CLOSED) {
        throw ApiError.forbidden('Only administrators can close or reopen closed incidents.');
      }
    }

    const updateOpts = { status: nextStatus };
    let historyAction = 'STATUS_CHANGED';
    let historyNote = note || null;

    if (nextStatus === INCIDENT_STATUS.RESOLVED) {
      const details = String(resolutionDetails || raw.resolution_details || '').trim();
      if (details.length < 5) {
        throw ApiError.badRequest(
          'Resolution details (at least 5 characters) are required to resolve an incident.',
          [{ field: 'resolutionDetails', message: 'Provide at least 5 characters describing the resolution.' }],
          ERROR_CODES.VALIDATION_ERROR
        );
      }
      updateOpts.resolutionDetails = details;
      updateOpts.setResolvedAt = true;
      historyAction = 'RESOLVED';
      historyNote = details;
    } else if (nextStatus === INCIDENT_STATUS.CLOSED) {
      updateOpts.setClosedAt = true;
      historyAction = 'CLOSED';
    } else if (nextStatus === INCIDENT_STATUS.REOPENED) {
      updateOpts.clearResolvedClosed = true;
      historyAction = 'REOPENED';
    }

    await incidentRepository.updateStatus(incidentId, updateOpts, conn);
    await incidentRepository.addHistory(
      {
        incidentId,
        actorId: actor.id,
        action: historyAction,
        fieldName: 'status',
        oldValue: currentStatus,
        newValue: nextStatus,
        note: historyNote,
      },
      conn
    );

    let statusNotifIds = [];
    if (nextStatus === INCIDENT_STATUS.RESOLVED || nextStatus === INCIDENT_STATUS.REOPENED) {
      const adminIds = await userRepository.listActiveAdminIds(conn);
      const targets = [...adminIds, raw.assigned_to ? Number(raw.assigned_to) : null].filter(
        (id) => id && id !== actor.id
      );
      statusNotifIds = await notificationRepository.createNotificationsForUsers(
        targets,
        {
          type: nextStatus === INCIDENT_STATUS.RESOLVED ? 'INCIDENT_RESOLVED' : 'INCIDENT_REOPENED',
          title: `Incident ${raw.incident_number}: ${nextStatus}`,
          message: historyNote || `Status changed from ${currentStatus} to ${nextStatus}.`,
          entityType: 'INCIDENT',
          entityId: incidentId,
        },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_STATUS_CHANGED',
        entityType: 'INCIDENT',
        entityId: incidentId,
        description: `Changed incident ${raw.incident_number} from ${currentStatus} to ${nextStatus}.`,
        ipAddress,
        userAgent,
      },
      conn
    );

    const inc = await incidentRepository.findById(incidentId, conn);
    return { inc, statusNotifIds };
  });

  if (nextStatus === INCIDENT_STATUS.RESOLVED) {
    await dispatchSnsSafely({
      notificationIds: updated.statusNotifIds,
      eventType: 'INCIDENT_RESOLVED',
      subject: `[CloudDesk] Incident Resolved: ${updated.inc.incidentNumber}`,
      message: `${updated.inc.incidentNumber} marked RESOLVED.\n${updated.inc.resolutionDetails || ''}`,
      entityType: 'INCIDENT',
      entityId: updated.inc.id,
    });
  }

  return updated.inc;
}

export async function replaceIncidentAssets({ incidentId, assetIds, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await incidentRepository.findRawByIdForUpdate(incidentId, conn);
    if (!raw) {
      throw ApiError.notFound('Incident not found.');
    }

    const validIds = await validateAssetIdsExist(assetIds, conn);
    const { added, removed } = await incidentRepository.replaceLinkedAssets(incidentId, validIds, conn);

    for (const id of added) {
      await incidentRepository.addHistory(
        { incidentId, actorId: actor.id, action: 'ASSET_LINKED', newValue: `Asset #${id}` },
        conn
      );
    }
    for (const id of removed) {
      await incidentRepository.addHistory(
        { incidentId, actorId: actor.id, action: 'ASSET_UNLINKED', oldValue: `Asset #${id}` },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_ASSETS_UPDATED',
        entityType: 'INCIDENT',
        entityId: incidentId,
        description: `Updated affected assets for ${raw.incident_number} (+${added.length}/-${removed.length}).`,
        metadata: { added, removed },
        ipAddress,
        userAgent,
      },
      conn
    );

    return incidentRepository.findById(incidentId, conn);
  });

  return updated;
}

export async function addNote({ incidentId, note, actor, ipAddress, userAgent }) {
  await withTransaction(async (conn) => {
    const raw = await incidentRepository.findRawByIdForUpdate(incidentId, conn);
    if (!raw) {
      throw ApiError.notFound('Incident not found.');
    }
    assertCanAccessIncident(raw, actor);

    await incidentRepository.addHistory(
      { incidentId, actorId: actor.id, action: 'NOTE_ADDED', note },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'INCIDENT_NOTE_ADDED',
        entityType: 'INCIDENT',
        entityId: incidentId,
        description: `Added investigation note to ${raw.incident_number}.`,
        ipAddress,
        userAgent,
      },
      conn
    );
  });

  return incidentRepository.listHistory(incidentId);
}

export async function listHistory({ incidentId, actor }) {
  const raw = await incidentRepository.findRawByIdForUpdate(incidentId);
  if (!raw) {
    throw ApiError.notFound('Incident not found.');
  }
  assertCanAccessIncident(raw, actor);
  return incidentRepository.listHistory(incidentId);
}

import { ERROR_CODES } from '../constants/errorCodes.js';
import { ROLES } from '../constants/roles.js';
import {
  DEFAULT_SLA_HOURS,
  isValidTicketTransition,
  TICKET_PRIORITY,
  TICKET_STATUS,
} from '../constants/ticketStates.js';
import { withTransaction } from '../database/connection.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as notificationRepository from '../repositories/notification.repository.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import * as ticketRepository from '../repositories/ticket.repository.js';
import * as userRepository from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { generateBusinessId } from '../utils/idGenerator.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';
import { dispatchSnsSafely } from './notification.service.js';

const SETTING_KEYS = [
  'sla_hours_critical',
  'sla_hours_high',
  'sla_hours_medium',
  'sla_hours_low',
  'ticket_reopen_window_days',
  'allow_technician_self_assign',
];

function computeDueAt(priority, settings, baseDate = new Date()) {
  const key = `sla_hours_${priority.toLowerCase()}`;
  const configured = Number(settings[key]);
  const hours = Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_SLA_HOURS[priority] || 48;
  return new Date(baseDate.getTime() + hours * 60 * 60 * 1000);
}

function assertCanViewTicket(ticketRow, actor, { allowQueueRead = false, selfAssignEnabled = false } = {}) {
  if (actor.roleCode === ROLES.ADMIN) return;
  if (actor.roleCode === ROLES.EMPLOYEE) {
    if (Number(ticketRow.requester_id) !== actor.id) {
      throw ApiError.forbidden('You do not have permission to access this ticket.');
    }
    return;
  }
  if (actor.roleCode === ROLES.TECHNICIAN) {
    if (Number(ticketRow.assigned_to) === actor.id) return;
    if (allowQueueRead && selfAssignEnabled && ticketRow.status === TICKET_STATUS.OPEN && ticketRow.assigned_to === null) {
      return;
    }
    throw ApiError.forbidden('You can only access tickets assigned to you.');
  }
  throw ApiError.forbidden();
}

function isEmployee(actor) {
  return actor.roleCode === ROLES.EMPLOYEE;
}

export async function listTickets({ query, actor }) {
  const { page, limit, offset, sortBy, sortDir } = parsePagination(
    query,
    ticketRepository.ALLOWED_TICKET_SORT_COLUMNS,
    'created_at'
  );

  const settings = await settingsRepository.getSettingsMap(['allow_technician_self_assign']);
  const selfAssignEnabled = settings.allow_technician_self_assign !== false;

  const filters = {
    includeInternalCounts: !isEmployee(actor),
    status: query.status,
    priority: query.priority,
    category: query.category,
    overdue: query.overdue,
    fromDate: query.fromDate,
    toDate: query.toDate,
    search: query.search,
    sortBy,
    sortDir,
    limit,
    offset,
  };

  if (actor.roleCode === ROLES.ADMIN) {
    if (query.requesterId) filters.requesterId = query.requesterId;
    if (query.assignedTo) filters.assignedTo = query.assignedTo;
    if (query.unassigned) filters.unassignedOnly = true;
  } else if (actor.roleCode === ROLES.TECHNICIAN) {
    if (query.scope === 'queue') {
      if (!selfAssignEnabled) {
        throw ApiError.forbidden('Technician self-assignment queue is currently disabled by administrator.');
      }
      filters.status = TICKET_STATUS.OPEN;
      filters.unassignedOnly = true;
    } else {
      filters.assignedTo = actor.id;
    }
  } else {
    filters.requesterId = actor.id;
  }

  const { rows, totalItems } = await ticketRepository.listTickets(filters);
  return {
    tickets: rows,
    meta: buildPaginationMeta(page, limit, totalItems),
    permissions: {
      canSelfAssign: actor.roleCode === ROLES.TECHNICIAN && selfAssignEnabled,
    },
  };
}

export async function listTicketsForUser({ targetUserId, query, actor }) {
  if (actor.roleCode !== ROLES.ADMIN && actor.id !== targetUserId) {
    throw ApiError.forbidden('You do not have permission to view another user’s ticket history.');
  }

  const targetUser = await userRepository.findByIdWithRole(targetUserId);
  if (!targetUser) {
    throw ApiError.notFound('User not found.');
  }

  const { page, limit, offset, sortBy, sortDir } = parsePagination(
    query,
    ticketRepository.ALLOWED_TICKET_SORT_COLUMNS,
    'created_at'
  );

  const { rows, totalItems } = await ticketRepository.listTickets({
    includeInternalCounts: !isEmployee(actor),
    userParticipatedId: targetUserId,
    status: query.status,
    priority: query.priority,
    category: query.category,
    search: query.search,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  return {
    tickets: rows,
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}

export async function getTicketById({ ticketId, actor }) {
  const settings = await settingsRepository.getSettingsMap(SETTING_KEYS);
  const selfAssignEnabled = settings.allow_technician_self_assign !== false;

  const rawRow = await ticketRepository.findRawByIdForUpdate(ticketId);
  if (!rawRow) {
    throw ApiError.notFound('Ticket not found.');
  }
  assertCanViewTicket(rawRow, actor, { allowQueueRead: true, selfAssignEnabled });

  const ticket = await ticketRepository.findById(ticketId, {
    includeInternalCounts: !isEmployee(actor),
  });
  return ticket;
}

export async function createTicket({ payload, actor, ipAddress, userAgent }) {
  if (actor.roleCode !== ROLES.EMPLOYEE && actor.roleCode !== ROLES.ADMIN) {
    throw ApiError.forbidden('Only employees and administrators can create support tickets.');
  }

  const created = await withTransaction(async (conn) => {
    let requesterId = actor.id;
    if (actor.roleCode === ROLES.ADMIN && payload.requesterId) {
      const targetUser = await userRepository.findByIdWithRole(payload.requesterId, conn);
      if (!targetUser || !targetUser.is_active) {
        throw ApiError.badRequest('Selected requester account is invalid or inactive.');
      }
      requesterId = Number(targetUser.id);
    }

    if (payload.assetId) {
      const exists = await ticketRepository.assetExists(payload.assetId, conn);
      if (!exists) {
        throw ApiError.badRequest('Referenced IT asset does not exist.');
      }
      if (actor.roleCode === ROLES.EMPLOYEE) {
        const isAssigned = await ticketRepository.assetIsActivelyAssignedToUser(payload.assetId, requesterId, conn);
        if (!isAssigned) {
          throw ApiError.forbidden('You can only link IT assets currently assigned to you.');
        }
      }
    }

    const settings = await settingsRepository.getSettingsMap(SETTING_KEYS, conn);
    const ticketNumber = await generateBusinessId('TKT', conn);
    const dueAt = computeDueAt(payload.priority, settings);

    const newTicketId = await ticketRepository.createTicket(
      {
        ticketNumber,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        priority: payload.priority,
        requesterId,
        assetId: payload.assetId ?? null,
        dueAt,
      },
      conn
    );

    await ticketRepository.addHistory(
      {
        ticketId: newTicketId,
        actorId: actor.id,
        action: 'CREATED',
        newValue: TICKET_STATUS.OPEN,
        note: `Priority: ${payload.priority} | Category: ${payload.category}`,
      },
      conn
    );

    const adminIds = await userRepository.listActiveAdminIds(conn);
    const notifyTargets = adminIds.filter((id) => id !== actor.id);
    if (requesterId !== actor.id) {
      notifyTargets.push(requesterId);
    }
    const notificationIds = await notificationRepository.createNotificationsForUsers(
      notifyTargets,
      {
        type: 'TICKET_CREATED',
        title: `New ticket ${ticketNumber}`,
        message: `${payload.priority} — ${payload.title}`,
        entityType: 'TICKET',
        entityId: newTicketId,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'TICKET_CREATED',
        entityType: 'TICKET',
        entityId: newTicketId,
        description: `Created ticket ${ticketNumber} (${payload.priority}, ${payload.category}).`,
        metadata: { ticketNumber, priority: payload.priority, category: payload.category },
        ipAddress,
        userAgent,
      },
      conn
    );

    const ticket = await ticketRepository.findById(newTicketId, { includeInternalCounts: !isEmployee(actor) }, conn);
    return { ticket, notificationIds };
  });

  await dispatchSnsSafely({
    notificationIds: created.notificationIds,
    eventType: 'TICKET_CREATED',
    subject: `[CloudDesk] New Ticket ${created.ticket.ticketNumber}`,
    message: `${created.ticket.ticketNumber}: ${created.ticket.title}\nPriority: ${created.ticket.priority} | Category: ${created.ticket.category}`,
    entityType: 'TICKET',
    entityId: created.ticket.id,
    isCritical: created.ticket.priority === TICKET_PRIORITY.CRITICAL,
  });

  return created.ticket;
}

export async function updateTicket({ ticketId, payload, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId, conn);
    if (!raw) {
      throw ApiError.notFound('Ticket not found.');
    }

    assertCanViewTicket(raw, actor);

    const updateFields = {};
    const historyEntries = [];
    const settings = await settingsRepository.getSettingsMap(SETTING_KEYS, conn);

    if (actor.roleCode === ROLES.EMPLOYEE) {
      if (raw.status !== TICKET_STATUS.OPEN) {
        throw ApiError.conflict('Employees can only edit ticket details while status is OPEN.');
      }
      const forbiddenKeys = Object.keys(payload).filter((k) => k !== 'title' && k !== 'description');
      if (forbiddenKeys.length > 0) {
        throw ApiError.forbidden(`Employees cannot modify: ${forbiddenKeys.join(', ')}.`);
      }
      if (payload.title !== undefined && payload.title !== raw.title) {
        updateFields.title = payload.title;
        historyEntries.push({
          fieldName: 'title',
          oldValue: raw.title,
          newValue: payload.title,
          action: 'UPDATED',
        });
      }
      if (payload.description !== undefined && payload.description !== raw.description) {
        updateFields.description = payload.description;
        historyEntries.push({
          fieldName: 'description',
          oldValue: 'Updated',
          newValue: 'Updated',
          action: 'UPDATED',
        });
      }
    } else if (actor.roleCode === ROLES.TECHNICIAN) {
      const forbiddenKeys = Object.keys(payload).filter((k) => k !== 'priority');
      if (forbiddenKeys.length > 0) {
        throw ApiError.forbidden(`Technicians can only adjust priority on assigned tickets.`);
      }
      if (payload.priority !== undefined && payload.priority !== raw.priority) {
        if (raw.status === TICKET_STATUS.CLOSED) {
          throw ApiError.conflict('Cannot change priority on a CLOSED ticket.');
        }
        updateFields.priority = payload.priority;
        updateFields.dueAt = computeDueAt(payload.priority, settings, new Date(raw.created_at));
        historyEntries.push({
          fieldName: 'priority',
          oldValue: raw.priority,
          newValue: payload.priority,
          action: 'PRIORITY_CHANGED',
        });
      }
    } else {
      // ADMIN
      if (payload.assetId !== undefined && payload.assetId !== null) {
        const exists = await ticketRepository.assetExists(payload.assetId, conn);
        if (!exists) throw ApiError.badRequest('Referenced IT asset does not exist.');
      }
      for (const field of ['title', 'description', 'category', 'assetId']) {
        const dbCol = field === 'assetId' ? 'asset_id' : field;
        if (payload[field] !== undefined && payload[field] !== raw[dbCol]) {
          updateFields[field] = payload[field];
          historyEntries.push({
            fieldName: dbCol,
            oldValue: field === 'description' ? 'Previous' : raw[dbCol],
            newValue: field === 'description' ? 'Updated' : payload[field],
            action: 'UPDATED',
          });
        }
      }
      if (payload.priority !== undefined && payload.priority !== raw.priority) {
        updateFields.priority = payload.priority;
        if (raw.status !== TICKET_STATUS.RESOLVED && raw.status !== TICKET_STATUS.CLOSED) {
          updateFields.dueAt = computeDueAt(payload.priority, settings, new Date(raw.created_at));
        }
        historyEntries.push({
          fieldName: 'priority',
          oldValue: raw.priority,
          newValue: payload.priority,
          action: 'PRIORITY_CHANGED',
        });
      }
    }

    if (Object.keys(updateFields).length > 0) {
      await ticketRepository.updateTicketFields(ticketId, updateFields, conn);
      for (const entry of historyEntries) {
        await ticketRepository.addHistory({ ticketId, actorId: actor.id, ...entry }, conn);
      }

      if (updateFields.priority === TICKET_PRIORITY.CRITICAL && actor.roleCode === ROLES.TECHNICIAN) {
        const adminIds = await userRepository.listActiveAdminIds(conn);
        await notificationRepository.createNotificationsForUsers(
          adminIds,
          {
            type: 'TICKET_PRIORITY',
            title: `Escalated to CRITICAL: ${raw.ticket_number}`,
            message: `${actor.fullName} escalated priority from ${raw.priority} to CRITICAL.`,
            entityType: 'TICKET',
            entityId: ticketId,
          },
          conn
        );
      }

      await activityLogRepository.recordActivity(
        {
          actorId: actor.id,
          actorRole: actor.roleCode,
          action: updateFields.priority ? 'TICKET_PRIORITY_CHANGED' : 'TICKET_UPDATED',
          entityType: 'TICKET',
          entityId: ticketId,
          description: `Updated ticket ${raw.ticket_number} (${Object.keys(updateFields).join(', ')}).`,
          metadata: { ticketNumber: raw.ticket_number, fields: Object.keys(updateFields) },
          ipAddress,
          userAgent,
        },
        conn
      );
    }

    return ticketRepository.findById(ticketId, { includeInternalCounts: !isEmployee(actor) }, conn);
  });

  return updated;
}

export async function assignTicket({ ticketId, assigneeId, note, actor, ipAddress, userAgent }) {
  const updated = await withTransaction(async (conn) => {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId, conn);
    if (!raw) {
      throw ApiError.notFound('Ticket not found.');
    }

    if (raw.status === TICKET_STATUS.CLOSED || raw.status === TICKET_STATUS.RESOLVED) {
      throw ApiError.conflict(`Cannot assign a ticket while status is ${raw.status}.`);
    }

    const settings = await settingsRepository.getSettingsMap(['allow_technician_self_assign'], conn);
    const selfAssignEnabled = settings.allow_technician_self_assign !== false;

    if (actor.roleCode === ROLES.EMPLOYEE) {
      throw ApiError.forbidden('Employees cannot assign tickets.');
    }

    if (actor.roleCode === ROLES.TECHNICIAN) {
      if (!selfAssignEnabled) {
        throw ApiError.forbidden('Technician self-assignment is currently disabled.');
      }
      if (assigneeId !== actor.id) {
        throw ApiError.forbidden('Technicians may only self-assign tickets to themselves.');
      }
      if (raw.status !== TICKET_STATUS.OPEN || raw.assigned_to !== null) {
        throw ApiError.conflict('Only unassigned OPEN tickets can be claimed.');
      }
    }

    const assignee = await userRepository.findByIdWithRole(assigneeId, conn);
    if (!assignee || !assignee.is_active) {
      throw ApiError.badRequest('Selected assignee account is invalid or inactive.');
    }
    if (assignee.role_code !== ROLES.TECHNICIAN && assignee.role_code !== ROLES.ADMIN) {
      throw ApiError.badRequest('Tickets can only be assigned to active Technicians or Administrators.');
    }

    const isReassign = raw.assigned_to !== null && Number(raw.assigned_to) !== Number(assigneeId);
    const nextStatus =
      raw.status === TICKET_STATUS.OPEN || raw.status === TICKET_STATUS.REOPENED
        ? TICKET_STATUS.ASSIGNED
        : raw.status;

    await ticketRepository.updateAssignment(ticketId, { assignedTo: assigneeId, status: nextStatus }, conn);

    await ticketRepository.addHistory(
      {
        ticketId,
        actorId: actor.id,
        action: isReassign ? 'REASSIGNED' : 'ASSIGNED',
        fieldName: 'assigned_to',
        oldValue: raw.assigned_to ? String(raw.assigned_to) : 'Unassigned',
        newValue: `${assignee.full_name} (${assignee.employee_code})`,
        note: note || null,
      },
      conn
    );

    if (nextStatus !== raw.status) {
      await ticketRepository.addHistory(
        {
          ticketId,
          actorId: actor.id,
          action: 'STATUS_CHANGED',
          fieldName: 'status',
          oldValue: raw.status,
          newValue: nextStatus,
        },
        conn
      );
    }

    const notifyTargets = [Number(raw.requester_id), Number(assigneeId)].filter((id) => id !== actor.id);
    const notificationIds = await notificationRepository.createNotificationsForUsers(
      notifyTargets,
      {
        type: 'TICKET_ASSIGNED',
        title: `Ticket ${raw.ticket_number} ${isReassign ? 'reassigned' : 'assigned'}`,
        message: `Assigned to ${assignee.full_name}.`,
        entityType: 'TICKET',
        entityId: ticketId,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: isReassign ? 'TICKET_REASSIGNED' : 'TICKET_ASSIGNED',
        entityType: 'TICKET',
        entityId: ticketId,
        description: `${isReassign ? 'Reassigned' : 'Assigned'} ${raw.ticket_number} to ${assignee.employee_code}.`,
        metadata: { ticketNumber: raw.ticket_number, assigneeId, assigneeCode: assignee.employee_code },
        ipAddress,
        userAgent,
      },
      conn
    );

    const ticket = await ticketRepository.findById(ticketId, { includeInternalCounts: !isEmployee(actor) }, conn);
    return { ticket, notificationIds, assigneeName: assignee.full_name };
  });

  await dispatchSnsSafely({
    notificationIds: updated.notificationIds,
    eventType: 'TICKET_ASSIGNED',
    subject: `[CloudDesk] Ticket ${updated.ticket.ticketNumber} Assigned`,
    message: `${updated.ticket.ticketNumber} has been assigned to ${updated.assigneeName}.`,
    entityType: 'TICKET',
    entityId: updated.ticket.id,
  });

  return updated.ticket;
}

export async function transitionStatus({
  ticketId,
  nextStatus,
  resolutionNotes,
  reason,
  actor,
  ipAddress,
  userAgent,
}) {
  const updated = await withTransaction(async (conn) => {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId, conn);
    if (!raw) {
      throw ApiError.notFound('Ticket not found.');
    }

    assertCanViewTicket(raw, actor);

    const currentStatus = raw.status;
    if (currentStatus === nextStatus) {
      throw ApiError.conflict(`Ticket is already in ${currentStatus} status.`);
    }

    if (!isValidTicketTransition(currentStatus, nextStatus)) {
      throw ApiError.conflict(
        `Invalid status transition from ${currentStatus} to ${nextStatus}.`,
        ERROR_CODES.CONFLICT
      );
    }

    const settings = await settingsRepository.getSettingsMap(['ticket_reopen_window_days'], conn);
    const reopenWindowDays = Number(settings.ticket_reopen_window_days || 7);

    // Role-specific transition rules matching docs/SYSTEM_ARCHITECTURE.md
    if (actor.roleCode === ROLES.EMPLOYEE) {
      const canCancelOpen = currentStatus === TICKET_STATUS.OPEN && nextStatus === TICKET_STATUS.CLOSED;
      const canConfirmResolved = currentStatus === TICKET_STATUS.RESOLVED && nextStatus === TICKET_STATUS.CLOSED;
      const canReopenResolved = currentStatus === TICKET_STATUS.RESOLVED && nextStatus === TICKET_STATUS.REOPENED;
      const canReopenClosed = currentStatus === TICKET_STATUS.CLOSED && nextStatus === TICKET_STATUS.REOPENED;

      if (!canCancelOpen && !canConfirmResolved && !canReopenResolved && !canReopenClosed) {
        throw ApiError.forbidden(`Employees cannot transition a ticket from ${currentStatus} to ${nextStatus}.`);
      }

      if (canReopenClosed && raw.closed_at) {
        const elapsedMs = Date.now() - new Date(raw.closed_at).getTime();
        const maxMs = reopenWindowDays * 24 * 60 * 60 * 1000;
        if (elapsedMs > maxMs) {
          throw ApiError.forbidden(
            `Closed tickets can only be reopened by the owner within ${reopenWindowDays} day(s). Please submit a new ticket.`
          );
        }
      }
    } else if (actor.roleCode === ROLES.TECHNICIAN) {
      const techAllowed =
        (currentStatus === TICKET_STATUS.ASSIGNED && nextStatus === TICKET_STATUS.IN_PROGRESS) ||
        (currentStatus === TICKET_STATUS.IN_PROGRESS && nextStatus === TICKET_STATUS.RESOLVED) ||
        (currentStatus === TICKET_STATUS.REOPENED && nextStatus === TICKET_STATUS.IN_PROGRESS);
      if (!techAllowed) {
        throw ApiError.forbidden(`Technicians cannot transition a ticket from ${currentStatus} to ${nextStatus}.`);
      }
    }

    // Mandatory field checks per target state
    const statusUpdate = { status: nextStatus };
    let historyAction = 'STATUS_CHANGED';
    let historyNote = reason || null;

    if (nextStatus === TICKET_STATUS.IN_PROGRESS) {
      statusUpdate.setFirstResponded = true;
    } else if (nextStatus === TICKET_STATUS.OPEN) {
      statusUpdate.assignedTo = null;
    } else if (nextStatus === TICKET_STATUS.RESOLVED) {
      const trimmedNotes = String(resolutionNotes || '').trim();
      if (trimmedNotes.length < 5) {
        throw ApiError.badRequest(
          'Resolution notes (at least 5 characters) are required to resolve a ticket.',
          [{ field: 'resolutionNotes', message: 'Provide at least 5 characters describing the resolution.' }],
          ERROR_CODES.VALIDATION_ERROR
        );
      }
      statusUpdate.resolutionNotes = trimmedNotes;
      statusUpdate.setResolvedAt = true;
      statusUpdate.setFirstResponded = true;
      historyAction = 'RESOLVED';
      historyNote = trimmedNotes;
    } else if (nextStatus === TICKET_STATUS.CLOSED) {
      statusUpdate.setClosedAt = true;
      historyAction = 'CLOSED';
      historyNote = reason || (currentStatus === TICKET_STATUS.OPEN ? 'Cancelled before assignment' : 'Confirmed closed');
    } else if (nextStatus === TICKET_STATUS.REOPENED) {
      const trimmedReason = String(reason || '').trim();
      if (trimmedReason.length < 5) {
        throw ApiError.badRequest(
          'A reason (at least 5 characters) is required to reopen a ticket.',
          [{ field: 'reason', message: 'Provide at least 5 characters explaining why this ticket is being reopened.' }],
          ERROR_CODES.VALIDATION_ERROR
        );
      }
      statusUpdate.clearResolvedClosed = true;
      statusUpdate.incrementReopened = true;
      historyAction = 'REOPENED';
      historyNote = trimmedReason;
    }

    await ticketRepository.updateStatus(ticketId, statusUpdate, conn);

    await ticketRepository.addHistory(
      {
        ticketId,
        actorId: actor.id,
        action: historyAction,
        fieldName: 'status',
        oldValue: currentStatus,
        newValue: nextStatus,
        note: historyNote,
      },
      conn
    );

    const notifType =
      nextStatus === TICKET_STATUS.RESOLVED
        ? 'TICKET_RESOLVED'
        : nextStatus === TICKET_STATUS.REOPENED
          ? 'TICKET_REOPENED'
          : 'TICKET_STATUS';
    const notifyTargets = [Number(raw.requester_id), raw.assigned_to ? Number(raw.assigned_to) : null].filter(
      (id) => id && id !== actor.id
    );
    const notificationIds = await notificationRepository.createNotificationsForUsers(
      notifyTargets,
      {
        type: notifType,
        title: `Ticket ${raw.ticket_number}: ${nextStatus}`,
        message: historyNote || `Status changed from ${currentStatus} to ${nextStatus}.`,
        entityType: 'TICKET',
        entityId: ticketId,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'TICKET_STATUS_CHANGED',
        entityType: 'TICKET',
        entityId: ticketId,
        description: `Changed ${raw.ticket_number} status from ${currentStatus} to ${nextStatus}.`,
        metadata: { ticketNumber: raw.ticket_number, from: currentStatus, to: nextStatus },
        ipAddress,
        userAgent,
      },
      conn
    );

    const ticket = await ticketRepository.findById(ticketId, { includeInternalCounts: !isEmployee(actor) }, conn);
    return { ticket, notificationIds, notifType };
  });

  if (nextStatus === TICKET_STATUS.RESOLVED || nextStatus === TICKET_STATUS.REOPENED) {
    await dispatchSnsSafely({
      notificationIds: updated.notificationIds,
      eventType: updated.notifType,
      subject: `[CloudDesk] Ticket ${updated.ticket.ticketNumber}: ${nextStatus}`,
      message: `${updated.ticket.ticketNumber} moved to ${nextStatus}.\n${updated.ticket.resolutionNotes || reason || ''}`,
      entityType: 'TICKET',
      entityId: updated.ticket.id,
    });
  }

  return updated.ticket;
}

export async function listComments({ ticketId, actor }) {
  const settings = await settingsRepository.getSettingsMap(['allow_technician_self_assign']);
  const raw = await ticketRepository.findRawByIdForUpdate(ticketId);
  if (!raw) {
    throw ApiError.notFound('Ticket not found.');
  }
  assertCanViewTicket(raw, actor, {
    allowQueueRead: true,
    selfAssignEnabled: settings.allow_technician_self_assign !== false,
  });

  return ticketRepository.listComments(ticketId, { includeInternal: !isEmployee(actor) });
}

export async function addComment({ ticketId, body, isInternal, actor, ipAddress, userAgent }) {
  if (isEmployee(actor) && isInternal) {
    throw ApiError.forbidden('Employees cannot add internal troubleshooting notes.');
  }

  const comment = await withTransaction(async (conn) => {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId, conn);
    if (!raw) {
      throw ApiError.notFound('Ticket not found.');
    }
    assertCanViewTicket(raw, actor);

    const safeInternal = isEmployee(actor) ? false : Boolean(isInternal);
    const createdComment = await ticketRepository.addComment(
      { ticketId, authorId: actor.id, body, isInternal: safeInternal },
      conn
    );

    if (!isEmployee(actor) && !safeInternal) {
      await ticketRepository.touchFirstResponded(ticketId, conn);
    }

    await ticketRepository.addHistory(
      {
        ticketId,
        actorId: actor.id,
        action: safeInternal ? 'INTERNAL_NOTE_ADDED' : 'COMMENT_ADDED',
        note: safeInternal ? 'Internal troubleshooting note added.' : 'Public comment added.',
      },
      conn
    );

    // Internal notes MUST NEVER notify the Employee requester
    if (!safeInternal) {
      const recipients = [];
      if (actor.id !== Number(raw.requester_id)) recipients.push(Number(raw.requester_id));
      if (raw.assigned_to && actor.id !== Number(raw.assigned_to)) recipients.push(Number(raw.assigned_to));
      await notificationRepository.createNotificationsForUsers(
        recipients,
        {
          type: 'TICKET_COMMENT',
          title: `New comment on ${raw.ticket_number}`,
          message: `${actor.fullName}: ${body.slice(0, 140)}`,
          entityType: 'TICKET',
          entityId: ticketId,
        },
        conn
      );
    }

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: safeInternal ? 'TICKET_INTERNAL_NOTE_ADDED' : 'TICKET_COMMENT_ADDED',
        entityType: 'TICKET',
        entityId: ticketId,
        description: `Added ${safeInternal ? 'internal note' : 'comment'} on ${raw.ticket_number}.`,
        ipAddress,
        userAgent,
      },
      conn
    );

    return createdComment;
  });

  return comment;
}

export async function listHistory({ ticketId, actor }) {
  const settings = await settingsRepository.getSettingsMap(['allow_technician_self_assign']);
  const raw = await ticketRepository.findRawByIdForUpdate(ticketId);
  if (!raw) {
    throw ApiError.notFound('Ticket not found.');
  }
  assertCanViewTicket(raw, actor, {
    allowQueueRead: true,
    selfAssignEnabled: settings.allow_technician_self_assign !== false,
  });

  return ticketRepository.listHistory(ticketId, { includeInternal: !isEmployee(actor) });
}

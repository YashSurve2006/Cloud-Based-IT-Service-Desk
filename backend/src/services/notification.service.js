import { logger } from '../config/logger.js';
import { ROLES } from '../constants/roles.js';
import { publishNotificationEvent } from '../integrations/sns.service.js';
import * as notificationRepository from '../repositories/notification.repository.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

// Throttle SLA check per user to avoid unnecessary queries during 30s bell polling
const lastSlaSyncByUser = new Map();
const SLA_SYNC_INTERVAL_MS = 5 * 60 * 1000;

async function syncSlaAlertsSafely(actor) {
  if (actor.roleCode !== ROLES.ADMIN && actor.roleCode !== ROLES.TECHNICIAN) return;
  const lastRun = lastSlaSyncByUser.get(actor.id) || 0;
  if (Date.now() - lastRun < SLA_SYNC_INTERVAL_MS) return;
  lastSlaSyncByUser.set(actor.id, Date.now());

  try {
    const candidates = await notificationRepository.findSlaAlertCandidatesForStaff(
      actor.id,
      actor.roleCode === ROLES.ADMIN
    );
    for (const ticket of candidates) {
      const exists = await notificationRepository.existsForUserEntityType(
        actor.id,
        ticket.alert_type,
        'TICKET',
        Number(ticket.id)
      );
      if (!exists) {
        await notificationRepository.createNotification({
          userId: actor.id,
          type: ticket.alert_type,
          title:
            ticket.alert_type === 'SLA_OVERDUE'
              ? `SLA overdue: ${ticket.ticket_number}`
              : `SLA due soon: ${ticket.ticket_number}`,
          message: ticket.title,
          entityType: 'TICKET',
          entityId: Number(ticket.id),
        });
      }
    }
  } catch (err) {
    logger.warn({ errName: err?.name, userId: actor.id }, 'SLA alert sync skipped due to error');
  }
}

export async function dispatchSnsSafely({
  notificationIds = [],
  eventType,
  subject,
  message,
  entityType,
  entityId,
  isCritical = false,
  dedupKey = null,
}) {
  try {
    const settings = await settingsRepository.getSettingsMap(['sns_notifications_enabled']);
    const result = await publishNotificationEvent(
      { eventType, subject, message, entityType, entityId, isCritical, dedupKey },
      { settingEnabled: settings.sns_notifications_enabled === true }
    );
    if (result.published && result.messageId && notificationIds.length > 0) {
      await notificationRepository.attachSnsMessageId(notificationIds, result.messageId);
    }
    return result;
  } catch (err) {
    logger.warn({ eventType, entityType, entityId, errName: err?.name }, 'SNS dispatch failed gracefully');
    return { published: false, reason: 'DISPATCH_ERROR', messageId: null };
  }
}

export async function listNotifications({ query, actor }) {
  await syncSlaAlertsSafely(actor);
  const { page, limit, offset } = parsePagination(query, { created_at: 'created_at' }, 'created_at');

  const [{ rows, totalItems }, unreadCount] = await Promise.all([
    notificationRepository.listForUser({
      userId: actor.id,
      isRead: query.isRead,
      limit,
      offset,
    }),
    notificationRepository.countUnread(actor.id),
  ]);

  return {
    notifications: rows,
    meta: { ...buildPaginationMeta(page, limit, totalItems), unreadCount },
  };
}

export async function getUnreadCount({ actor }) {
  await syncSlaAlertsSafely(actor);
  const unreadCount = await notificationRepository.countUnread(actor.id);
  return { unreadCount };
}

export async function markAsRead({ notificationId, actor }) {
  const updated = await notificationRepository.markRead(notificationId, actor.id);
  if (!updated) {
    throw ApiError.notFound('Notification not found.');
  }
  const unreadCount = await notificationRepository.countUnread(actor.id);
  return { updated: true, unreadCount };
}

export async function markAllAsRead({ actor }) {
  const updatedCount = await notificationRepository.markAllRead(actor.id);
  return { updatedCount, unreadCount: 0 };
}

export async function deleteNotification({ notificationId, actor }) {
  const deleted = await notificationRepository.deleteForUser(notificationId, actor.id);
  if (!deleted) {
    throw ApiError.notFound('Notification not found.');
  }
  const unreadCount = await notificationRepository.countUnread(actor.id);
  return { deleted: true, unreadCount };
}

import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

export async function createNotification(
  { userId, type, title, message, entityType = null, entityId = null, snsMessageId = null },
  conn
) {
  if (!userId) return null;
  const [result] = await executor(conn).execute(
    `INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, sns_message_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      String(type).slice(0, 50),
      String(title).slice(0, 160),
      String(message).slice(0, 500),
      entityType,
      entityId,
      snsMessageId,
    ]
  );
  return Number(result.insertId);
}

export async function createNotificationsForUsers(userIds, payload, conn) {
  const uniqueIds = [...new Set((userIds || []).filter((id) => Number.isInteger(Number(id))))];
  const createdIds = [];
  for (const userId of uniqueIds) {
    const id = await createNotification({ ...payload, userId: Number(userId) }, conn);
    if (id) createdIds.push(id);
  }
  return createdIds;
}

export async function attachSnsMessageId(notificationIds, snsMessageId, conn) {
  if (!snsMessageId || !Array.isArray(notificationIds) || notificationIds.length === 0) return;
  const placeholders = notificationIds.map(() => '?').join(', ');
  await executor(conn).execute(
    `UPDATE notifications SET sns_message_id = ? WHERE id IN (${placeholders})`,
    [snsMessageId, ...notificationIds]
  );
}

export async function listForUser({ userId, isRead, limit, offset }, conn) {
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (typeof isRead === 'boolean') {
    conditions.push('is_read = ?');
    params.push(isRead ? 1 : 0);
  }

  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  if (!Number.isInteger(safeLimit) || safeLimit < 1 || safeLimit > 100) {
    throw new Error('Invalid pagination limit');
  }
  if (!Number.isInteger(safeOffset) || safeOffset < 0) {
    throw new Error('Invalid pagination offset');
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;
  const db = executor(conn);

  const [[countRow]] = await db.execute(`SELECT COUNT(*) AS total FROM notifications ${whereSql}`, params);
  const [rows] = await db.execute(
    `SELECT id, user_id, type, title, message, entity_type, entity_id, is_read, read_at, sns_message_id, created_at
     FROM notifications
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      type: r.type,
      title: r.title,
      message: r.message,
      entityType: r.entity_type ?? null,
      entityId: r.entity_id ? Number(r.entity_id) : null,
      isRead: Boolean(r.is_read),
      readAt: isoOrNull(r.read_at),
      snsDelivered: Boolean(r.sns_message_id),
      createdAt: isoOrNull(r.created_at),
    })),
    totalItems: Number(countRow?.total || 0),
  };
}

export async function countUnread(userId, conn) {
  const [[row]] = await executor(conn).execute(
    'SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = FALSE',
    [userId]
  );
  return Number(row?.cnt || 0);
}

export async function markRead(notificationId, userId, conn) {
  const [result] = await executor(conn).execute(
    `UPDATE notifications
     SET is_read = TRUE, read_at = COALESCE(read_at, UTC_TIMESTAMP())
     WHERE id = ? AND user_id = ?`,
    [notificationId, userId]
  );
  return result.affectedRows > 0;
}

export async function markAllRead(userId, conn) {
  const [result] = await executor(conn).execute(
    `UPDATE notifications
     SET is_read = TRUE, read_at = UTC_TIMESTAMP()
     WHERE user_id = ? AND is_read = FALSE`,
    [userId]
  );
  return Number(result.affectedRows || 0);
}

export async function deleteForUser(notificationId, userId, conn) {
  const [result] = await executor(conn).execute(
    'DELETE FROM notifications WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );
  return result.affectedRows > 0;
}

export async function existsForUserEntityType(userId, type, entityType, entityId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT id
     FROM notifications
     WHERE user_id = ? AND type = ? AND entity_type = ? AND entity_id = ?
     LIMIT 1`,
    [userId, type, entityType, entityId]
  );
  return rows.length > 0;
}

export async function findSlaAlertCandidatesForStaff(userId, isAdmin, conn) {
  const scopeSql = isAdmin ? '1 = 1' : 'assigned_to = ?';
  const params = isAdmin ? [] : [userId];
  const [rows] = await executor(conn).execute(
    `SELECT id, ticket_number, title, due_at, status,
            CASE WHEN due_at < UTC_TIMESTAMP() THEN 'SLA_OVERDUE' ELSE 'SLA_APPROACHING' END AS alert_type
     FROM tickets
     WHERE ${scopeSql}
       AND status NOT IN ('RESOLVED', 'CLOSED')
       AND due_at IS NOT NULL
       AND due_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 2 HOUR)
     LIMIT 25`,
    params
  );
  return rows;
}

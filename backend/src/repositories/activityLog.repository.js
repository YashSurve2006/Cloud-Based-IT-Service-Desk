import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export async function recordActivity(
  { actorId = null, actorRole = null, action, entityType, entityId = null, description, metadata = null, ipAddress = null, userAgent = null },
  conn
) {
  await executor(conn).execute(
    `INSERT INTO activity_logs
      (actor_id, actor_role, action, entity_type, entity_id, description, metadata_json, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      actorId,
      actorRole,
      action,
      entityType,
      entityId,
      String(description).slice(0, 500),
      metadata ? JSON.stringify(metadata) : null,
      ipAddress ? String(ipAddress).slice(0, 45) : null,
      userAgent ? String(userAgent).slice(0, 255) : null,
    ]
  );
}

function parseMeta(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

export async function listActivityLogs(
  { actorId, action, entityType, entityId, fromDate, toDate, search, limit, offset },
  conn
) {
  const conditions = [];
  const params = [];

  if (actorId) {
    conditions.push('al.actor_id = ?');
    params.push(actorId);
  }
  if (action) {
    conditions.push('al.action = ?');
    params.push(action);
  }
  if (entityType) {
    conditions.push('al.entity_type = ?');
    params.push(entityType);
  }
  if (entityId) {
    conditions.push('al.entity_id = ?');
    params.push(entityId);
  }
  if (fromDate) {
    conditions.push('al.created_at >= ?');
    params.push(fromDate);
  }
  if (toDate) {
    conditions.push('al.created_at <= ?');
    params.push(toDate);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(al.description LIKE ? OR al.action LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  if (!Number.isInteger(safeLimit) || safeLimit < 1 || safeLimit > 100) {
    throw new Error('Invalid pagination limit');
  }
  if (!Number.isInteger(safeOffset) || safeOffset < 0) {
    throw new Error('Invalid pagination offset');
  }

  const db = executor(conn);
  const [[countRow]] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.actor_id
     ${whereSql}`,
    params
  );
  const totalItems = Number(countRow?.total || 0);

  const [rows] = await db.execute(
    `SELECT
       al.id,
       al.actor_id,
       u.full_name AS actor_name,
       u.employee_code AS actor_code,
       u.email AS actor_email,
       al.actor_role,
       al.action,
       al.entity_type,
       al.entity_id,
       al.description,
       al.metadata_json,
       al.ip_address,
       al.user_agent,
       al.created_at
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.actor_id
     ${whereSql}
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      actor: r.actor_id
        ? {
            id: Number(r.actor_id),
            fullName: r.actor_name || 'Unknown User',
            employeeCode: r.actor_code || null,
            email: r.actor_email || null,
            roleCode: r.actor_role || null,
          }
        : null,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id ? Number(r.entity_id) : null,
      description: r.description,
      metadata: parseMeta(r.metadata_json),
      ipAddress: r.ip_address ?? null,
      userAgent: r.user_agent ?? null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    })),
    totalItems,
  };
}

export async function listFilterFacets(conn) {
  const db = executor(conn);
  const [[actionRows], [entityRows]] = await Promise.all([
    db.execute('SELECT DISTINCT action FROM activity_logs ORDER BY action ASC'),
    db.execute('SELECT DISTINCT entity_type FROM activity_logs ORDER BY entity_type ASC'),
  ]);
  return {
    actions: actionRows.map((r) => r.action),
    entityTypes: entityRows.map((r) => r.entity_type),
  };
}

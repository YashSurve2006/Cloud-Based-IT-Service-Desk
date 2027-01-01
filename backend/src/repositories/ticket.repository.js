import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export const ALLOWED_TICKET_SORT_COLUMNS = Object.freeze({
  created_at: 't.created_at',
  updated_at: 't.updated_at',
  due_at: 't.due_at',
  priority: "FIELD(t.priority, 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
  status: 't.status',
  ticket_number: 't.ticket_number',
});

const TICKET_SELECT = `
  SELECT
    t.id,
    t.ticket_number,
    t.title,
    t.description,
    t.category,
    t.priority,
    t.status,
    t.requester_id,
    req.employee_code AS requester_code,
    req.full_name AS requester_name,
    req.email AS requester_email,
    req.department AS requester_department,
    t.assigned_to,
    asn.employee_code AS assignee_code,
    asn.full_name AS assignee_name,
    asn.email AS assignee_email,
    t.asset_id,
    a.asset_tag,
    a.asset_name,
    a.category AS asset_category,
    t.resolution_notes,
    t.reopened_count,
    t.due_at,
    t.first_responded_at,
    t.resolved_at,
    t.closed_at,
    t.created_at,
    t.updated_at,
    (SELECT COUNT(*) FROM ticket_comments tc WHERE tc.ticket_id = t.id AND (? = 1 OR tc.is_internal = FALSE)) AS comment_count,
    (SELECT COUNT(*) FROM ticket_attachments ta WHERE ta.ticket_id = t.id) AS attachment_count
  FROM tickets t
  INNER JOIN users req ON req.id = t.requester_id
  LEFT JOIN users asn ON asn.id = t.assigned_to
  LEFT JOIN assets a ON a.id = t.asset_id
`;

function isoOrNull(value) {
  return value ? new Date(value).toISOString() : null;
}

export function mapTicketRow(row) {
  if (!row) return null;
  const dueAtIso = isoOrNull(row.due_at);
  const isTerminal = row.status === 'RESOLVED' || row.status === 'CLOSED';
  const isOverdue = Boolean(dueAtIso && !isTerminal && new Date(dueAtIso).getTime() < Date.now());

  return {
    id: Number(row.id),
    ticketNumber: row.ticket_number,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    requester: {
      id: Number(row.requester_id),
      employeeCode: row.requester_code,
      fullName: row.requester_name,
      email: row.requester_email,
      department: row.requester_department ?? null,
    },
    assignee: row.assigned_to
      ? {
          id: Number(row.assigned_to),
          employeeCode: row.assignee_code,
          fullName: row.assignee_name,
          email: row.assignee_email,
        }
      : null,
    asset: row.asset_id
      ? {
          id: Number(row.asset_id),
          assetTag: row.asset_tag,
          assetName: row.asset_name,
          category: row.asset_category,
        }
      : null,
    resolutionNotes: row.resolution_notes ?? null,
    reopenedCount: Number(row.reopened_count || 0),
    dueAt: dueAtIso,
    isOverdue,
    firstRespondedAt: isoOrNull(row.first_responded_at),
    resolvedAt: isoOrNull(row.resolved_at),
    closedAt: isoOrNull(row.closed_at),
    commentCount: Number(row.comment_count || 0),
    attachmentCount: Number(row.attachment_count || 0),
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  };
}

export async function listTickets(
  {
    includeInternalCounts,
    requesterId,
    assignedTo,
    unassignedOnly,
    userParticipatedId,
    status,
    priority,
    category,
    overdue,
    fromDate,
    toDate,
    search,
    sortBy,
    sortDir,
    limit,
    offset,
  },
  conn
) {
  const conditions = [];
  const params = [];

  if (userParticipatedId) {
    conditions.push('(t.requester_id = ? OR t.assigned_to = ?)');
    params.push(userParticipatedId, userParticipatedId);
  }
  if (requesterId) {
    conditions.push('t.requester_id = ?');
    params.push(requesterId);
  }
  if (assignedTo) {
    conditions.push('t.assigned_to = ?');
    params.push(assignedTo);
  }
  if (unassignedOnly) {
    conditions.push('t.assigned_to IS NULL');
  }
  if (status) {
    conditions.push('t.status = ?');
    params.push(status);
  }
  if (priority) {
    conditions.push('t.priority = ?');
    params.push(priority);
  }
  if (category) {
    conditions.push('t.category = ?');
    params.push(category);
  }
  if (overdue === true) {
    conditions.push("t.due_at IS NOT NULL AND t.due_at < UTC_TIMESTAMP() AND t.status NOT IN ('RESOLVED', 'CLOSED')");
  }
  if (fromDate) {
    conditions.push('t.created_at >= ?');
    params.push(fromDate);
  }
  if (toDate) {
    conditions.push('t.created_at <= ?');
    params.push(toDate);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(t.ticket_number LIKE ? OR t.title LIKE ? OR req.full_name LIKE ? OR req.email LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeSort = ALLOWED_TICKET_SORT_COLUMNS[sortBy] || sortBy;
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  if (!Number.isInteger(safeLimit) || safeLimit < 1 || safeLimit > 100) {
    throw new Error('Invalid pagination limit');
  }
  if (!Number.isInteger(safeOffset) || safeOffset < 0) {
    throw new Error('Invalid pagination offset');
  }

  const db = executor(conn);
  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM tickets t
     INNER JOIN users req ON req.id = t.requester_id
     ${whereSql}`,
    params
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const [rows] = await db.execute(
    `${TICKET_SELECT}
     ${whereSql}
     ORDER BY ${safeSort} ${safeDir}, t.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [includeInternalCounts ? 1 : 0, ...params]
  );

  return { rows: rows.map(mapTicketRow), totalItems };
}

export async function findById(id, { includeInternalCounts = false } = {}, conn) {
  const [rows] = await executor(conn).execute(`${TICKET_SELECT} WHERE t.id = ? LIMIT 1`, [
    includeInternalCounts ? 1 : 0,
    id,
  ]);
  return mapTicketRow(rows[0] || null);
}

export async function findRawByIdForUpdate(id, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT *
     FROM tickets
     WHERE id = ?
     LIMIT 1
     FOR UPDATE`,
    [id]
  );
  return rows[0] || null;
}

export async function assetIsActivelyAssignedToUser(assetId, userId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT id
     FROM asset_assignments
     WHERE asset_id = ? AND user_id = ? AND returned_at IS NULL
     LIMIT 1`,
    [assetId, userId]
  );
  return rows.length > 0;
}

export async function assetExists(assetId, conn) {
  const [rows] = await executor(conn).execute('SELECT id FROM assets WHERE id = ? LIMIT 1', [assetId]);
  return rows.length > 0;
}

export async function createTicket(data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO tickets
      (ticket_number, title, description, category, priority, status, requester_id, asset_id, due_at)
     VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)`,
    [
      data.ticketNumber,
      data.title,
      data.description,
      data.category,
      data.priority,
      data.requesterId,
      data.assetId ?? null,
      data.dueAt ?? null,
    ]
  );
  return Number(result.insertId);
}

export async function updateTicketFields(id, fields, conn) {
  const columnMap = {
    title: 'title',
    description: 'description',
    category: 'category',
    priority: 'priority',
    dueAt: 'due_at',
    assetId: 'asset_id',
  };

  const setClauses = [];
  const params = [];
  for (const [key, col] of Object.entries(columnMap)) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      params.push(fields[key]);
    }
  }
  if (setClauses.length === 0) return false;

  params.push(id);
  const [result] = await executor(conn).execute(
    `UPDATE tickets SET ${setClauses.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows > 0;
}

export async function updateAssignment(id, { assignedTo, status }, conn) {
  const [result] = await executor(conn).execute(
    'UPDATE tickets SET assigned_to = ?, status = ? WHERE id = ?',
    [assignedTo, status, id]
  );
  return result.affectedRows > 0;
}

export async function updateStatus(
  id,
  {
    status,
    resolutionNotes,
    assignedTo,
    setFirstResponded,
    setResolvedAt,
    setClosedAt,
    clearResolvedClosed,
    incrementReopened,
  },
  conn
) {
  const setClauses = ['status = ?'];
  const params = [status];

  if (resolutionNotes !== undefined) {
    setClauses.push('resolution_notes = ?');
    params.push(resolutionNotes);
  }
  if (assignedTo !== undefined) {
    setClauses.push('assigned_to = ?');
    params.push(assignedTo);
  }
  if (setFirstResponded) {
    setClauses.push('first_responded_at = COALESCE(first_responded_at, UTC_TIMESTAMP())');
  }
  if (setResolvedAt) {
    setClauses.push('resolved_at = UTC_TIMESTAMP()');
  }
  if (setClosedAt) {
    setClauses.push('closed_at = UTC_TIMESTAMP()');
  }
  if (clearResolvedClosed) {
    setClauses.push('resolved_at = NULL, closed_at = NULL');
  }
  if (incrementReopened) {
    setClauses.push('reopened_count = reopened_count + 1');
  }

  params.push(id);
  const [result] = await executor(conn).execute(
    `UPDATE tickets SET ${setClauses.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows > 0;
}

export async function touchFirstResponded(id, conn) {
  await executor(conn).execute(
    'UPDATE tickets SET first_responded_at = COALESCE(first_responded_at, UTC_TIMESTAMP()) WHERE id = ?',
    [id]
  );
}

export async function listComments(ticketId, { includeInternal }, conn) {
  const internalSql = includeInternal ? '' : 'AND tc.is_internal = FALSE';
  const [rows] = await executor(conn).execute(
    `SELECT
       tc.id,
       tc.ticket_id,
       tc.author_id,
       u.employee_code AS author_code,
       u.full_name AS author_name,
       r.code AS author_role,
       tc.body,
       tc.is_internal,
       tc.created_at,
       tc.updated_at
     FROM ticket_comments tc
     INNER JOIN users u ON u.id = tc.author_id
     INNER JOIN roles r ON r.id = u.role_id
     WHERE tc.ticket_id = ? ${internalSql}
     ORDER BY tc.created_at ASC, tc.id ASC`,
    [ticketId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    ticketId: Number(row.ticket_id),
    author: {
      id: Number(row.author_id),
      employeeCode: row.author_code,
      fullName: row.author_name,
      roleCode: row.author_role,
    },
    body: row.body,
    isInternal: Boolean(row.is_internal),
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  }));
}

export async function addComment({ ticketId, authorId, body, isInternal }, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal)
     VALUES (?, ?, ?, ?)`,
    [ticketId, authorId, body, isInternal ? 1 : 0]
  );
  const id = Number(result.insertId);
  const [rows] = await executor(conn).execute(
    `SELECT
       tc.id,
       tc.ticket_id,
       tc.author_id,
       u.employee_code AS author_code,
       u.full_name AS author_name,
       r.code AS author_role,
       tc.body,
       tc.is_internal,
       tc.created_at,
       tc.updated_at
     FROM ticket_comments tc
     INNER JOIN users u ON u.id = tc.author_id
     INNER JOIN roles r ON r.id = u.role_id
     WHERE tc.id = ?
     LIMIT 1`,
    [id]
  );
  const row = rows[0];
  return {
    id: Number(row.id),
    ticketId: Number(row.ticket_id),
    author: {
      id: Number(row.author_id),
      employeeCode: row.author_code,
      fullName: row.author_name,
      roleCode: row.author_role,
    },
    body: row.body,
    isInternal: Boolean(row.is_internal),
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  };
}

export async function addHistory(
  { ticketId, actorId, action, fieldName = null, oldValue = null, newValue = null, note = null },
  conn
) {
  await executor(conn).execute(
    `INSERT INTO ticket_history (ticket_id, actor_id, action, field_name, old_value, new_value, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      ticketId,
      actorId,
      action,
      fieldName,
      oldValue !== null && oldValue !== undefined ? String(oldValue).slice(0, 255) : null,
      newValue !== null && newValue !== undefined ? String(newValue).slice(0, 255) : null,
      note ?? null,
    ]
  );
}

export async function listHistory(ticketId, { includeInternal }, conn) {
  const internalFilter = includeInternal ? '' : "AND th.action <> 'INTERNAL_NOTE_ADDED'";
  const [rows] = await executor(conn).execute(
    `SELECT
       th.id,
       th.ticket_id,
       th.actor_id,
       u.employee_code AS actor_code,
       u.full_name AS actor_name,
       r.code AS actor_role,
       th.action,
       th.field_name,
       th.old_value,
       th.new_value,
       th.note,
       th.created_at
     FROM ticket_history th
     INNER JOIN users u ON u.id = th.actor_id
     INNER JOIN roles r ON r.id = u.role_id
     WHERE th.ticket_id = ? ${internalFilter}
     ORDER BY th.created_at ASC, th.id ASC`,
    [ticketId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    ticketId: Number(row.ticket_id),
    actor: {
      id: Number(row.actor_id),
      employeeCode: row.actor_code,
      fullName: row.actor_name,
      roleCode: row.actor_role,
    },
    action: row.action,
    fieldName: row.field_name ?? null,
    oldValue: row.old_value ?? null,
    newValue: row.new_value ?? null,
    note: row.note ?? null,
    createdAt: isoOrNull(row.created_at),
  }));
}

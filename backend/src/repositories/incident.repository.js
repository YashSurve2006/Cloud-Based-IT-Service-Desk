import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export const ALLOWED_INCIDENT_SORT_COLUMNS = Object.freeze({
  created_at: 'i.created_at',
  detected_at: 'i.detected_at',
  severity: "FIELD(i.severity, 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
  status: 'i.status',
  incident_number: 'i.incident_number',
});

const INCIDENT_SELECT = `
  SELECT
    i.id,
    i.incident_number,
    i.title,
    i.description,
    i.severity,
    i.status,
    i.affected_service,
    i.reported_by,
    rep.employee_code AS reporter_code,
    rep.full_name AS reporter_name,
    rep.email AS reporter_email,
    i.assigned_to,
    asn.employee_code AS assignee_code,
    asn.full_name AS assignee_name,
    asn.email AS assignee_email,
    i.investigation_notes,
    i.root_cause,
    i.resolution_details,
    i.detected_at,
    i.resolved_at,
    i.closed_at,
    i.created_at,
    i.updated_at,
    (SELECT COUNT(*) FROM incident_assets ia WHERE ia.incident_id = i.id) AS affected_asset_count
  FROM incidents i
  INNER JOIN users rep ON rep.id = i.reported_by
  LEFT JOIN users asn ON asn.id = i.assigned_to
`;

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

export function mapIncidentRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    incidentNumber: row.incident_number,
    title: row.title,
    description: row.description,
    severity: row.severity,
    status: row.status,
    affectedService: row.affected_service ?? null,
    reporter: {
      id: Number(row.reported_by),
      employeeCode: row.reporter_code,
      fullName: row.reporter_name,
      email: row.reporter_email,
    },
    assignee: row.assigned_to
      ? {
          id: Number(row.assigned_to),
          employeeCode: row.assignee_code,
          fullName: row.assignee_name,
          email: row.assignee_email,
        }
      : null,
    investigationNotes: row.investigation_notes ?? null,
    rootCause: row.root_cause ?? null,
    resolutionDetails: row.resolution_details ?? null,
    affectedAssetCount: Number(row.affected_asset_count || 0),
    detectedAt: isoOrNull(row.detected_at),
    resolvedAt: isoOrNull(row.resolved_at),
    closedAt: isoOrNull(row.closed_at),
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  };
}

export async function listIncidents(
  { severity, status, assignedTo, fromDate, toDate, search, sortBy, sortDir, limit, offset },
  conn
) {
  const conditions = [];
  const params = [];

  if (severity) {
    conditions.push('i.severity = ?');
    params.push(severity);
  }
  if (status) {
    conditions.push('i.status = ?');
    params.push(status);
  }
  if (assignedTo) {
    conditions.push('i.assigned_to = ?');
    params.push(assignedTo);
  }
  if (fromDate) {
    conditions.push('i.detected_at >= ?');
    params.push(fromDate);
  }
  if (toDate) {
    conditions.push('i.detected_at <= ?');
    params.push(toDate);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(i.incident_number LIKE ? OR i.title LIKE ? OR i.affected_service LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeSort = ALLOWED_INCIDENT_SORT_COLUMNS[sortBy] || sortBy;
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
    `SELECT COUNT(*) AS total FROM incidents i ${whereSql}`,
    params
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const [rows] = await db.execute(
    `${INCIDENT_SELECT}
     ${whereSql}
     ORDER BY ${safeSort} ${safeDir}, i.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return { rows: rows.map(mapIncidentRow), totalItems };
}

export async function listLinkedAssets(incidentId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT a.id, a.asset_tag, a.asset_name, a.category, a.brand, a.model, a.status, a.location
     FROM incident_assets ia
     INNER JOIN assets a ON a.id = ia.asset_id
     WHERE ia.incident_id = ?
     ORDER BY a.asset_tag ASC`,
    [incidentId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    assetTag: row.asset_tag,
    assetName: row.asset_name,
    category: row.category,
    brand: row.brand,
    model: row.model,
    status: row.status,
    location: row.location ?? null,
  }));
}

export async function findById(id, conn) {
  const db = executor(conn);
  const [rows] = await db.execute(`${INCIDENT_SELECT} WHERE i.id = ? LIMIT 1`, [id]);
  const incident = mapIncidentRow(rows[0] || null);
  if (!incident) return null;

  const affectedAssets = await listLinkedAssets(id, db);
  return { ...incident, affectedAssets };
}

export async function findRawByIdForUpdate(id, conn) {
  const [rows] = await executor(conn).execute(
    'SELECT * FROM incidents WHERE id = ? LIMIT 1 FOR UPDATE',
    [id]
  );
  return rows[0] || null;
}

export async function createIncident(data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO incidents
      (incident_number, title, description, severity, status, affected_service, reported_by, assigned_to, detected_at)
     VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
    [
      data.incidentNumber,
      data.title,
      data.description,
      data.severity,
      data.affectedService ?? null,
      data.reportedBy,
      data.assignedTo ?? null,
      data.detectedAt ?? new Date(),
    ]
  );
  return Number(result.insertId);
}

export async function updateIncident(id, fields, conn) {
  const map = {
    title: 'title',
    description: 'description',
    severity: 'severity',
    affectedService: 'affected_service',
    investigationNotes: 'investigation_notes',
    rootCause: 'root_cause',
    resolutionDetails: 'resolution_details',
  };

  const setClauses = [];
  const params = [];
  for (const [key, col] of Object.entries(map)) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      params.push(fields[key]);
    }
  }
  if (setClauses.length === 0) return false;
  params.push(id);
  const [result] = await executor(conn).execute(
    `UPDATE incidents SET ${setClauses.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows > 0;
}

export async function updateAssignment(id, assigneeId, conn) {
  await executor(conn).execute('UPDATE incidents SET assigned_to = ? WHERE id = ?', [assigneeId, id]);
}

export async function updateStatus(
  id,
  { status, resolutionDetails, setResolvedAt, setClosedAt, clearResolvedClosed },
  conn
) {
  const setClauses = ['status = ?'];
  const params = [status];

  if (resolutionDetails !== undefined) {
    setClauses.push('resolution_details = ?');
    params.push(resolutionDetails);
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

  params.push(id);
  await executor(conn).execute(`UPDATE incidents SET ${setClauses.join(', ')} WHERE id = ?`, params);
}

export async function replaceLinkedAssets(incidentId, assetIds, conn) {
  const db = executor(conn);
  const [existingRows] = await db.execute(
    'SELECT asset_id FROM incident_assets WHERE incident_id = ?',
    [incidentId]
  );
  const prevSet = new Set(existingRows.map((r) => Number(r.asset_id)));
  const nextSet = new Set((assetIds || []).map(Number));

  const added = [...nextSet].filter((id) => !prevSet.has(id));
  const removed = [...prevSet].filter((id) => !nextSet.has(id));

  if (removed.length > 0) {
    const placeholders = removed.map(() => '?').join(', ');
    await db.execute(
      `DELETE FROM incident_assets WHERE incident_id = ? AND asset_id IN (${placeholders})`,
      [incidentId, ...removed]
    );
  }

  for (const assetId of added) {
    await db.execute(
      'INSERT INTO incident_assets (incident_id, asset_id) VALUES (?, ?)',
      [incidentId, assetId]
    );
  }

  return { added, removed };
}

export async function addHistory(
  { incidentId, actorId, action, fieldName = null, oldValue = null, newValue = null, note = null },
  conn
) {
  await executor(conn).execute(
    `INSERT INTO incident_history (incident_id, actor_id, action, field_name, old_value, new_value, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      incidentId,
      actorId,
      action,
      fieldName,
      oldValue !== null && oldValue !== undefined ? String(oldValue).slice(0, 255) : null,
      newValue !== null && newValue !== undefined ? String(newValue).slice(0, 255) : null,
      note ?? null,
    ]
  );
}

export async function listHistory(incidentId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       ih.id,
       ih.incident_id,
       ih.actor_id,
       u.employee_code AS actor_code,
       u.full_name AS actor_name,
       r.code AS actor_role,
       ih.action,
       ih.field_name,
       ih.old_value,
       ih.new_value,
       ih.note,
       ih.created_at
     FROM incident_history ih
     INNER JOIN users u ON u.id = ih.actor_id
     INNER JOIN roles r ON r.id = u.role_id
     WHERE ih.incident_id = ?
     ORDER BY ih.created_at ASC, ih.id ASC`,
    [incidentId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    incidentId: Number(row.incident_id),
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

import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

function dateOnlyOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function parseArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const p = JSON.parse(val);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export async function listCatalog(conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       c.*,
       (SELECT COUNT(*) FROM m365_license_assignments ma WHERE ma.catalog_id = c.id AND ma.assignment_status = 'ACTIVE') AS assigned_count
     FROM m365_license_catalog c
     ORDER BY c.plan_code ASC`
  );
  return rows.map((r) => {
    const total = Number(r.total_purchased || 0);
    const assigned = Number(r.assigned_count || 0);
    return {
      id: Number(r.id),
      planCode: r.plan_code,
      licenseName: r.license_name,
      skuPartNumber: r.sku_part_number,
      totalPurchased: total,
      assignedCount: assigned,
      availableCount: Math.max(total - assigned, 0),
      subscriptionStatus: r.subscription_status,
      expiryDate: dateOnlyOrNull(r.expiry_date),
      enabledServicePlans: parseArray(r.enabled_service_plans_json),
      sourceMode: r.source_mode,
      lastSyncedAt: isoOrNull(r.last_synced_at),
      updatedAt: isoOrNull(r.updated_at),
    };
  });
}

export async function findCatalogById(id, conn, { forUpdate = false } = {}) {
  const lockSql = forUpdate ? 'FOR UPDATE' : '';
  const [rows] = await executor(conn).execute(
    `SELECT
       c.*,
       (SELECT COUNT(*) FROM m365_license_assignments ma WHERE ma.catalog_id = c.id AND ma.assignment_status = 'ACTIVE') AS assigned_count
     FROM m365_license_catalog c
     WHERE c.id = ? LIMIT 1 ${lockSql}`,
    [id]
  );
  const r = rows[0];
  if (!r) return null;
  const total = Number(r.total_purchased || 0);
  const assigned = Number(r.assigned_count || 0);
  return {
    id: Number(r.id),
    planCode: r.plan_code,
    licenseName: r.license_name,
    skuPartNumber: r.sku_part_number,
    totalPurchased: total,
    assignedCount: assigned,
    availableCount: Math.max(total - assigned, 0),
    subscriptionStatus: r.subscription_status,
    expiryDate: dateOnlyOrNull(r.expiry_date),
    enabledServicePlans: parseArray(r.enabled_service_plans_json),
    sourceMode: r.source_mode,
    lastSyncedAt: isoOrNull(r.last_synced_at),
  };
}

export async function updateCatalog(id, data, conn) {
  const setClauses = [];
  const params = [];
  if (data.totalPurchased !== undefined) {
    setClauses.push('total_purchased = ?');
    params.push(data.totalPurchased);
  }
  if (data.subscriptionStatus !== undefined) {
    setClauses.push('subscription_status = ?');
    params.push(data.subscriptionStatus);
  }
  if (data.expiryDate !== undefined) {
    setClauses.push('expiry_date = ?');
    params.push(data.expiryDate);
  }
  if (data.enabledServicePlans !== undefined) {
    setClauses.push('enabled_service_plans_json = ?');
    params.push(JSON.stringify(data.enabledServicePlans));
  }
  if (setClauses.length > 0) {
    params.push(id);
    await executor(conn).execute(`UPDATE m365_license_catalog SET ${setClauses.join(', ')} WHERE id = ?`, params);
  }
  return findCatalogById(id, conn);
}

export async function listAssignments({ catalogId, userId, status, limit = 50, offset = 0 }, conn) {
  const conditions = [];
  const params = [];
  if (catalogId) {
    conditions.push('ma.catalog_id = ?');
    params.push(catalogId);
  }
  if (userId) {
    conditions.push('ma.user_id = ?');
    params.push(userId);
  }
  if (status) {
    conditions.push('ma.assignment_status = ?');
    params.push(status);
  }
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  const db = executor(conn);

  const [[countRow]] = await db.execute(`SELECT COUNT(*) AS total FROM m365_license_assignments ma ${whereSql}`, params);
  const [rows] = await db.execute(
    `SELECT
       ma.*,
       c.plan_code,
       c.license_name,
       c.sku_part_number,
       c.enabled_service_plans_json,
       u.full_name AS user_name,
       u.employee_code AS user_code,
       u.email AS user_email,
       u.department AS user_department,
       ab.full_name AS assigned_by_name,
       rb.full_name AS revoked_by_name
     FROM m365_license_assignments ma
     INNER JOIN m365_license_catalog c ON c.id = ma.catalog_id
     INNER JOIN users u ON u.id = ma.user_id
     INNER JOIN users ab ON ab.id = ma.assigned_by
     LEFT JOIN users rb ON rb.id = ma.revoked_by
     ${whereSql}
     ORDER BY ma.assignment_status = 'ACTIVE' DESC, ma.assigned_at DESC, ma.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      catalogId: Number(r.catalog_id),
      planCode: r.plan_code,
      licenseName: r.license_name,
      skuPartNumber: r.sku_part_number,
      user: {
        id: Number(r.user_id),
        fullName: r.user_name,
        employeeCode: r.user_code,
        email: r.user_email,
        department: r.user_department ?? null,
      },
      enabledServices: parseArray(r.enabled_services_json).length
        ? parseArray(r.enabled_services_json)
        : parseArray(r.enabled_service_plans_json),
      assignmentStatus: r.assignment_status,
      sourceMode: r.source_mode,
      assignedByName: r.assigned_by_name,
      revokedByName: r.revoked_by_name ?? null,
      assignedAt: isoOrNull(r.assigned_at),
      revokedAt: isoOrNull(r.revoked_at),
      notes: r.notes ?? null,
    })),
    totalItems: Number(countRow?.total || 0),
  };
}

export async function createAssignment({ catalogId, userId, assignedBy, enabledServices, sourceMode, notes }, conn) {
  const [res] = await executor(conn).execute(
    `INSERT INTO m365_license_assignments
      (catalog_id, user_id, assigned_by, enabled_services_json, source_mode, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      catalogId,
      userId,
      assignedBy,
      Array.isArray(enabledServices) ? JSON.stringify(enabledServices) : null,
      sourceMode || 'LOCAL_MANAGED',
      notes ?? null,
    ]
  );
  return Number(res.insertId);
}

export async function findActiveForUserAndCatalog(userId, catalogId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT id FROM m365_license_assignments
     WHERE user_id = ? AND catalog_id = ? AND assignment_status = 'ACTIVE' LIMIT 1`,
    [userId, catalogId]
  );
  return rows[0] || null;
}

export async function revokeAssignment(assignmentId, revokedBy, notes, conn) {
  const [res] = await executor(conn).execute(
    `UPDATE m365_license_assignments
     SET assignment_status = 'REVOKED', revoked_by = ?, revoked_at = UTC_TIMESTAMP(), notes = COALESCE(?, notes)
     WHERE id = ? AND assignment_status = 'ACTIVE'`,
    [revokedBy, notes ?? null, assignmentId]
  );
  return res.affectedRows > 0;
}

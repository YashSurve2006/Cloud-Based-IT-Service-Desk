import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export const ALLOWED_ASSET_SORT_COLUMNS = Object.freeze({
  created_at: 'a.created_at',
  asset_tag: 'a.asset_tag',
  asset_name: 'a.asset_name',
  category: 'a.category',
  status: 'a.status',
  warranty_expiry: 'a.warranty_expiry',
});

const ASSET_SELECT = `
  SELECT
    a.id,
    a.asset_tag,
    a.asset_name,
    a.hostname,
    a.category,
    a.brand,
    a.manufacturer,
    a.model,
    a.serial_number,
    a.status,
    a.purchase_date,
    a.purchase_cost,
    a.warranty_expiry,
    a.vendor,
    a.location,
    a.department,
    a.last_seen_at,
    a.specifications,
    a.notes,
    a.created_by,
    a.created_at,
    a.updated_at,
    aa.id AS active_assignment_id,
    aa.handover_number AS active_handover_number,
    aa.accessories AS active_accessories,
    aa.user_id AS holder_id,
    aa.assigned_at AS holder_assigned_at,
    aa.condition_out AS holder_condition_out,
    u.employee_code AS holder_code,
    u.full_name AS holder_name,
    u.email AS holder_email,
    u.department AS holder_department
  FROM assets a
  LEFT JOIN asset_assignments aa ON aa.asset_id = a.id AND aa.returned_at IS NULL
  LEFT JOIN users u ON u.id = aa.user_id
`;

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

function dateOnlyOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function parseSpecs(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

export function mapAssetRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    assetTag: row.asset_tag,
    assetName: row.asset_name,
    hostname: row.hostname ?? null,
    category: row.category,
    brand: row.brand,
    manufacturer: row.manufacturer ?? null,
    model: row.model,
    serialNumber: row.serial_number,
    status: row.status,
    purchaseDate: dateOnlyOrNull(row.purchase_date),
    purchaseCost: row.purchase_cost !== null && row.purchase_cost !== undefined ? Number(row.purchase_cost) : null,
    warrantyExpiry: dateOnlyOrNull(row.warranty_expiry),
    vendor: row.vendor ?? null,
    location: row.location ?? null,
    department: row.department ?? null,
    lastSeenAt: isoOrNull(row.last_seen_at),
    specifications: parseSpecs(row.specifications),
    notes: row.notes ?? null,
    createdBy: Number(row.created_by),
    currentAssignee: row.holder_id
      ? {
          assignmentId: Number(row.active_assignment_id),
          handoverNumber: row.active_handover_number ?? null,
          accessories: row.active_accessories ?? null,
          userId: Number(row.holder_id),
          employeeCode: row.holder_code,
          fullName: row.holder_name,
          email: row.holder_email,
          department: row.holder_department ?? null,
          assignedAt: isoOrNull(row.holder_assigned_at),
          conditionOut: row.holder_condition_out ?? null,
        }
      : null,
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  };
}

export async function listAssets(
  { category, status, location, warrantyExpiringDays, search, sortBy, sortDir, limit, offset },
  conn
) {
  const conditions = [];
  const params = [];

  if (category) {
    conditions.push('a.category = ?');
    params.push(category);
  }
  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (location) {
    conditions.push('a.location LIKE ?');
    params.push(`%${location}%`);
  }
  if (Number.isInteger(warrantyExpiringDays) && warrantyExpiringDays > 0) {
    conditions.push(
      "a.warranty_expiry IS NOT NULL AND a.warranty_expiry BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL ? DAY) AND a.status <> 'RETIRED'"
    );
    params.push(warrantyExpiringDays);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      '(a.asset_tag LIKE ? OR a.asset_name LIKE ? OR a.hostname LIKE ? OR a.brand LIKE ? OR a.model LIKE ? OR a.serial_number LIKE ? OR a.department LIKE ? OR u.full_name LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeSort = ALLOWED_ASSET_SORT_COLUMNS[sortBy] || sortBy;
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
     FROM assets a
     LEFT JOIN asset_assignments aa ON aa.asset_id = a.id AND aa.returned_at IS NULL
     LEFT JOIN users u ON u.id = aa.user_id
     ${whereSql}`,
    params
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const [rows] = await db.execute(
    `${ASSET_SELECT}
     ${whereSql}
     ORDER BY ${safeSort} ${safeDir}, a.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return { rows: rows.map(mapAssetRow), totalItems };
}

export async function listAssetsForUser(userId, { includeHistory = false } = {}, conn) {
  const activeFilter = includeHistory ? '' : 'AND aa.returned_at IS NULL';
  const [rows] = await executor(conn).execute(
    `SELECT
       aa.id AS assignment_id,
       aa.assigned_at,
       aa.returned_at,
       aa.condition_out,
       aa.condition_in,
       aa.notes AS assignment_notes,
       a.id,
       a.asset_tag,
       a.asset_name,
       a.category,
       a.brand,
       a.model,
       a.serial_number,
       a.status,
       a.purchase_date,
       a.warranty_expiry,
       a.location,
       a.specifications
     FROM asset_assignments aa
     INNER JOIN assets a ON a.id = aa.asset_id
     WHERE aa.user_id = ? ${activeFilter}
     ORDER BY aa.returned_at IS NULL DESC, aa.assigned_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    assignmentId: Number(row.assignment_id),
    assignedAt: isoOrNull(row.assigned_at),
    returnedAt: isoOrNull(row.returned_at),
    conditionOut: row.condition_out ?? null,
    conditionIn: row.condition_in ?? null,
    assignmentNotes: row.assignment_notes ?? null,
    asset: {
      id: Number(row.id),
      assetTag: row.asset_tag,
      assetName: row.asset_name,
      category: row.category,
      brand: row.brand,
      model: row.model,
      serialNumber: row.serial_number,
      status: row.status,
      purchaseDate: dateOnlyOrNull(row.purchase_date),
      warrantyExpiry: dateOnlyOrNull(row.warranty_expiry),
      location: row.location ?? null,
      specifications: parseSpecs(row.specifications),
    },
  }));
}

export async function findById(id, conn) {
  const db = executor(conn);
  const [rows] = await db.execute(`${ASSET_SELECT} WHERE a.id = ? LIMIT 1`, [id]);
  const asset = mapAssetRow(rows[0] || null);
  if (!asset) return null;

  const [[counts]] = await db.execute(
    `SELECT
       (SELECT COUNT(*) FROM asset_assignments WHERE asset_id = ?) AS assignment_count,
       (SELECT COUNT(*) FROM tickets WHERE asset_id = ?) AS ticket_count,
       (SELECT COUNT(*) FROM incident_assets WHERE asset_id = ?) AS incident_count`,
    [id, id, id]
  );

  return {
    ...asset,
    counts: {
      assignments: Number(counts?.assignment_count || 0),
      tickets: Number(counts?.ticket_count || 0),
      incidents: Number(counts?.incident_count || 0),
    },
  };
}

export async function findRawByIdForUpdate(id, conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM assets WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
  return rows[0] || null;
}

export async function findActiveAssignmentForUpdate(assetId, conn) {
  const [rows] = await executor(conn).execute(
    'SELECT * FROM asset_assignments WHERE asset_id = ? AND returned_at IS NULL LIMIT 1 FOR UPDATE',
    [assetId]
  );
  return rows[0] || null;
}

export async function countExistingAssetIds(assetIds, conn) {
  if (!Array.isArray(assetIds) || assetIds.length === 0) return 0;
  const uniqueIds = [...new Set(assetIds.map(Number))];
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const [[row]] = await executor(conn).execute(
    `SELECT COUNT(*) AS cnt FROM assets WHERE id IN (${placeholders})`,
    uniqueIds
  );
  return Number(row?.cnt || 0);
}

export async function createAsset(data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO assets
      (asset_tag, asset_name, hostname, category, brand, manufacturer, model, serial_number, status, purchase_date, purchase_cost, warranty_expiry, vendor, location, department, last_seen_at, specifications, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.assetTag,
      data.assetName,
      data.hostname ?? null,
      data.category,
      data.brand,
      data.manufacturer ?? null,
      data.model,
      data.serialNumber,
      data.purchaseDate ?? null,
      data.purchaseCost ?? null,
      data.warrantyExpiry ?? null,
      data.vendor ?? null,
      data.location ?? null,
      data.department ?? null,
      data.lastSeenAt ? new Date(data.lastSeenAt) : null,
      data.specifications ? JSON.stringify(data.specifications) : null,
      data.notes ?? null,
      data.createdBy,
    ]
  );
  return Number(result.insertId);
}

export async function updateAsset(id, fields, conn) {
  const map = {
    assetName: 'asset_name',
    hostname: 'hostname',
    category: 'category',
    brand: 'brand',
    manufacturer: 'manufacturer',
    model: 'model',
    serialNumber: 'serial_number',
    status: 'status',
    purchaseDate: 'purchase_date',
    purchaseCost: 'purchase_cost',
    warrantyExpiry: 'warranty_expiry',
    vendor: 'vendor',
    location: 'location',
    department: 'department',
    notes: 'notes',
  };

  const setClauses = [];
  const params = [];

  for (const [key, col] of Object.entries(map)) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      params.push(fields[key]);
    }
  }
  if (Object.prototype.hasOwnProperty.call(fields, 'specifications') && fields.specifications !== undefined) {
    setClauses.push('specifications = ?');
    params.push(fields.specifications ? JSON.stringify(fields.specifications) : null);
  }

  if (setClauses.length === 0) return false;
  params.push(id);
  const [result] = await executor(conn).execute(
    `UPDATE assets SET ${setClauses.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows > 0;
}

export async function updateAssetStatus(id, status, conn) {
  await executor(conn).execute('UPDATE assets SET status = ? WHERE id = ?', [status, id]);
}

export async function createAssignment(
  { assetId, userId, assignedBy, handoverNumber = null, accessories = null, departmentAtAssign = null, conditionOut, notes },
  conn
) {
  const [result] = await executor(conn).execute(
    `INSERT INTO asset_assignments (handover_number, asset_id, user_id, assigned_by, condition_out, accessories, department_at_assign, handover_status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
    [handoverNumber ?? null, assetId, userId, assignedBy, conditionOut ?? null, accessories ?? null, departmentAtAssign ?? null, notes ?? null]
  );
  return Number(result.insertId);
}

export async function closeAssignment(
  assignmentId,
  { returnedTo, conditionIn, handoverStatus = 'RETURNED', notes },
  conn
) {
  await executor(conn).execute(
    `UPDATE asset_assignments
     SET returned_at = UTC_TIMESTAMP(),
         returned_to = ?,
         condition_in = ?,
         handover_status = ?,
         notes = COALESCE(?, notes)
     WHERE id = ? AND returned_at IS NULL`,
    [returnedTo, conditionIn ?? null, handoverStatus, notes ?? null, assignmentId]
  );
}

export async function listAssignmentsByAsset(assetId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       aa.id,
       aa.handover_number,
       aa.asset_id,
       aa.user_id,
       u.employee_code AS holder_code,
       u.full_name AS holder_name,
       u.email AS holder_email,
       u.department AS holder_department,
       ib.full_name AS assigned_by_name,
       rt.full_name AS returned_to_name,
       aa.assigned_at,
       aa.returned_at,
       aa.condition_out,
       aa.condition_in,
       aa.accessories,
       aa.department_at_assign,
       aa.handover_status,
       aa.notes
     FROM asset_assignments aa
     INNER JOIN users u ON u.id = aa.user_id
     INNER JOIN users ib ON ib.id = aa.assigned_by
     LEFT JOIN users rt ON rt.id = aa.returned_to
     WHERE aa.asset_id = ?
     ORDER BY aa.assigned_at DESC, aa.id DESC`,
    [assetId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    handoverNumber: row.handover_number ?? null,
    assetId: Number(row.asset_id),
    user: {
      id: Number(row.user_id),
      employeeCode: row.holder_code,
      fullName: row.holder_name,
      email: row.holder_email,
      department: row.holder_department ?? null,
    },
    assignedByName: row.assigned_by_name,
    returnedToName: row.returned_to_name ?? null,
    assignedAt: isoOrNull(row.assigned_at),
    returnedAt: isoOrNull(row.returned_at),
    isActive: row.returned_at === null,
    conditionOut: row.condition_out ?? null,
    conditionIn: row.condition_in ?? null,
    accessories: row.accessories ?? null,
    departmentAtAssign: row.department_at_assign ?? null,
    handoverStatus: row.handover_status || (row.returned_at === null ? 'ACTIVE' : 'RETURNED'),
    notes: row.notes ?? null,
  }));
}

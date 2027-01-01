import { getPool } from '../database/connection.js';
import { maskLicenseKey } from './endpoint.repository.js';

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

function mapProduct(r) {
  if (!r) return null;
  const total = Number(r.total_licenses || 0);
  const assigned = Number(r.assigned_count || 0);
  return {
    id: Number(r.id),
    softwareName: r.software_name,
    publisher: r.publisher,
    version: r.version ?? null,
    edition: r.edition ?? null,
    category: r.category,
    licenseType: r.license_type,
    licenseKeyMasked: r.license_key_masked ?? null,
    totalLicenses: total,
    assignedLicenses: assigned,
    availableLicenses: Math.max(total - assigned, 0),
    purchaseDate: dateOnlyOrNull(r.purchase_date),
    expiryDate: dateOnlyOrNull(r.expiry_date),
    renewalDate: dateOnlyOrNull(r.renewal_date),
    vendor: r.vendor ?? null,
    costPerLicense: r.cost_per_license !== null ? Number(r.cost_per_license) : null,
    licenseStatus: r.license_status,
    notes: r.notes ?? null,
    createdAt: isoOrNull(r.created_at),
    updatedAt: isoOrNull(r.updated_at),
  };
}

export async function listProducts({ search, category, status, limit, offset }, conn) {
  const conditions = [];
  const params = [];
  if (search) {
    const p = `%${search}%`;
    conditions.push('(sp.software_name LIKE ? OR sp.publisher LIKE ? OR sp.vendor LIKE ?)');
    params.push(p, p, p);
  }
  if (category) {
    conditions.push('sp.category = ?');
    params.push(category);
  }
  if (status) {
    conditions.push('sp.license_status = ?');
    params.push(status);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  const db = executor(conn);

  const [[countRow]] = await db.execute(`SELECT COUNT(*) AS total FROM software_products sp ${whereSql}`, params);
  const [rows] = await db.execute(
    `SELECT
       sp.*,
       (SELECT COUNT(*) FROM software_assignments sa WHERE sa.software_id = sp.id AND sa.status = 'ACTIVE') AS assigned_count
     FROM software_products sp
     ${whereSql}
     ORDER BY sp.software_name ASC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return { rows: rows.map(mapProduct), totalItems: Number(countRow?.total || 0) };
}

export async function findProductById(id, conn, { forUpdate = false } = {}) {
  const lockSql = forUpdate ? 'FOR UPDATE' : '';
  const [rows] = await executor(conn).execute(
    `SELECT
       sp.*,
       (SELECT COUNT(*) FROM software_assignments sa WHERE sa.software_id = sp.id AND sa.status = 'ACTIVE') AS assigned_count
     FROM software_products sp
     WHERE sp.id = ?
     LIMIT 1 ${lockSql}`,
    [id]
  );
  return mapProduct(rows[0] || null);
}

export async function createProduct(data, createdBy, conn) {
  const [res] = await executor(conn).execute(
    `INSERT INTO software_products
      (software_name, publisher, version, edition, category, license_type, license_key_masked, total_licenses, purchase_date, expiry_date, renewal_date, vendor, cost_per_license, license_status, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.softwareName,
      data.publisher,
      data.version ?? null,
      data.edition ?? null,
      data.category || 'OTHER',
      data.licenseType || 'SUBSCRIPTION',
      data.licenseKey ? maskLicenseKey(data.licenseKey) : null,
      data.totalLicenses,
      data.purchaseDate ?? null,
      data.expiryDate ?? null,
      data.renewalDate ?? null,
      data.vendor ?? null,
      data.costPerLicense ?? null,
      data.licenseStatus || 'ACTIVE',
      data.notes ?? null,
      createdBy,
    ]
  );
  return findProductById(Number(res.insertId), conn);
}

export async function updateProduct(id, fields, conn) {
  const map = {
    softwareName: 'software_name',
    publisher: 'publisher',
    version: 'version',
    edition: 'edition',
    category: 'category',
    licenseType: 'license_type',
    totalLicenses: 'total_licenses',
    purchaseDate: 'purchase_date',
    expiryDate: 'expiry_date',
    renewalDate: 'renewal_date',
    vendor: 'vendor',
    costPerLicense: 'cost_per_license',
    licenseStatus: 'license_status',
    notes: 'notes',
  };
  const setClauses = [];
  const params = [];
  for (const [k, col] of Object.entries(map)) {
    if (fields[k] !== undefined) {
      setClauses.push(`${col} = ?`);
      params.push(fields[k]);
    }
  }
  if (fields.licenseKey !== undefined) {
    setClauses.push('license_key_masked = ?');
    params.push(fields.licenseKey ? maskLicenseKey(fields.licenseKey) : null);
  }
  if (setClauses.length > 0) {
    params.push(id);
    await executor(conn).execute(`UPDATE software_products SET ${setClauses.join(', ')} WHERE id = ?`, params);
  }
  return findProductById(id, conn);
}

export async function listAssignments({ softwareId, userId, assetId, status, limit = 50, offset = 0 }, conn) {
  const conditions = [];
  const params = [];
  if (softwareId) {
    conditions.push('sa.software_id = ?');
    params.push(softwareId);
  }
  if (userId) {
    conditions.push('sa.user_id = ?');
    params.push(userId);
  }
  if (assetId) {
    conditions.push('sa.asset_id = ?');
    params.push(assetId);
  }
  if (status) {
    conditions.push('sa.status = ?');
    params.push(status);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  const db = executor(conn);

  const [[countRow]] = await db.execute(`SELECT COUNT(*) AS total FROM software_assignments sa ${whereSql}`, params);
  const [rows] = await db.execute(
    `SELECT
       sa.*,
       sp.software_name,
       sp.publisher,
       sp.version AS software_version,
       sp.edition AS software_edition,
       u.full_name AS user_name,
       u.employee_code AS user_code,
       a.asset_tag,
       a.asset_name,
       ab.full_name AS assigned_by_name,
       rb.full_name AS revoked_by_name
     FROM software_assignments sa
     INNER JOIN software_products sp ON sp.id = sa.software_id
     INNER JOIN users ab ON ab.id = sa.assigned_by
     LEFT JOIN users rb ON rb.id = sa.revoked_by
     LEFT JOIN users u ON u.id = sa.user_id
     LEFT JOIN assets a ON a.id = sa.asset_id
     ${whereSql}
     ORDER BY sa.status = 'ACTIVE' DESC, sa.assigned_at DESC, sa.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      softwareId: Number(r.software_id),
      softwareName: r.software_name,
      publisher: r.publisher,
      version: r.software_version ?? null,
      edition: r.software_edition ?? null,
      user: r.user_id ? { id: Number(r.user_id), fullName: r.user_name, employeeCode: r.user_code } : null,
      asset: r.asset_id ? { id: Number(r.asset_id), assetTag: r.asset_tag, assetName: r.asset_name } : null,
      assignedByName: r.assigned_by_name,
      revokedByName: r.revoked_by_name ?? null,
      assignedAt: isoOrNull(r.assigned_at),
      revokedAt: isoOrNull(r.revoked_at),
      expiryDate: dateOnlyOrNull(r.expiry_date),
      status: r.status,
      notes: r.notes ?? null,
    })),
    totalItems: Number(countRow?.total || 0),
  };
}

export async function createAssignment({ softwareId, userId, assetId, assignedBy, expiryDate, notes }, conn) {
  const [res] = await executor(conn).execute(
    `INSERT INTO software_assignments (software_id, user_id, asset_id, assigned_by, expiry_date, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [softwareId, userId ?? null, assetId ?? null, assignedBy, expiryDate ?? null, notes ?? null]
  );
  return Number(res.insertId);
}

export async function revokeAssignment(assignmentId, revokedBy, notes, conn) {
  const [res] = await executor(conn).execute(
    `UPDATE software_assignments
     SET status = 'REVOKED', revoked_by = ?, revoked_at = UTC_TIMESTAMP(), notes = COALESCE(?, notes)
     WHERE id = ? AND status = 'ACTIVE'`,
    [revokedBy, notes ?? null, assignmentId]
  );
  return res.affectedRows > 0;
}

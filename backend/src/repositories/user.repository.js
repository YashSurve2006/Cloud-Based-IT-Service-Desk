import { getPool } from '../database/connection.js';

const USER_WITH_ROLE_SELECT = `
  SELECT
    u.id,
    u.employee_code,
    u.full_name,
    u.email,
    u.password_hash,
    u.role_id,
    r.code AS role_code,
    r.name AS role_name,
    u.department,
    u.job_title,
    u.phone,
    u.location,
    u.is_active,
    u.must_change_password,
    u.last_login_at,
    u.created_at,
    u.updated_at
  FROM users u
  INNER JOIN roles r ON r.id = u.role_id
`;

const SAFE_USER_WITH_ROLE_SELECT = `
  SELECT
    u.id,
    u.employee_code,
    u.full_name,
    u.email,
    u.role_id,
    r.code AS role_code,
    r.name AS role_name,
    u.department,
    u.job_title,
    u.phone,
    u.location,
    u.is_active,
    u.must_change_password,
    u.last_login_at,
    u.created_at,
    u.updated_at
  FROM users u
  INNER JOIN roles r ON r.id = u.role_id
`;

export const ALLOWED_USER_SORT_COLUMNS = Object.freeze({
  created_at: 'u.created_at',
  full_name: 'u.full_name',
  email: 'u.email',
  employee_code: 'u.employee_code',
  last_login_at: 'u.last_login_at',
});

function executor(conn) {
  return conn || getPool();
}

export async function findByEmailForAuth(email, conn) {
  const [rows] = await executor(conn).execute(`${USER_WITH_ROLE_SELECT} WHERE u.email = ? LIMIT 1`, [email]);
  return rows[0] || null;
}

export async function findByIdForAuth(id, conn) {
  const [rows] = await executor(conn).execute(`${USER_WITH_ROLE_SELECT} WHERE u.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

export async function findByIdWithRole(id, conn) {
  const [rows] = await executor(conn).execute(`${SAFE_USER_WITH_ROLE_SELECT} WHERE u.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

export async function findRoleByCode(roleCode, conn) {
  const [rows] = await executor(conn).execute('SELECT id, code, name FROM roles WHERE code = ? LIMIT 1', [roleCode]);
  return rows[0] || null;
}

export async function countActiveAdminsForUpdate(conn) {
  const [rows] = await executor(conn).execute(
    `SELECT u.id
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE r.code = 'ADMIN' AND u.is_active = TRUE
     FOR UPDATE`
  );
  return rows.length;
}

export async function listUsers({ role, isActive, department, search, sortBy, sortDir, limit, offset }, conn) {
  const conditions = [];
  const params = [];

  if (role) {
    conditions.push('r.code = ?');
    params.push(role);
  }
  if (typeof isActive === 'boolean') {
    conditions.push('u.is_active = ?');
    params.push(isActive ? 1 : 0);
  }
  if (department) {
    conditions.push('u.department = ?');
    params.push(department);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.employee_code LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeSort = ALLOWED_USER_SORT_COLUMNS[sortBy] || sortBy;
  const safeDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

  const db = executor(conn);
  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     ${whereSql}`,
    params
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  if (!Number.isInteger(safeLimit) || safeLimit < 1 || safeLimit > 100) {
    throw new Error('Invalid pagination limit');
  }
  if (!Number.isInteger(safeOffset) || safeOffset < 0) {
    throw new Error('Invalid pagination offset');
  }

  const [rows] = await db.execute(
    `${SAFE_USER_WITH_ROLE_SELECT}
     ${whereSql}
     ORDER BY ${safeSort} ${safeDir}, u.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return { rows, totalItems };
}

export async function createUser(data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO users
      (employee_code, full_name, email, password_hash, role_id, department, job_title, phone, location, is_active, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
    [
      data.employeeCode,
      data.fullName,
      data.email,
      data.passwordHash,
      data.roleId,
      data.department ?? null,
      data.jobTitle ?? null,
      data.phone ?? null,
      data.location ?? null,
      data.mustChangePassword ? 1 : 0,
    ]
  );
  return Number(result.insertId);
}

export async function updateUserById(id, fields, conn) {
  const mapping = {
    employeeCode: 'employee_code',
    fullName: 'full_name',
    email: 'email',
    roleId: 'role_id',
    department: 'department',
    jobTitle: 'job_title',
    phone: 'phone',
    location: 'location',
  };

  const setClauses = [];
  const params = [];

  for (const [key, column] of Object.entries(mapping)) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      setClauses.push(`${column} = ?`);
      params.push(fields[key]);
    }
  }

  if (setClauses.length === 0) return false;

  params.push(id);
  const [result] = await executor(conn).execute(
    `UPDATE users SET ${setClauses.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows > 0;
}

export async function updateUserStatus(id, isActive, conn) {
  const [result] = await executor(conn).execute(
    'UPDATE users SET is_active = ? WHERE id = ?',
    [isActive ? 1 : 0, id]
  );
  return result.affectedRows > 0;
}

export async function updatePassword(id, passwordHash, mustChangePassword, conn) {
  const [result] = await executor(conn).execute(
    'UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?',
    [passwordHash, mustChangePassword ? 1 : 0, id]
  );
  return result.affectedRows > 0;
}

export async function updateLastLogin(id, conn) {
  await executor(conn).execute('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
}

export async function getUserSummaryStats(userId, conn) {
  const db = executor(conn);
  const [[ticketStats]] = await db.execute(
    `SELECT
       SUM(CASE WHEN requester_id = ? THEN 1 ELSE 0 END) AS requestedCount,
       SUM(CASE WHEN assigned_to = ? THEN 1 ELSE 0 END) AS assignedCount
     FROM tickets
     WHERE requester_id = ? OR assigned_to = ?`,
    [userId, userId, userId, userId]
  );
  const [[assetStats]] = await db.execute(
    `SELECT COUNT(*) AS activeAssetCount
     FROM asset_assignments
     WHERE user_id = ? AND returned_at IS NULL`,
    [userId]
  );

  return {
    ticketsRequested: Number(ticketStats?.requestedCount || 0),
    ticketsAssigned: Number(ticketStats?.assignedCount || 0),
    activeAssets: Number(assetStats?.activeAssetCount || 0),
  };
}

export async function listActiveTechniciansWithWorkload(conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       u.id,
       u.employee_code,
       u.full_name,
       u.email,
       r.code AS role_code,
       u.department,
       COUNT(t.id) AS active_ticket_count
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN tickets t
       ON t.assigned_to = u.id
      AND t.status IN ('ASSIGNED', 'IN_PROGRESS', 'REOPENED')
     WHERE u.is_active = TRUE
       AND r.code IN ('TECHNICIAN', 'ADMIN')
     GROUP BY u.id, u.employee_code, u.full_name, u.email, r.code, u.department
     ORDER BY r.code = 'TECHNICIAN' DESC, active_ticket_count ASC, u.full_name ASC`
  );
  return rows.map((row) => ({
    id: Number(row.id),
    employeeCode: row.employee_code,
    fullName: row.full_name,
    email: row.email,
    roleCode: row.role_code,
    department: row.department ?? null,
    activeTicketCount: Number(row.active_ticket_count || 0),
  }));
}

export async function listActiveAdminIds(conn) {
  const [rows] = await executor(conn).execute(
    `SELECT u.id
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE r.code = 'ADMIN' AND u.is_active = TRUE`
  );
  return rows.map((r) => Number(r.id));
}

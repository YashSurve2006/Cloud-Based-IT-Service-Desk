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

function parseJsonArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function listDirectoryEmployees(
  { search, department, roleCode, adLocked, adEnabled, employmentStatus, limit, offset },
  conn
) {
  const conditions = [];
  const params = [];

  if (search) {
    const p = `%${search}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.employee_code LIKE ? OR edp.ad_username LIKE ? OR edp.upn LIKE ?)');
    params.push(p, p, p, p, p);
  }
  if (department) {
    conditions.push('u.department = ?');
    params.push(department);
  }
  if (roleCode) {
    conditions.push('r.code = ?');
    params.push(roleCode);
  }
  if (typeof adLocked === 'boolean') {
    conditions.push('COALESCE(edp.ad_account_locked, FALSE) = ?');
    params.push(adLocked ? 1 : 0);
  }
  if (typeof adEnabled === 'boolean') {
    conditions.push('COALESCE(edp.ad_account_enabled, u.is_active) = ?');
    params.push(adEnabled ? 1 : 0);
  }
  if (employmentStatus) {
    conditions.push('COALESCE(edp.employment_status, ?) = ?');
    params.push('ACTIVE', employmentStatus);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  const db = executor(conn);

  const [[countRow]] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN employee_directory_profiles edp ON edp.user_id = u.id
     ${whereSql}`,
    params
  );

  const [rows] = await db.execute(
    `SELECT
       u.id,
       u.employee_code,
       u.full_name,
       u.email,
       u.department,
       u.job_title,
       u.location,
       u.phone,
       u.is_active,
       u.last_login_at,
       r.code AS role_code,
       r.name AS role_name,
       edp.designation,
       edp.manager_id,
       mgr.full_name AS manager_name,
       edp.office_location,
       COALESCE(edp.employment_status, 'ACTIVE') AS employment_status,
       edp.joining_date,
       edp.ad_username,
       edp.upn,
       edp.domain_name,
       edp.organizational_unit,
       COALESCE(edp.ad_account_status, 'MANAGED_LOCAL') AS ad_account_status,
       COALESCE(edp.ad_account_enabled, u.is_active) AS ad_account_enabled,
       COALESCE(edp.ad_account_locked, FALSE) AS ad_account_locked,
       edp.ad_last_login_at,
       edp.ad_password_last_changed,
       edp.ad_password_expiry,
       COALESCE(edp.source_mode, 'LOCAL_MANAGED') AS source_mode,
       edp.last_directory_sync_at,
       (SELECT COUNT(*) FROM asset_assignments aa WHERE aa.user_id = u.id AND aa.returned_at IS NULL) AS assigned_asset_count,
       (SELECT mc.license_name
        FROM m365_license_assignments ma
        INNER JOIN m365_license_catalog mc ON mc.id = ma.catalog_id
        WHERE ma.user_id = u.id AND ma.assignment_status = 'ACTIVE'
        ORDER BY ma.assigned_at DESC LIMIT 1) AS m365_plan_name
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN employee_directory_profiles edp ON edp.user_id = u.id
     LEFT JOIN users mgr ON mgr.id = edp.manager_id
     ${whereSql}
     ORDER BY u.full_name ASC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      employeeCode: r.employee_code,
      fullName: r.full_name,
      email: r.email,
      roleCode: r.role_code,
      roleName: r.role_name,
      department: r.department ?? null,
      designation: r.designation || r.job_title || null,
      managerId: r.manager_id ? Number(r.manager_id) : null,
      managerName: r.manager_name ?? null,
      officeLocation: r.office_location || r.location || null,
      phone: r.phone ?? null,
      isActive: Boolean(r.is_active),
      employmentStatus: r.employment_status,
      joiningDate: dateOnlyOrNull(r.joining_date),
      lastLoginAt: isoOrNull(r.last_login_at),
      directory: {
        adUsername: r.ad_username ?? null,
        upn: r.upn || r.email,
        domainName: r.domain_name ?? null,
        organizationalUnit: r.organizational_unit ?? null,
        accountStatus: r.ad_account_status,
        accountEnabled: Boolean(r.ad_account_enabled),
        accountLocked: Boolean(r.ad_account_locked),
        lastLoginAt: isoOrNull(r.ad_last_login_at),
        passwordLastChanged: isoOrNull(r.ad_password_last_changed),
        passwordExpiry: isoOrNull(r.ad_password_expiry),
        sourceMode: r.source_mode,
        lastSyncAt: isoOrNull(r.last_directory_sync_at),
      },
      assignedAssetCount: Number(r.assigned_asset_count || 0),
      m365PlanName: r.m365_plan_name ?? null,
    })),
    totalItems: Number(countRow?.total || 0),
  };
}

export async function getDirectoryProfileByUserId(userId, conn) {
  const db = executor(conn);
  const [rows] = await db.execute(
    `SELECT
       u.id,
       u.employee_code,
       u.full_name,
       u.email,
       u.department,
       u.job_title,
       u.location,
       u.phone,
       u.is_active,
       u.last_login_at,
       u.created_at,
       r.code AS role_code,
       r.name AS role_name,
       edp.designation,
       edp.manager_id,
       mgr.full_name AS manager_name,
       mgr.employee_code AS manager_code,
       edp.office_location,
       COALESCE(edp.employment_status, 'ACTIVE') AS employment_status,
       edp.joining_date,
       edp.ad_username,
       edp.upn,
       edp.domain_name,
       edp.organizational_unit,
       COALESCE(edp.ad_account_status, 'MANAGED_LOCAL') AS ad_account_status,
       COALESCE(edp.ad_account_enabled, u.is_active) AS ad_account_enabled,
       COALESCE(edp.ad_account_locked, FALSE) AS ad_account_locked,
       edp.ad_last_login_at,
       edp.ad_password_last_changed,
       edp.ad_password_expiry,
       edp.ad_groups_json,
       edp.entra_object_id,
       COALESCE(edp.source_mode, 'LOCAL_MANAGED') AS source_mode,
       edp.last_directory_sync_at
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN employee_directory_profiles edp ON edp.user_id = u.id
     LEFT JOIN users mgr ON mgr.id = edp.manager_id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  const r = rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    employeeCode: r.employee_code,
    fullName: r.full_name,
    email: r.email,
    roleCode: r.role_code,
    roleName: r.role_name,
    department: r.department ?? null,
    designation: r.designation || r.job_title || null,
    manager: r.manager_id
      ? { id: Number(r.manager_id), fullName: r.manager_name, employeeCode: r.manager_code }
      : null,
    officeLocation: r.office_location || r.location || null,
    phone: r.phone ?? null,
    isActive: Boolean(r.is_active),
    employmentStatus: r.employment_status,
    joiningDate: dateOnlyOrNull(r.joining_date),
    lastLoginAt: isoOrNull(r.last_login_at),
    createdAt: isoOrNull(r.created_at),
    directory: {
      adUsername: r.ad_username ?? null,
      upn: r.upn || r.email,
      domainName: r.domain_name ?? null,
      organizationalUnit: r.organizational_unit ?? null,
      accountStatus: r.ad_account_status,
      accountEnabled: Boolean(r.ad_account_enabled),
      accountLocked: Boolean(r.ad_account_locked),
      lastLoginAt: isoOrNull(r.ad_last_login_at),
      passwordLastChanged: isoOrNull(r.ad_password_last_changed),
      passwordExpiry: isoOrNull(r.ad_password_expiry),
      groups: parseJsonArray(r.ad_groups_json),
      entraObjectId: r.entra_object_id ?? null,
      sourceMode: r.source_mode,
      lastSyncAt: isoOrNull(r.last_directory_sync_at),
    },
  };
}

export async function upsertDirectoryProfile(userId, data, conn) {
  await executor(conn).execute(
    `INSERT INTO employee_directory_profiles
      (user_id, designation, manager_id, office_location, employment_status, joining_date, ad_username, upn, domain_name, organizational_unit, ad_account_status, ad_account_enabled, ad_account_locked, ad_password_last_changed, ad_password_expiry, ad_groups_json, entra_object_id, source_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       designation = VALUES(designation),
       manager_id = VALUES(manager_id),
       office_location = VALUES(office_location),
       employment_status = VALUES(employment_status),
       joining_date = VALUES(joining_date),
       ad_username = VALUES(ad_username),
       upn = VALUES(upn),
       domain_name = VALUES(domain_name),
       organizational_unit = VALUES(organizational_unit),
       ad_account_status = VALUES(ad_account_status),
       ad_account_enabled = VALUES(ad_account_enabled),
       ad_account_locked = VALUES(ad_account_locked),
       ad_password_last_changed = VALUES(ad_password_last_changed),
       ad_password_expiry = VALUES(ad_password_expiry),
       ad_groups_json = VALUES(ad_groups_json),
       entra_object_id = VALUES(entra_object_id),
       source_mode = VALUES(source_mode)`,
    [
      userId,
      data.designation ?? null,
      data.managerId ?? null,
      data.officeLocation ?? null,
      data.employmentStatus || 'ACTIVE',
      data.joiningDate ?? null,
      data.adUsername ?? null,
      data.upn ?? null,
      data.domainName ?? null,
      data.organizationalUnit ?? null,
      data.adAccountStatus || 'MANAGED_LOCAL',
      data.adAccountEnabled !== undefined ? Boolean(data.adAccountEnabled) : true,
      Boolean(data.adAccountLocked),
      data.adPasswordLastChanged ? new Date(data.adPasswordLastChanged) : null,
      data.adPasswordExpiry ? new Date(data.adPasswordExpiry) : null,
      Array.isArray(data.groups) ? JSON.stringify(data.groups) : null,
      data.entraObjectId ?? null,
      data.sourceMode || 'LOCAL_MANAGED',
    ]
  );
  return getDirectoryProfileByUserId(userId, conn);
}

export async function listIntegrations(conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM directory_integrations ORDER BY id ASC');
  return rows.map((r) => ({
    id: Number(r.id),
    provider: r.provider,
    displayName: r.display_name,
    isEnabled: Boolean(r.is_enabled),
    endpointOrDomain: r.endpoint_or_domain ?? null,
    tenantOrBaseDn: r.tenant_or_base_dn ?? null,
    serviceAccountRef: r.service_account_ref ?? null,
    syncIntervalMinutes: Number(r.sync_interval_minutes || 60),
    allowTechPasswordReset: Boolean(r.allow_tech_password_reset),
    allowTechAccountUnlock: Boolean(r.allow_tech_account_unlock),
    allowTechLapsAccess: Boolean(r.allow_tech_laps_access),
    lastSyncAt: isoOrNull(r.last_sync_at),
    lastSyncStatus: r.last_sync_status,
    lastSyncMessage: r.last_sync_message ?? null,
    updatedAt: isoOrNull(r.updated_at),
  }));
}

export async function getIntegrationByProvider(provider, conn) {
  const rows = await listIntegrations(conn);
  return rows.find((x) => x.provider === provider) || null;
}

export async function updateIntegration(provider, data, updatedBy, conn) {
  await executor(conn).execute(
    `UPDATE directory_integrations
     SET is_enabled = COALESCE(?, is_enabled),
         endpoint_or_domain = COALESCE(?, endpoint_or_domain),
         tenant_or_base_dn = COALESCE(?, tenant_or_base_dn),
         sync_interval_minutes = COALESCE(?, sync_interval_minutes),
         allow_tech_password_reset = COALESCE(?, allow_tech_password_reset),
         allow_tech_account_unlock = COALESCE(?, allow_tech_account_unlock),
         allow_tech_laps_access = COALESCE(?, allow_tech_laps_access),
         updated_by = ?
     WHERE provider = ?`,
    [
      data.isEnabled !== undefined ? (data.isEnabled ? 1 : 0) : null,
      data.endpointOrDomain ?? null,
      data.tenantOrBaseDn ?? null,
      data.syncIntervalMinutes ?? null,
      data.allowTechPasswordReset !== undefined ? (data.allowTechPasswordReset ? 1 : 0) : null,
      data.allowTechAccountUnlock !== undefined ? (data.allowTechAccountUnlock ? 1 : 0) : null,
      data.allowTechLapsAccess !== undefined ? (data.allowTechLapsAccess ? 1 : 0) : null,
      updatedBy,
      provider,
    ]
  );
  return getIntegrationByProvider(provider, conn);
}

export async function updateIntegrationSyncStatus(provider, { status, message }, conn) {
  await executor(conn).execute(
    `UPDATE directory_integrations
     SET last_sync_at = UTC_TIMESTAMP(),
         last_sync_status = ?,
         last_sync_message = ?
     WHERE provider = ?`,
    [status, String(message || '').slice(0, 300), provider]
  );
}

export async function recordPasswordAudit(entry, conn) {
  const [res] = await executor(conn).execute(
    `INSERT INTO password_reset_audit
      (target_user_id, target_asset_id, performed_by, operation_type, connector_mode, execution_status, force_change_next_login, reason, result_message, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.targetUserId ?? null,
      entry.targetAssetId ?? null,
      entry.performedBy,
      entry.operationType,
      entry.connectorMode,
      entry.executionStatus,
      Boolean(entry.forceChangeNextLogin),
      entry.reason ? String(entry.reason).slice(0, 300) : null,
      entry.resultMessage ? String(entry.resultMessage).slice(0, 300) : null,
      entry.ipAddress ?? null,
    ]
  );
  return Number(res.insertId);
}

export async function listPasswordAudit({ targetUserId, targetAssetId, operationType, limit, offset }, conn) {
  const conditions = [];
  const params = [];

  if (targetUserId) {
    conditions.push('pra.target_user_id = ?');
    params.push(targetUserId);
  }
  if (targetAssetId) {
    conditions.push('pra.target_asset_id = ?');
    params.push(targetAssetId);
  }
  if (operationType) {
    conditions.push('pra.operation_type = ?');
    params.push(operationType);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Number.parseInt(limit, 10);
  const safeOffset = Number.parseInt(offset, 10);
  const db = executor(conn);

  const [[countRow]] = await db.execute(
    `SELECT COUNT(*) AS total FROM password_reset_audit pra ${whereSql}`,
    params
  );

  const [rows] = await db.execute(
    `SELECT
       pra.*,
       tu.full_name AS target_user_name,
       tu.employee_code AS target_user_code,
       tu.email AS target_user_email,
       a.asset_tag AS target_asset_tag,
       a.hostname AS target_asset_hostname,
       actor.full_name AS actor_name,
       actor.employee_code AS actor_code,
       ar.code AS actor_role
     FROM password_reset_audit pra
     INNER JOIN users actor ON actor.id = pra.performed_by
     INNER JOIN roles ar ON ar.id = actor.role_id
     LEFT JOIN users tu ON tu.id = pra.target_user_id
     LEFT JOIN assets a ON a.id = pra.target_asset_id
     ${whereSql}
     ORDER BY pra.created_at DESC, pra.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      id: Number(r.id),
      operationType: r.operation_type,
      connectorMode: r.connector_mode,
      executionStatus: r.execution_status,
      forceChangeNextLogin: Boolean(r.force_change_next_login),
      reason: r.reason ?? null,
      resultMessage: r.result_message ?? null,
      ipAddress: r.ip_address ?? null,
      targetUser: r.target_user_id
        ? {
            id: Number(r.target_user_id),
            fullName: r.target_user_name,
            employeeCode: r.target_user_code,
            email: r.target_user_email,
          }
        : null,
      targetAsset: r.target_asset_id
        ? {
            id: Number(r.target_asset_id),
            assetTag: r.target_asset_tag,
            hostname: r.target_asset_hostname ?? null,
          }
        : null,
      performedBy: {
        id: Number(r.performed_by),
        fullName: r.actor_name,
        employeeCode: r.actor_code,
        roleCode: r.actor_role,
      },
      createdAt: isoOrNull(r.created_at),
    })),
    totalItems: Number(countRow?.total || 0),
  };
}

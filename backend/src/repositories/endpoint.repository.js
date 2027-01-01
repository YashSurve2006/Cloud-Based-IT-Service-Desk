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

/** Mask Windows/software license keys so plaintext secrets are never stored or returned */
export function maskLicenseKey(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('XXXXX-') || cleaned.includes('****')) return cleaned.slice(0, 30);
  const tail = cleaned.slice(-5).toUpperCase();
  return `XXXXX-XXXXX-XXXXX-${tail}`.slice(0, 30);
}

export async function getAssetSummaryStats(conn) {
  const db = executor(conn);
  const [[totals]] = await db.execute(
    `SELECT
       COUNT(*) AS totalDevices,
       SUM(status = 'ASSIGNED') AS assignedDevices,
       SUM(status = 'AVAILABLE') AS availableDevices,
       SUM(status = 'IN_MAINTENANCE') AS maintenanceDevices,
       SUM(status = 'RETIRED') AS retiredDevices,
       SUM(status = 'LOST') AS lostDevices,
       SUM(status IN ('AVAILABLE','IN_MAINTENANCE')) AS unassignedDevices,
       SUM(warranty_expiry IS NOT NULL AND warranty_expiry BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL 30 DAY) AND status <> 'RETIRED') AS warrantyExpiring30,
       SUM(warranty_expiry IS NOT NULL AND warranty_expiry < UTC_DATE() AND status <> 'RETIRED') AS warrantyExpired
     FROM assets`
  );
  const [byCategory] = await db.execute(
    `SELECT
       category,
       COUNT(*) AS total,
       SUM(status = 'ASSIGNED') AS assigned,
       SUM(status = 'AVAILABLE') AS available,
       SUM(status = 'IN_MAINTENANCE') AS inMaintenance,
       SUM(status = 'RETIRED') AS retired
     FROM assets
     GROUP BY category
     ORDER BY total DESC`
  );

  return {
    totals: {
      totalDevices: Number(totals?.totalDevices || 0),
      assignedDevices: Number(totals?.assignedDevices || 0),
      availableDevices: Number(totals?.availableDevices || 0),
      maintenanceDevices: Number(totals?.maintenanceDevices || 0),
      retiredDevices: Number(totals?.retiredDevices || 0),
      lostDevices: Number(totals?.lostDevices || 0),
      unassignedDevices: Number(totals?.unassignedDevices || 0),
      warrantyExpiring30: Number(totals?.warrantyExpiring30 || 0),
      warrantyExpired: Number(totals?.warrantyExpired || 0),
    },
    byCategory: byCategory.map((r) => ({
      category: r.category,
      total: Number(r.total || 0),
      assigned: Number(r.assigned || 0),
      available: Number(r.available || 0),
      inMaintenance: Number(r.inMaintenance || 0),
      retired: Number(r.retired || 0),
    })),
  };
}

export async function getHardwareSpecs(assetId, conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM asset_hardware_specs WHERE asset_id = ? LIMIT 1', [assetId]);
  const r = rows[0];
  if (!r) return null;
  return {
    processor: r.processor ?? null,
    ram: r.ram ?? null,
    storageCapacity: r.storage_capacity ?? null,
    storageType: r.storage_type ?? null,
    graphicsCard: r.graphics_card ?? null,
    motherboard: r.motherboard ?? null,
    macAddress: r.mac_address ?? null,
    ipAddress: r.ip_address ?? null,
    biosVersion: r.bios_version ?? null,
    deviceArchitecture: r.device_architecture ?? null,
    updatedAt: isoOrNull(r.updated_at),
  };
}

export async function upsertHardwareSpecs(assetId, data, conn) {
  await executor(conn).execute(
    `INSERT INTO asset_hardware_specs
      (asset_id, processor, ram, storage_capacity, storage_type, graphics_card, motherboard, mac_address, ip_address, bios_version, device_architecture)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       processor = VALUES(processor),
       ram = VALUES(ram),
       storage_capacity = VALUES(storage_capacity),
       storage_type = VALUES(storage_type),
       graphics_card = VALUES(graphics_card),
       motherboard = VALUES(motherboard),
       mac_address = VALUES(mac_address),
       ip_address = VALUES(ip_address),
       bios_version = VALUES(bios_version),
       device_architecture = VALUES(device_architecture)`,
    [
      assetId,
      data.processor ?? null,
      data.ram ?? null,
      data.storageCapacity ?? null,
      data.storageType ?? null,
      data.graphicsCard ?? null,
      data.motherboard ?? null,
      data.macAddress ?? null,
      data.ipAddress ?? null,
      data.biosVersion ?? null,
      data.deviceArchitecture ?? null,
    ]
  );
  return getHardwareSpecs(assetId, conn);
}

export async function getOsInfo(assetId, conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM asset_os_info WHERE asset_id = ? LIMIT 1', [assetId]);
  const r = rows[0];
  if (!r) return null;
  return {
    operatingSystem: r.operating_system ?? null,
    windowsEdition: r.windows_edition ?? null,
    windowsVersion: r.windows_version ?? null,
    osBuild: r.os_build ?? null,
    productKeyStatus: r.product_key_status,
    productKeyMasked: r.product_key_masked ?? null,
    activationStatus: r.activation_status,
    osInstallDate: dateOnlyOrNull(r.os_install_date),
    updatedAt: isoOrNull(r.updated_at),
  };
}

export async function upsertOsInfo(assetId, data, conn) {
  const masked = data.productKey ? maskLicenseKey(data.productKey) : data.productKeyMasked ? maskLicenseKey(data.productKeyMasked) : null;
  await executor(conn).execute(
    `INSERT INTO asset_os_info
      (asset_id, operating_system, windows_edition, windows_version, os_build, product_key_status, product_key_masked, activation_status, os_install_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       operating_system = VALUES(operating_system),
       windows_edition = VALUES(windows_edition),
       windows_version = VALUES(windows_version),
       os_build = VALUES(os_build),
       product_key_status = VALUES(product_key_status),
       product_key_masked = COALESCE(VALUES(product_key_masked), product_key_masked),
       activation_status = VALUES(activation_status),
       os_install_date = VALUES(os_install_date)`,
    [
      assetId,
      data.operatingSystem ?? null,
      data.windowsEdition ?? null,
      data.windowsVersion ?? null,
      data.osBuild ?? null,
      data.productKeyStatus || 'UNKNOWN',
      masked,
      data.activationStatus || 'UNKNOWN',
      data.osInstallDate ?? null,
    ]
  );
  return getOsInfo(assetId, conn);
}

export async function getNetworkInfo(assetId, conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM asset_network_info WHERE asset_id = ? LIMIT 1', [assetId]);
  const r = rows[0];
  if (!r) return null;
  return {
    hostname: r.hostname ?? null,
    domainName: r.domain_name ?? null,
    ipAddress: r.ip_address ?? null,
    macAddress: r.mac_address ?? null,
    dnsServer: r.dns_server ?? null,
    gateway: r.gateway ?? null,
    networkAdapter: r.network_adapter ?? null,
    connectionType: r.connection_type,
    vpnStatus: r.vpn_status,
    lastNetworkCheck: isoOrNull(r.last_network_check),
    lastDeviceCheckin: isoOrNull(r.last_device_checkin),
    updatedAt: isoOrNull(r.updated_at),
  };
}

export async function upsertNetworkInfo(assetId, data, conn) {
  await executor(conn).execute(
    `INSERT INTO asset_network_info
      (asset_id, hostname, domain_name, ip_address, mac_address, dns_server, gateway, network_adapter, connection_type, vpn_status, last_network_check, last_device_checkin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       hostname = VALUES(hostname),
       domain_name = VALUES(domain_name),
       ip_address = VALUES(ip_address),
       mac_address = VALUES(mac_address),
       dns_server = VALUES(dns_server),
       gateway = VALUES(gateway),
       network_adapter = VALUES(network_adapter),
       connection_type = VALUES(connection_type),
       vpn_status = VALUES(vpn_status),
       last_network_check = VALUES(last_network_check),
       last_device_checkin = VALUES(last_device_checkin)`,
    [
      assetId,
      data.hostname ?? null,
      data.domainName ?? null,
      data.ipAddress ?? null,
      data.macAddress ?? null,
      data.dnsServer ?? null,
      data.gateway ?? null,
      data.networkAdapter ?? null,
      data.connectionType || 'UNKNOWN',
      data.vpnStatus || 'UNKNOWN',
      data.lastNetworkCheck ? new Date(data.lastNetworkCheck) : null,
      data.lastDeviceCheckin ? new Date(data.lastDeviceCheckin) : null,
    ]
  );
  return getNetworkInfo(assetId, conn);
}

export async function getSecurityInfo(assetId, conn) {
  const [rows] = await executor(conn).execute('SELECT * FROM asset_security_info WHERE asset_id = ? LIMIT 1', [assetId]);
  const r = rows[0];
  if (!r) return null;
  return {
    localAdminAccount: r.local_admin_account ?? null,
    localAdminStatus: r.local_admin_status,
    lapsEnabled: Boolean(r.laps_enabled),
    lapsManagementStatus: r.laps_management_status,
    lapsLastRotatedAt: isoOrNull(r.laps_last_rotated_at),
    lapsPasswordExpiry: isoOrNull(r.laps_password_expiry),
    bitlockerStatus: r.bitlocker_status,
    antivirusStatus: r.antivirus_status,
    complianceStatus: r.compliance_status,
    lapsAuthorizedRoles: r.laps_authorized_roles || 'ADMIN',
    notes: r.notes ?? null,
    updatedAt: isoOrNull(r.updated_at),
  };
}

export async function upsertSecurityInfo(assetId, data, conn) {
  await executor(conn).execute(
    `INSERT INTO asset_security_info
      (asset_id, local_admin_account, local_admin_status, laps_enabled, laps_management_status, laps_last_rotated_at, laps_password_expiry, bitlocker_status, antivirus_status, compliance_status, laps_authorized_roles, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       local_admin_account = VALUES(local_admin_account),
       local_admin_status = VALUES(local_admin_status),
       laps_enabled = VALUES(laps_enabled),
       laps_management_status = VALUES(laps_management_status),
       laps_last_rotated_at = VALUES(laps_last_rotated_at),
       laps_password_expiry = VALUES(laps_password_expiry),
       bitlocker_status = VALUES(bitlocker_status),
       antivirus_status = VALUES(antivirus_status),
       compliance_status = VALUES(compliance_status),
       laps_authorized_roles = VALUES(laps_authorized_roles),
       notes = VALUES(notes)`,
    [
      assetId,
      data.localAdminAccount ?? null,
      data.localAdminStatus || 'UNKNOWN',
      Boolean(data.lapsEnabled),
      data.lapsManagementStatus || 'NOT_CONFIGURED',
      data.lapsLastRotatedAt ? new Date(data.lapsLastRotatedAt) : null,
      data.lapsPasswordExpiry ? new Date(data.lapsPasswordExpiry) : null,
      data.bitlockerStatus || 'UNKNOWN',
      data.antivirusStatus || 'UNKNOWN',
      data.complianceStatus || 'UNKNOWN',
      data.lapsAuthorizedRoles || 'ADMIN',
      data.notes ?? null,
    ]
  );
  return getSecurityInfo(assetId, conn);
}

export async function listMaintenanceHistory(assetId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       m.*,
       u.full_name AS performed_by_name,
       u.employee_code AS performed_by_code
     FROM asset_maintenance_history m
     INNER JOIN users u ON u.id = m.performed_by
     WHERE m.asset_id = ?
     ORDER BY m.performed_at DESC, m.id DESC`,
    [assetId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    assetId: Number(r.asset_id),
    maintenanceType: r.maintenance_type,
    summary: r.summary,
    details: r.details ?? null,
    vendor: r.vendor ?? null,
    cost: r.cost !== null ? Number(r.cost) : null,
    performedAt: isoOrNull(r.performed_at),
    nextDueDate: dateOnlyOrNull(r.next_due_date),
    performedBy: {
      id: Number(r.performed_by),
      fullName: r.performed_by_name,
      employeeCode: r.performed_by_code,
    },
    createdAt: isoOrNull(r.created_at),
  }));
}

export async function addMaintenanceRecord(assetId, data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO asset_maintenance_history
      (asset_id, performed_by, maintenance_type, summary, details, vendor, cost, performed_at, next_due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      assetId,
      data.performedBy,
      data.maintenanceType,
      data.summary,
      data.details ?? null,
      data.vendor ?? null,
      data.cost ?? null,
      data.performedAt ? new Date(data.performedAt) : new Date(),
      data.nextDueDate ?? null,
    ]
  );
  const [rows] = await executor(conn).execute(
    `SELECT m.*, u.full_name AS performed_by_name, u.employee_code AS performed_by_code
     FROM asset_maintenance_history m
     INNER JOIN users u ON u.id = m.performed_by
     WHERE m.id = ? LIMIT 1`,
    [result.insertId]
  );
  const r = rows[0];
  return {
    id: Number(r.id),
    assetId: Number(r.asset_id),
    maintenanceType: r.maintenance_type,
    summary: r.summary,
    details: r.details ?? null,
    vendor: r.vendor ?? null,
    cost: r.cost !== null ? Number(r.cost) : null,
    performedAt: isoOrNull(r.performed_at),
    nextDueDate: dateOnlyOrNull(r.next_due_date),
    performedBy: {
      id: Number(r.performed_by),
      fullName: r.performed_by_name,
      employeeCode: r.performed_by_code,
    },
    createdAt: isoOrNull(r.created_at),
  };
}

export async function listAssetActivity(assetId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT al.id, al.action, al.description, al.actor_role, u.full_name AS actor_name, al.created_at
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.actor_id
     WHERE al.entity_type = 'ASSET' AND al.entity_id = ?
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT 30`,
    [assetId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    action: r.action,
    description: r.description,
    actorRole: r.actor_role ?? null,
    actorName: r.actor_name || 'System',
    createdAt: isoOrNull(r.created_at),
  }));
}

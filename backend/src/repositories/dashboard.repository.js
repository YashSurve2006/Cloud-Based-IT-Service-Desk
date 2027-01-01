import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

function dateKey(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function fillDailySeries(days, createdRows, resolvedRows) {
  const createdMap = new Map(createdRows.map((r) => [dateKey(r.day), Number(r.cnt || 0)]));
  const resolvedMap = new Map(resolvedRows.map((r) => [dateKey(r.day), Number(r.cnt || 0)]));
  const series = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    series.push({
      date: key,
      label: key.slice(5), // MM-DD
      created: createdMap.get(key) || 0,
      resolved: resolvedMap.get(key) || 0,
    });
  }
  return series;
}

export async function getAdminDashboardData({ days = 30 }, conn) {
  const db = executor(conn);
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (days - 1));

  const [
    [ticketKpis],
    [assetKpis],
    [incidentKpis],
    [userKpis],
    createdTrendRows,
    resolvedTrendRows,
    categoryRows,
    priorityRows,
    assetStatusRows,
    incidentSevRows,
    workloadRows,
    recentActivityRows,
    infraDeviceCounts,
    softwareStats,
    m365Stats,
    adStats,
    deviceCategoryRows,
    osDistRows,
    deptDeviceRows,
    softwareUtilRows,
    m365DistRows,
  ] = await Promise.all([
    db.execute(
      `SELECT
         COUNT(*) AS totalTickets,
         SUM(status = 'OPEN') AS openTickets,
         SUM(status = 'ASSIGNED') AS assignedTickets,
         SUM(status = 'IN_PROGRESS') AS inProgressTickets,
         SUM(status = 'RESOLVED') AS resolvedTickets,
         SUM(status = 'CLOSED') AS closedTickets,
         SUM(status = 'REOPENED') AS reopenedTickets,
         SUM(assigned_to IS NULL AND status = 'OPEN') AS unassignedTickets,
         SUM(due_at IS NOT NULL AND due_at < UTC_TIMESTAMP() AND status NOT IN ('RESOLVED', 'CLOSED')) AS overdueTickets,
         SUM(resolved_at IS NOT NULL AND due_at IS NOT NULL) AS slaMeasuredCount,
         SUM(resolved_at IS NOT NULL AND due_at IS NOT NULL AND resolved_at <= due_at) AS slaMetCount
       FROM tickets`
    ),
    db.execute(
      `SELECT
         COUNT(*) AS totalAssets,
         SUM(status = 'AVAILABLE') AS availableAssets,
         SUM(status = 'ASSIGNED') AS assignedAssets,
         SUM(status = 'IN_MAINTENANCE') AS maintenanceAssets,
         SUM(status = 'RETIRED') AS retiredAssets,
         SUM(status = 'LOST') AS lostAssets,
         SUM(warranty_expiry IS NOT NULL AND warranty_expiry BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL 30 DAY) AND status <> 'RETIRED') AS warrantyExpiring30
       FROM assets`
    ),
    db.execute(
      `SELECT
         COUNT(*) AS totalIncidents,
         SUM(status NOT IN ('RESOLVED', 'CLOSED')) AS activeIncidents,
         SUM(severity = 'CRITICAL' AND status NOT IN ('RESOLVED', 'CLOSED')) AS criticalActiveIncidents,
         SUM(severity = 'CRITICAL') AS criticalIncidents,
         SUM(severity = 'HIGH') AS highIncidents,
         SUM(status IN ('RESOLVED', 'CLOSED')) AS resolvedIncidents
       FROM incidents`
    ),
    db.execute(
      `SELECT
         COUNT(*) AS totalUsers,
         SUM(u.is_active = TRUE) AS activeUsers,
         SUM(u.is_active = TRUE AND r.code = 'TECHNICIAN') AS activeTechnicians,
         SUM(u.is_active = TRUE AND r.code = 'EMPLOYEE') AS activeEmployees
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id`
    ),
    db.execute(
      `SELECT DATE(created_at) AS day, COUNT(*) AS cnt
       FROM tickets
       WHERE created_at >= ?
       GROUP BY DATE(created_at)
       ORDER BY day ASC`,
      [since]
    ),
    db.execute(
      `SELECT DATE(resolved_at) AS day, COUNT(*) AS cnt
       FROM tickets
       WHERE resolved_at IS NOT NULL AND resolved_at >= ?
       GROUP BY DATE(resolved_at)
       ORDER BY day ASC`,
      [since]
    ),
    db.execute(
      `SELECT category AS name, COUNT(*) AS count
       FROM tickets
       GROUP BY category
       ORDER BY count DESC`
    ),
    db.execute(
      `SELECT priority AS name, COUNT(*) AS count
       FROM tickets
       GROUP BY priority
       ORDER BY FIELD(priority, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW')`
    ),
    db.execute(
      `SELECT status AS name, COUNT(*) AS count
       FROM assets
       GROUP BY status
       ORDER BY count DESC`
    ),
    db.execute(
      `SELECT severity AS name, COUNT(*) AS count
       FROM incidents
       GROUP BY severity
       ORDER BY FIELD(severity, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW')`
    ),
    db.execute(
      `SELECT
         u.id,
         u.full_name AS fullName,
         u.employee_code AS employeeCode,
         r.code AS roleCode,
         SUM(CASE WHEN t.status IN ('ASSIGNED', 'IN_PROGRESS', 'REOPENED') THEN 1 ELSE 0 END) AS activeCount,
         SUM(CASE WHEN t.status IN ('RESOLVED', 'CLOSED') AND t.resolved_at >= ? THEN 1 ELSE 0 END) AS resolvedCount,
         SUM(CASE WHEN t.due_at IS NOT NULL AND t.due_at < UTC_TIMESTAMP() AND t.status NOT IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS overdueCount
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       LEFT JOIN tickets t ON t.assigned_to = u.id
       WHERE u.is_active = TRUE AND r.code IN ('TECHNICIAN', 'ADMIN')
       GROUP BY u.id, u.full_name, u.employee_code, r.code
       ORDER BY r.code = 'TECHNICIAN' DESC, activeCount DESC, u.full_name ASC`,
      [since]
    ),
    db.execute(
      `SELECT
         al.id,
         al.actor_id,
         al.actor_role,
         u.full_name AS actor_name,
         u.employee_code AS actor_code,
         al.action,
         al.entity_type,
         al.entity_id,
         al.description,
         al.created_at
       FROM activity_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT 10`
    ),
    db.execute(
      `SELECT
         SUM(category = 'LAPTOP') AS totalLaptops,
         SUM(category = 'DESKTOP') AS totalDesktops,
         SUM(category = 'WORKSTATION') AS totalWorkstations,
         SUM(status IN ('AVAILABLE', 'IN_MAINTENANCE')) AS unassignedDevices
       FROM assets`
    ),
    db.execute(
      `SELECT
         COALESCE(SUM(sp.total_licenses), 0) AS totalSoftwareLicenses,
         (SELECT COUNT(*) FROM software_assignments WHERE status = 'ACTIVE') AS assignedSoftwareLicenses
       FROM software_products sp
       WHERE sp.license_status <> 'RETIRED'`
    ),
    db.execute(
      `SELECT
         SUM(CASE WHEN mc.plan_code = 'M365_E1' AND ma.assignment_status = 'ACTIVE' THEN 1 ELSE 0 END) AS e1Users,
         SUM(CASE WHEN mc.plan_code = 'M365_E3' AND ma.assignment_status = 'ACTIVE' THEN 1 ELSE 0 END) AS e3Users,
         SUM(CASE WHEN mc.plan_code = 'M365_E5' AND ma.assignment_status = 'ACTIVE' THEN 1 ELSE 0 END) AS e5Users
       FROM m365_license_catalog mc
       LEFT JOIN m365_license_assignments ma ON ma.catalog_id = mc.id`
    ),
    db.execute(
      `SELECT
         SUM(COALESCE(edp.ad_account_locked, FALSE) = TRUE) AS lockedAdAccounts,
         SUM(COALESCE(edp.ad_account_enabled, u.is_active) = FALSE) AS disabledAdAccounts
       FROM users u
       LEFT JOIN employee_directory_profiles edp ON edp.user_id = u.id`
    ),
    db.execute(
      `SELECT category AS name, COUNT(*) AS count
       FROM assets
       GROUP BY category
       ORDER BY count DESC`
    ),
    db.execute(
      `SELECT COALESCE(NULLIF(TRIM(operating_system), ''), 'Unspecified') AS name, COUNT(*) AS count
       FROM assets a
       LEFT JOIN asset_os_info o ON o.asset_id = a.id
       GROUP BY name
       ORDER BY count DESC`
    ),
    db.execute(
      `SELECT COALESCE(NULLIF(TRIM(COALESCE(a.department, u.department)), ''), 'Unassigned') AS name, COUNT(*) AS count
       FROM assets a
       LEFT JOIN asset_assignments aa ON aa.asset_id = a.id AND aa.returned_at IS NULL
       LEFT JOIN users u ON u.id = aa.user_id
       GROUP BY name
       ORDER BY count DESC
       LIMIT 8`
    ),
    db.execute(
      `SELECT
         sp.software_name AS name,
         sp.total_licenses AS total,
         (SELECT COUNT(*) FROM software_assignments sa WHERE sa.software_id = sp.id AND sa.status = 'ACTIVE') AS assigned
       FROM software_products sp
       WHERE sp.license_status <> 'RETIRED'
       ORDER BY sp.total_licenses DESC
       LIMIT 6`
    ),
    db.execute(
      `SELECT
         mc.license_name AS name,
         mc.total_purchased AS total,
         (SELECT COUNT(*) FROM m365_license_assignments ma WHERE ma.catalog_id = mc.id AND ma.assignment_status = 'ACTIVE') AS assigned
       FROM m365_license_catalog mc
       ORDER BY mc.plan_code ASC`
    ),
  ]);

  const tk = ticketKpis[0] || {};
  const ak = assetKpis[0] || {};
  const ik = incidentKpis[0] || {};
  const uk = userKpis[0] || {};
  const slaMeasured = Number(tk.slaMeasuredCount || 0);
  const slaMet = Number(tk.slaMetCount || 0);
  const idc = infraDeviceCounts[0][0] || {};
  const sws = softwareStats[0][0] || {};
  const m365s = m365Stats[0][0] || {};
  const ads = adStats[0][0] || {};
  const swTotal = Number(sws.totalSoftwareLicenses || 0);
  const swAssigned = Number(sws.assignedSoftwareLicenses || 0);

  return {
    windowDays: days,
    kpis: {
      tickets: {
        total: Number(tk.totalTickets || 0),
        open: Number(tk.openTickets || 0),
        assigned: Number(tk.assignedTickets || 0),
        inProgress: Number(tk.inProgressTickets || 0),
        resolved: Number(tk.resolvedTickets || 0),
        closed: Number(tk.closedTickets || 0),
        reopened: Number(tk.reopenedTickets || 0),
        unassigned: Number(tk.unassignedTickets || 0),
        overdue: Number(tk.overdueTickets || 0),
        slaMeasured,
        slaMet,
        slaCompliancePct: slaMeasured > 0 ? Number(((slaMet / slaMeasured) * 100).toFixed(1)) : null,
      },
      assets: {
        total: Number(ak.totalAssets || 0),
        available: Number(ak.availableAssets || 0),
        assigned: Number(ak.assignedAssets || 0),
        inMaintenance: Number(ak.maintenanceAssets || 0),
        retired: Number(ak.retiredAssets || 0),
        lost: Number(ak.lostAssets || 0),
        warrantyExpiring30: Number(ak.warrantyExpiring30 || 0),
      },
      incidents: {
        total: Number(ik.totalIncidents || 0),
        active: Number(ik.activeIncidents || 0),
        criticalActive: Number(ik.criticalActiveIncidents || 0),
        critical: Number(ik.criticalIncidents || 0),
        high: Number(ik.highIncidents || 0),
        resolved: Number(ik.resolvedIncidents || 0),
      },
      users: {
        total: Number(uk.totalUsers || 0),
        active: Number(uk.activeUsers || 0),
        technicians: Number(uk.activeTechnicians || 0),
        employees: Number(uk.activeEmployees || 0),
      },
    },
    charts: {
      ticketTrend: fillDailySeries(days, createdTrendRows[0], resolvedTrendRows[0]),
      ticketsByCategory: categoryRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
      ticketsByPriority: priorityRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
      assetsByStatus: assetStatusRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
      incidentsBySeverity: incidentSevRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
      technicianWorkload: workloadRows[0].map((r) => ({
        id: Number(r.id),
        fullName: r.fullName,
        employeeCode: r.employeeCode,
        roleCode: r.roleCode,
        activeCount: Number(r.activeCount || 0),
        resolvedCount: Number(r.resolvedCount || 0),
        overdueCount: Number(r.overdueCount || 0),
      })),
    },
    recentActivity: recentActivityRows[0].map((r) => ({
      id: Number(r.id),
      actorName: r.actor_name || 'System',
      actorCode: r.actor_code || null,
      actorRole: r.actor_role || null,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id ? Number(r.entity_id) : null,
      description: r.description,
      createdAt: isoOrNull(r.created_at),
    })),
    infrastructure: {
      kpis: {
        totalEmployees: Number(uk.totalUsers || 0),
        totalLaptops: Number(idc.totalLaptops || 0),
        totalDesktops: Number(idc.totalDesktops || 0),
        totalWorkstations: Number(idc.totalWorkstations || 0),
        assignedDevices: Number(ak.assignedAssets || 0),
        availableDevices: Number(ak.availableAssets || 0),
        maintenanceDevices: Number(ak.maintenanceAssets || 0),
        warrantyExpiring30: Number(ak.warrantyExpiring30 || 0),
        unassignedDevices: Number(idc.unassignedDevices || 0),
        totalSoftwareLicenses: swTotal,
        assignedSoftwareLicenses: swAssigned,
        availableSoftwareLicenses: Math.max(swTotal - swAssigned, 0),
        m365E1Users: Number(m365s.e1Users || 0),
        m365E3Users: Number(m365s.e3Users || 0),
        m365E5Users: Number(m365s.e5Users || 0),
        lockedAdAccounts: Number(ads.lockedAdAccounts || 0),
        disabledAdAccounts: Number(ads.disabledAdAccounts || 0),
      },
      charts: {
        deviceDistribution: deviceCategoryRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
        osDistribution: osDistRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
        departmentAllocation: deptDeviceRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
        softwareUtilization: softwareUtilRows[0].map((r) => ({
          name: r.name,
          assigned: Number(r.assigned || 0),
          available: Math.max(Number(r.total || 0) - Number(r.assigned || 0), 0),
        })),
        m365Distribution: m365DistRows[0].map((r) => ({
          name: r.name,
          assigned: Number(r.assigned || 0),
          available: Math.max(Number(r.total || 0) - Number(r.assigned || 0), 0),
        })),
        deviceLifecycle: assetStatusRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
      },
    },
  };
}

export async function getTechnicianDashboardData({ userId, days = 14 }, conn) {
  const db = executor(conn);
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (days - 1));

  const since30 = new Date();
  since30.setUTCHours(0, 0, 0, 0);
  since30.setUTCDate(since30.getUTCDate() - 29);

  const [
    [ticketKpis],
    [queueKpi],
    [incidentKpis],
    [assetKpi],
    createdTrendRows,
    resolvedTrendRows,
    priorityRows,
    dueSoonRows,
    activeIncidentRows,
  ] = await Promise.all([
    db.execute(
      `SELECT
         COUNT(*) AS totalAssigned,
         SUM(status = 'ASSIGNED') AS assignedPending,
         SUM(status = 'IN_PROGRESS') AS inProgress,
         SUM(status = 'REOPENED') AS reopened,
         SUM(due_at IS NOT NULL AND due_at < UTC_TIMESTAMP() AND status NOT IN ('RESOLVED', 'CLOSED')) AS overdue,
         SUM(status IN ('RESOLVED', 'CLOSED') AND resolved_at >= ?) AS resolvedLast30Days
       FROM tickets
       WHERE assigned_to = ?`,
      [since30, userId]
    ),
    db.execute(
      `SELECT COUNT(*) AS openQueueCount
       FROM tickets
       WHERE status = 'OPEN' AND assigned_to IS NULL`
    ),
    db.execute(
      `SELECT
         SUM(status NOT IN ('RESOLVED', 'CLOSED')) AS activeIncidents,
         SUM(severity = 'CRITICAL' AND status NOT IN ('RESOLVED', 'CLOSED')) AS criticalActive
       FROM incidents
       WHERE assigned_to = ?`,
      [userId]
    ),
    db.execute('SELECT COUNT(*) AS totalAssets FROM assets'),
    db.execute(
      `SELECT DATE(created_at) AS day, COUNT(*) AS cnt
       FROM tickets
       WHERE assigned_to = ? AND created_at >= ?
       GROUP BY DATE(created_at)
       ORDER BY day ASC`,
      [userId, since]
    ),
    db.execute(
      `SELECT DATE(resolved_at) AS day, COUNT(*) AS cnt
       FROM tickets
       WHERE assigned_to = ? AND resolved_at IS NOT NULL AND resolved_at >= ?
       GROUP BY DATE(resolved_at)
       ORDER BY day ASC`,
      [userId, since]
    ),
    db.execute(
      `SELECT priority AS name, COUNT(*) AS count
       FROM tickets
       WHERE assigned_to = ? AND status NOT IN ('RESOLVED', 'CLOSED')
       GROUP BY priority
       ORDER BY FIELD(priority, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW')`,
      [userId]
    ),
    db.execute(
      `SELECT id, ticket_number, title, priority, status, due_at
       FROM tickets
       WHERE assigned_to = ? AND status NOT IN ('RESOLVED', 'CLOSED')
       ORDER BY due_at IS NULL ASC, due_at ASC
       LIMIT 6`,
      [userId]
    ),
    db.execute(
      `SELECT id, incident_number, title, severity, status, affected_service, detected_at
       FROM incidents
       WHERE assigned_to = ? AND status NOT IN ('RESOLVED', 'CLOSED')
       ORDER BY FIELD(severity, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'), detected_at DESC
       LIMIT 5`,
      [userId]
    ),
  ]);

  const tk = ticketKpis[0] || {};
  const ik = incidentKpis[0] || {};

  return {
    windowDays: days,
    kpis: {
      totalAssigned: Number(tk.totalAssigned || 0),
      assignedPending: Number(tk.assignedPending || 0),
      inProgress: Number(tk.inProgress || 0),
      reopened: Number(tk.reopened || 0),
      overdue: Number(tk.overdue || 0),
      resolvedLast30Days: Number(tk.resolvedLast30Days || 0),
      openQueueCount: Number(queueKpi[0]?.openQueueCount || 0),
      activeIncidents: Number(ik.activeIncidents || 0),
      criticalActiveIncidents: Number(ik.criticalActive || 0),
      assetsDirectoryCount: Number(assetKpi[0]?.totalAssets || 0),
    },
    charts: {
      workloadTrend: fillDailySeries(days, createdTrendRows[0], resolvedTrendRows[0]),
      activeByPriority: priorityRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
    },
    dueSoonTickets: dueSoonRows[0].map((r) => ({
      id: Number(r.id),
      ticketNumber: r.ticket_number,
      title: r.title,
      priority: r.priority,
      status: r.status,
      dueAt: isoOrNull(r.due_at),
      isOverdue: Boolean(r.due_at && new Date(r.due_at).getTime() < Date.now()),
    })),
    activeIncidents: activeIncidentRows[0].map((r) => ({
      id: Number(r.id),
      incidentNumber: r.incident_number,
      title: r.title,
      severity: r.severity,
      status: r.status,
      affectedService: r.affected_service ?? null,
      detectedAt: isoOrNull(r.detected_at),
    })),
  };
}

export async function getEmployeeDashboardData({ userId }, conn) {
  const db = executor(conn);

  const [[ticketKpis], statusRows, recentTicketsRows, myAssetsRows] = await Promise.all([
    db.execute(
      `SELECT
         COUNT(*) AS totalTickets,
         SUM(status = 'OPEN') AS openTickets,
         SUM(status IN ('ASSIGNED', 'IN_PROGRESS', 'REOPENED')) AS activeTickets,
         SUM(status = 'RESOLVED') AS awaitingConfirmation,
         SUM(status = 'CLOSED') AS closedTickets
       FROM tickets
       WHERE requester_id = ?`,
      [userId]
    ),
    db.execute(
      `SELECT status AS name, COUNT(*) AS count
       FROM tickets
       WHERE requester_id = ?
       GROUP BY status`,
      [userId]
    ),
    db.execute(
      `SELECT t.id, t.ticket_number, t.title, t.category, t.priority, t.status, t.due_at, t.updated_at,
              u.full_name AS assignee_name
       FROM tickets t
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.requester_id = ?
       ORDER BY t.updated_at DESC, t.id DESC
       LIMIT 6`,
      [userId]
    ),
    db.execute(
      `SELECT a.id, a.asset_tag, a.asset_name, a.category, a.brand, a.model, a.warranty_expiry, aa.assigned_at
       FROM asset_assignments aa
       INNER JOIN assets a ON a.id = aa.asset_id
       WHERE aa.user_id = ? AND aa.returned_at IS NULL
       ORDER BY aa.assigned_at DESC
       LIMIT 6`,
      [userId]
    ),
  ]);

  const tk = ticketKpis[0] || {};
  return {
    kpis: {
      totalTickets: Number(tk.totalTickets || 0),
      openTickets: Number(tk.openTickets || 0),
      activeTickets: Number(tk.activeTickets || 0),
      awaitingConfirmation: Number(tk.awaitingConfirmation || 0),
      closedTickets: Number(tk.closedTickets || 0),
      assignedAssetsCount: myAssetsRows[0].length,
    },
    charts: {
      ticketsByStatus: statusRows[0].map((r) => ({ name: r.name, count: Number(r.count || 0) })),
    },
    recentTickets: recentTicketsRows[0].map((r) => ({
      id: Number(r.id),
      ticketNumber: r.ticket_number,
      title: r.title,
      category: r.category,
      priority: r.priority,
      status: r.status,
      assigneeName: r.assignee_name ?? null,
      dueAt: isoOrNull(r.due_at),
      updatedAt: isoOrNull(r.updated_at),
    })),
    assignedAssets: myAssetsRows[0].map((r) => ({
      id: Number(r.id),
      assetTag: r.asset_tag,
      assetName: r.asset_name,
      category: r.category,
      brand: r.brand,
      model: r.model,
      warrantyExpiry: dateKey(r.warranty_expiry),
      assignedAt: isoOrNull(r.assigned_at),
    })),
  };
}

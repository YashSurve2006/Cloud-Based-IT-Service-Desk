import bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const runRealDbTests = process.env.RUN_MYSQL_INTEGRATION_TESTS === 'true';

describe.skipIf(!runRealDbTests)('MySQL 8.x live integration (dedicated test DB)', () => {
  let conn;
  let app;
  let closePool;
  let createdUserId = null;
  let createdAssetId = null;
  let createdTicketId = null;
  let createdServiceAssetId = null;
  let createdIncidentId = null;
  const testEmail = 'inttest.employee@example.com';
  const testEmpCode = 'INT-TEST-001';
  const testSerial = 'SN-INTTEST-001';
  const testAssetTag = 'AST-2027-9999';

  beforeAll(async () => {
    const dbName = process.env.TEST_DB_NAME || process.env.DB_NAME;
    if (!dbName || !dbName.endsWith('_test')) {
      throw new Error('Refusing to run integration tests: TEST_DB_NAME must end with "_test".');
    }

    conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || '',
      database: dbName,
      timezone: 'Z',
    });

    const { createApp } = await import('../src/app.js');
    const dbMod = await import('../src/database/connection.js');
    app = createApp();
    closePool = dbMod.closePool;
  });

  afterAll(async () => {
    if (conn) {
      if (createdIncidentId) {
        await conn.execute('DELETE FROM notifications WHERE entity_type = ? AND entity_id = ?', [
          'INCIDENT',
          createdIncidentId,
        ]);
        await conn.execute('DELETE FROM incident_history WHERE incident_id = ?', [createdIncidentId]);
        await conn.execute('DELETE FROM incident_assets WHERE incident_id = ?', [createdIncidentId]);
        await conn.execute('DELETE FROM incidents WHERE id = ?', [createdIncidentId]);
      }
      if (createdServiceAssetId) {
        await conn.execute('DELETE FROM notifications WHERE entity_type = ? AND entity_id = ?', [
          'ASSET',
          createdServiceAssetId,
        ]);
        await conn.execute('DELETE FROM asset_assignments WHERE asset_id = ?', [createdServiceAssetId]);
        await conn.execute('DELETE FROM assets WHERE id = ?', [createdServiceAssetId]);
      }
      if (createdTicketId) {
        await conn.execute('DELETE FROM ticket_attachments WHERE ticket_id = ?', [createdTicketId]);
        await conn.execute('DELETE FROM notifications WHERE entity_type = ? AND entity_id = ?', [
          'TICKET',
          createdTicketId,
        ]);
        await conn.execute('DELETE FROM ticket_history WHERE ticket_id = ?', [createdTicketId]);
        await conn.execute('DELETE FROM ticket_comments WHERE ticket_id = ?', [createdTicketId]);
        await conn.execute('DELETE FROM tickets WHERE id = ?', [createdTicketId]);
      }
      if (createdAssetId) {
        await conn.execute('DELETE FROM asset_assignments WHERE asset_id = ?', [createdAssetId]);
        await conn.execute('DELETE FROM assets WHERE id = ?', [createdAssetId]);
      }
      if (createdUserId) {
        await conn.execute('DELETE FROM activity_logs WHERE actor_id = ?', [createdUserId]);
        await conn.execute('DELETE FROM refresh_tokens WHERE user_id = ?', [createdUserId]);
        await conn.execute('DELETE FROM users WHERE id = ?', [createdUserId]);
      }
      await conn.execute("DELETE FROM id_sequences WHERE entity_type IN ('TST', 'TKT', 'AST', 'INC', 'HND') AND year_num = 2027");
      await conn.end();
    }
    if (closePool) {
      await closePool();
    }
  });

  it('has all 16 core Phase 1 tables and schema_migrations applied', async () => {
    const expectedTables = [
      'roles',
      'users',
      'refresh_tokens',
      'id_sequences',
      'assets',
      'asset_assignments',
      'tickets',
      'ticket_comments',
      'ticket_attachments',
      'ticket_history',
      'incidents',
      'incident_assets',
      'incident_history',
      'notifications',
      'activity_logs',
      'system_settings',
      'schema_migrations',
    ];

    const [rows] = await conn.execute('SHOW TABLES');
    const actualTables = rows.map((row) => Object.values(row)[0]);
    for (const table of expectedTables) {
      expect(actualTables).toContain(table);
    }
  });

  it('has seeded roles (3) and default system_settings (12)', async () => {
    const [[rolesRow]] = await conn.execute('SELECT COUNT(*) AS cnt FROM roles');
    const [[settingsRow]] = await conn.execute('SELECT COUNT(*) AS cnt FROM system_settings');
    expect(Number(rolesRow.cnt)).toBe(3);
    expect(Number(settingsRow.cnt)).toBe(12);
  });

  it('serves 200 ready on GET /api/v1/health/ready against live MySQL', async () => {
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });

  it('enforces single active asset assignment via UNIQUE generated active_asset_id', async () => {
    const hash = await bcrypt.hash('Test@Pass1234!', 4);
    const [uRes] = await conn.execute(
      `INSERT INTO users (employee_code, full_name, email, password_hash, role_id)
       VALUES (?, 'Integration Tester', ?, ?, 3)`,
      [testEmpCode, testEmail, hash]
    );
    createdUserId = Number(uRes.insertId);

    const [aRes] = await conn.execute(
      `INSERT INTO assets (asset_tag, asset_name, category, brand, model, serial_number, status, created_by)
       VALUES (?, 'Test Laptop', 'LAPTOP', 'Dell', 'Latitude', ?, 'AVAILABLE', ?)`,
      [testAssetTag, testSerial, createdUserId]
    );
    createdAssetId = Number(aRes.insertId);

    const [aa1] = await conn.execute(
      `INSERT INTO asset_assignments (asset_id, user_id, assigned_by)
       VALUES (?, ?, ?)`,
      [createdAssetId, createdUserId, createdUserId]
    );

    await expect(
      conn.execute(
        `INSERT INTO asset_assignments (asset_id, user_id, assigned_by)
         VALUES (?, ?, ?)`,
        [createdAssetId, createdUserId, createdUserId]
      )
    ).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });

    await conn.execute('UPDATE asset_assignments SET returned_at = UTC_TIMESTAMP() WHERE id = ?', [
      aa1.insertId,
    ]);
    await expect(
      conn.execute(
        `INSERT INTO asset_assignments (asset_id, user_id, assigned_by)
         VALUES (?, ?, ?)`,
        [createdAssetId, createdUserId, createdUserId]
      )
    ).resolves.toBeTruthy();
  });

  it('executes atomic id_sequences increment using unreserved current_value', async () => {
    await conn.beginTransaction();
    try {
      await conn.execute(
        'INSERT IGNORE INTO id_sequences (entity_type, year_num, current_value) VALUES (?, ?, 0)',
        ['TST', 2027]
      );
      const [[before]] = await conn.execute(
        'SELECT current_value FROM id_sequences WHERE entity_type = ? AND year_num = ? FOR UPDATE',
        ['TST', 2027]
      );
      await conn.execute(
        'UPDATE id_sequences SET current_value = current_value + 1 WHERE entity_type = ? AND year_num = ?',
        ['TST', 2027]
      );
      await conn.commit();
      expect(Number(before.current_value) + 1).toBe(1);
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  });

  it('runs real MySQL ticket creation and filters internal comments in SQL', async () => {
    const ticketService = await import('../src/services/ticket.service.js');
    const actor = { id: createdUserId, roleCode: 'EMPLOYEE', fullName: 'Integration Tester', employeeCode: testEmpCode };
    const created = await ticketService.createTicket({
      payload: {
        title: 'Live MySQL ticket integration check',
        description: 'Verifies id_sequences, comments SQL filtering, and history.',
        category: 'SOFTWARE',
        priority: 'MEDIUM',
      },
      actor,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });
    createdTicketId = created.id;
    expect(created.ticketNumber).toMatch(/^TKT-\d{4}-\d{4}$/);

    // Seed an internal comment directly as a staff note and verify Employee SQL hides it
    await conn.execute(
      'INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal) VALUES (?, ?, ?, TRUE)',
      [createdTicketId, createdUserId, 'Hidden internal troubleshooting note']
    );
    await conn.execute(
      'INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal) VALUES (?, ?, ?, FALSE)',
      [createdTicketId, createdUserId, 'Visible public comment']
    );

    const empComments = await ticketService.listComments({ ticketId: createdTicketId, actor });
    expect(empComments).toHaveLength(1);
    expect(empComments[0].body).toBe('Visible public comment');

    const adminComments = await ticketService.listComments({
      ticketId: createdTicketId,
      actor: { ...actor, roleCode: 'ADMIN' },
    });
    expect(adminComments).toHaveLength(2);
  });

  it('runs real MySQL asset lifecycle and incident M:N asset linking', async () => {
    const assetService = await import('../src/services/asset.service.js');
    const incidentService = await import('../src/services/incident.service.js');
    const adminActor = { id: createdUserId, roleCode: 'ADMIN', fullName: 'Integration Admin', employeeCode: testEmpCode };

    const asset = await assetService.createAsset({
      payload: {
        assetName: 'Core Switch X',
        category: 'NETWORKING',
        brand: 'Cisco',
        model: 'C9200',
        serialNumber: 'SN-INT-SW-001',
        location: 'Server Room',
      },
      actor: adminActor,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });
    createdServiceAssetId = asset.id;
    expect(asset.assetTag).toMatch(/^AST-\d{4}-\d{4}$/);

    const assigned = await assetService.assignAsset({
      assetId: asset.id,
      userId: createdUserId,
      conditionOut: 'Good',
      actor: adminActor,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });
    expect(assigned.status).toBe('ASSIGNED');

    const inc = await incidentService.createIncident({
      payload: {
        title: 'Live switch outage integration check',
        description: 'Verifies INC ID sequence and M:N incident_assets.',
        severity: 'CRITICAL',
        affectedService: 'Core LAN',
        affectedAssetIds: [asset.id],
      },
      actor: adminActor,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });
    createdIncidentId = inc.id;
    expect(inc.incidentNumber).toMatch(/^INC-\d{4}-\d{4}$/);
    expect(inc.affectedAssets).toHaveLength(1);
    expect(inc.affectedAssets[0].id).toBe(asset.id);
  });

  it('runs real MySQL Phase 5 dashboard aggregations, activity logs, and settings queries', async () => {
    const dashboardService = await import('../src/services/dashboard.service.js');
    const activityLogService = await import('../src/services/activityLog.service.js');
    const settingsService = await import('../src/services/settings.service.js');

    const adminDash = await dashboardService.getAdminDashboard(30);
    expect(adminDash.windowDays).toBe(30);
    expect(adminDash.charts.ticketTrend).toHaveLength(30);
    expect(adminDash.kpis.tickets.total).toBeGreaterThanOrEqual(1);

    const techDash = await dashboardService.getTechnicianDashboard(createdUserId, 14);
    expect(techDash.charts.workloadTrend).toHaveLength(14);

    const empDash = await dashboardService.getEmployeeDashboard(createdUserId);
    expect(empDash.kpis.totalTickets).toBeGreaterThanOrEqual(1);

    const logs = await activityLogService.listActivityLogs({ page: 1, limit: 10 });
    expect(logs.logs.length).toBeGreaterThanOrEqual(1);

    const settings = await settingsService.listSettings();
    expect(settings.settings.length).toBeGreaterThanOrEqual(12);
  });

  it('runs real MySQL Phase 6 schema check, notifications CRUD, and attachment metadata lifecycle', async () => {
    const [colRows] = await conn.execute(
      `SELECT COLUMN_NAME, COLUMN_TYPE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket_attachments' AND COLUMN_NAME = 'storage_provider'`
    );
    expect(colRows).toHaveLength(1);
    expect(String(colRows[0].COLUMN_TYPE)).toContain("'local'");
    expect(String(colRows[0].COLUMN_TYPE)).toContain("'s3'");

    const [idxRows] = await conn.execute(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_dedup'`
    );
    expect(idxRows.length).toBeGreaterThanOrEqual(1);

    const notificationService = await import('../src/services/notification.service.js');
    const notificationRepo = await import('../src/repositories/notification.repository.js');
    const actor = { id: createdUserId, roleCode: 'EMPLOYEE' };

    const n1 = await notificationRepo.createNotification({
      userId: createdUserId,
      type: 'TICKET_ASSIGNED',
      title: 'Test Alert 1',
      message: 'First notification',
      entityType: 'TICKET',
      entityId: createdTicketId,
    });
    const n2 = await notificationRepo.createNotification({
      userId: createdUserId,
      type: 'TICKET_COMMENT',
      title: 'Test Alert 2',
      message: 'Second notification',
      entityType: 'TICKET',
      entityId: createdTicketId,
    });

    const beforeCount = await notificationService.getUnreadCount({ actor });
    expect(beforeCount.unreadCount).toBeGreaterThanOrEqual(2);

    await notificationService.markAsRead({ notificationId: n1, actor });
    const afterOne = await notificationService.getUnreadCount({ actor });
    expect(afterOne.unreadCount).toBe(beforeCount.unreadCount - 1);

    await notificationService.markAllAsRead({ actor });
    const afterAll = await notificationService.getUnreadCount({ actor });
    expect(afterAll.unreadCount).toBe(0);

    await notificationService.deleteNotification({ notificationId: n1, actor });
    await notificationService.deleteNotification({ notificationId: n2, actor });

    // Test real attachment upload/download/delete using local temp directory
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const prevDir = process.env.LOCAL_UPLOAD_DIR;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clouddesk-mysql-att-'));
    try {
      const attachmentService = await import('../src/services/attachment.service.js');
      const sampleFile = path.join(tmpDir, 'diag.txt');
      fs.writeFileSync(sampleFile, 'MySQL integration attachment content\n');
      const uploaded = await attachmentService.uploadAttachment({
        ticketId: createdTicketId,
        file: {
          path: sampleFile,
          originalname: 'diag.txt',
          mimetype: 'text/plain',
          size: fs.statSync(sampleFile).size,
        },
        actor: { id: createdUserId, roleCode: 'ADMIN', fullName: 'Integration Admin' },
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      });
      expect(uploaded.storageProvider).toBe('local');
      const dl = await attachmentService.prepareDownload({
        ticketId: createdTicketId,
        attachmentId: uploaded.id,
        actor: { id: createdUserId, roleCode: 'ADMIN' },
      });
      expect(dl.mode).toBe('stream');
      dl.stream.destroy();

      await attachmentService.deleteAttachment({
        ticketId: createdTicketId,
        attachmentId: uploaded.id,
        actor: { id: createdUserId, roleCode: 'ADMIN' },
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      });
    } finally {
      if (prevDir !== undefined) process.env.LOCAL_UPLOAD_DIR = prevDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('runs real MySQL Phase 7 tables, M365/software/directory schemas, and extended Admin dashboard', async () => {
    const [tables] = await conn.execute('SHOW TABLES');
    const names = tables.map((t) => Object.values(t)[0]);
    for (const reqTable of [
      'asset_hardware_specs',
      'asset_os_info',
      'asset_network_info',
      'asset_security_info',
      'asset_maintenance_history',
      'employee_directory_profiles',
      'directory_integrations',
      'password_reset_audit',
      'software_products',
      'software_assignments',
      'm365_license_catalog',
      'm365_license_assignments',
    ]) {
      expect(names).toContain(reqTable);
    }

    const [[dirCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM directory_integrations');
    const [[m365Count]] = await conn.execute('SELECT COUNT(*) AS cnt FROM m365_license_catalog');
    expect(Number(dirCount.cnt)).toBe(3);
    expect(Number(m365Count.cnt)).toBe(3);

    const dashboardService = await import('../src/services/dashboard.service.js');
    const dash = await dashboardService.getAdminDashboard(30);
    expect(dash.infrastructure).toBeDefined();
    expect(dash.infrastructure.charts.deviceDistribution).toBeDefined();
    expect(dash.infrastructure.charts.m365Distribution.length).toBe(3);
  });
});

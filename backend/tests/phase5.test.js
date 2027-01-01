import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {
  users: [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Admin', email: 'a@local.dev', role_id: 1, role_code: 'ADMIN', role_name: 'Administrator', is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tech', email: 't@local.dev', role_id: 2, role_code: 'TECHNICIAN', role_name: 'Technician', is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Emp', email: 'e@local.dev', role_id: 3, role_code: 'EMPLOYEE', role_name: 'Employee', is_active: 1, must_change_password: 0 },
  ],
  settings: {
    sla_hours_critical: { setting_key: 'sla_hours_critical', setting_value: '4', value_type: 'NUMBER', description: 'Critical SLA' },
    organization_name: { setting_key: 'organization_name', setting_value: 'CloudDesk', value_type: 'STRING', description: 'Org name' },
    sns_notifications_enabled: { setting_key: 'sns_notifications_enabled', setting_value: 'false', value_type: 'BOOLEAN', description: 'SNS flag' },
  },
  activityLogs: [],
};

vi.mock('../src/database/connection.js', () => ({
  getPool: vi.fn(),
  pingDatabase: vi.fn(async () => true),
  withTransaction: vi.fn(async (cb) => cb({})),
  closePool: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: { created_at: 'u.created_at' },
  findByIdWithRole: vi.fn(async (id) => state.users.find((u) => u.id === id) || null),
}));

vi.mock('../src/repositories/dashboard.repository.js', () => ({
  getAdminDashboardData: vi.fn(async ({ days }) => ({
    windowDays: days,
    kpis: { tickets: { total: 5, slaCompliancePct: 80 }, assets: { total: 3 }, incidents: { total: 1 }, users: { active: 3 } },
    charts: { ticketTrend: [], ticketsByCategory: [], ticketsByPriority: [], assetsByStatus: [], incidentsBySeverity: [], technicianWorkload: [] },
    recentActivity: [],
  })),
  getTechnicianDashboardData: vi.fn(async ({ userId, days }) => ({
    userId,
    windowDays: days,
    kpis: { totalAssigned: 2 },
    charts: { workloadTrend: [], activeByPriority: [] },
    dueSoonTickets: [],
    activeIncidents: [],
  })),
  getEmployeeDashboardData: vi.fn(async ({ userId }) => ({
    userId,
    kpis: { totalTickets: 1 },
    charts: { ticketsByStatus: [] },
    recentTickets: [],
    assignedAssets: [],
  })),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async (entry) => state.activityLogs.push(entry)),
  listActivityLogs: vi.fn(async () => ({
    rows: state.activityLogs.map((l, i) => ({
      id: i + 1,
      action: l.action,
      entityType: l.entityType,
      description: l.description,
      metadata: l.metadata || null,
      createdAt: new Date().toISOString(),
    })),
    totalItems: state.activityLogs.length,
  })),
  listFilterFacets: vi.fn(async () => ({ actions: ['SETTINGS_UPDATED'], entityTypes: ['SETTING'] })),
}));

vi.mock('../src/repositories/settings.repository.js', () => ({
  parseSettingValue: (val, type) => (type === 'NUMBER' ? Number(val) : type === 'BOOLEAN' ? val === 'true' : val),
  serializeSettingValue: (val, type) => (type === 'BOOLEAN' ? (val ? 'true' : 'false') : String(val)),
  listAllSettings: vi.fn(async () =>
    Object.values(state.settings).map((s) => ({
      key: s.setting_key,
      value: s.value_type === 'NUMBER' ? Number(s.setting_value) : s.value_type === 'BOOLEAN' ? s.setting_value === 'true' : s.setting_value,
      valueType: s.value_type,
      description: s.description,
    }))
  ),
  findSettingByKeyForUpdate: vi.fn(async (key) => state.settings[key] || null),
  updateSettingValue: vi.fn(async (key, serialized) => {
    if (state.settings[key]) state.settings[key].setting_value = serialized;
  }),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();
const tokenFor = (u) => signAccessToken({ id: u.id, roleCode: u.role_code });

beforeEach(() => {
  state.activityLogs = [];
  state.settings.sla_hours_critical.setting_value = '4';
});

describe('Phase 5 Dashboards, Activity Logs & System Settings RBAC', () => {
  it('enforces strict role isolation on /dashboard/{admin,technician,employee}', async () => {
    const admin = tokenFor(state.users[0]);
    const tech = tokenFor(state.users[1]);
    const emp = tokenFor(state.users[2]);

    expect((await request(app).get('/api/v1/dashboard/admin?days=14').set('Authorization', `Bearer ${admin}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/dashboard/admin').set('Authorization', `Bearer ${tech}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/dashboard/admin').set('Authorization', `Bearer ${emp}`)).status).toBe(403);

    expect((await request(app).get('/api/v1/dashboard/technician').set('Authorization', `Bearer ${tech}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/dashboard/technician').set('Authorization', `Bearer ${emp}`)).status).toBe(403);

    expect((await request(app).get('/api/v1/dashboard/employee').set('Authorization', `Bearer ${emp}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/dashboard/employee').set('Authorization', `Bearer ${admin}`)).status).toBe(403);

    // Rejects invalid window days
    expect((await request(app).get('/api/v1/dashboard/admin?days=999').set('Authorization', `Bearer ${admin}`)).status).toBe(400);
  });

  it('restricts /activity-logs and /settings strictly to ADMIN and audits updates', async () => {
    const admin = tokenFor(state.users[0]);
    const tech = tokenFor(state.users[1]);
    const emp = tokenFor(state.users[2]);

    expect((await request(app).get('/api/v1/activity-logs').set('Authorization', `Bearer ${tech}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/settings').set('Authorization', `Bearer ${emp}`)).status).toBe(403);

    // Invalid SLA out of range -> 400
    expect(
      (await request(app)
        .patch('/api/v1/settings')
        .set('Authorization', `Bearer ${admin}`)
        .send({ settings: [{ key: 'sla_hours_critical', value: 0 }] })).status
    ).toBe(400);

    // Unknown setting key -> 400
    expect(
      (await request(app)
        .patch('/api/v1/settings')
        .set('Authorization', `Bearer ${admin}`)
        .send({ settings: [{ key: 'arbitrary_key', value: 'hack' }] })).status
    ).toBe(400);

    // Valid update persists and writes SETTINGS_UPDATED audit log
    const updated = await request(app)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${admin}`)
      .send({ settings: [{ key: 'sla_hours_critical', value: 2 }] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.changedCount).toBe(1);
    expect(state.activityLogs.some((l) => l.action === 'SETTINGS_UPDATED')).toBe(true);

    const logsRes = await request(app).get('/api/v1/activity-logs').set('Authorization', `Bearer ${admin}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.logs).toHaveLength(1);
  });
});

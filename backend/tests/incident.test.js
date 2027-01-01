import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidIncidentTransition } from '../src/constants/incidentStates.js';

const store = {
  users: [],
  assets: [],
  incidents: [],
  incidentAssets: [],
  history: [],
  notifications: [],
  activityLogs: [],
  seq: 0,
  nextIncId: 1,
  nextHistId: 1,
};

const ROLE_MAP = {
  1: { id: 1, code: 'ADMIN', name: 'Administrator' },
  2: { id: 2, code: 'TECHNICIAN', name: 'Technician' },
  3: { id: 3, code: 'EMPLOYEE', name: 'Employee' },
};

function enrichUser(u) {
  return u ? { ...u, role_code: ROLE_MAP[u.role_id].code, role_name: ROLE_MAP[u.role_id].name } : null;
}

function hydrateIncident(i) {
  if (!i) return null;
  const rep = store.users.find((u) => u.id === i.reported_by);
  const asn = i.assigned_to ? store.users.find((u) => u.id === i.assigned_to) : null;
  const linked = store.incidentAssets
    .filter((ia) => ia.incident_id === i.id)
    .map((ia) => store.assets.find((a) => a.id === ia.asset_id));
  return {
    id: i.id,
    incidentNumber: i.incident_number,
    title: i.title,
    description: i.description,
    severity: i.severity,
    status: i.status,
    affectedService: i.affected_service,
    reporter: { id: rep.id, fullName: rep.full_name, employeeCode: rep.employee_code },
    assignee: asn ? { id: asn.id, fullName: asn.full_name, employeeCode: asn.employee_code } : null,
    investigationNotes: i.investigation_notes,
    rootCause: i.root_cause,
    resolutionDetails: i.resolution_details,
    affectedAssetCount: linked.length,
    affectedAssets: linked,
    detectedAt: i.detected_at,
    resolvedAt: i.resolved_at,
    closedAt: i.closed_at,
  };
}

vi.mock('../src/database/connection.js', () => ({
  getPool: vi.fn(),
  pingDatabase: vi.fn(async () => true),
  withTransaction: vi.fn(async (cb) => cb({})),
  closePool: vi.fn(async () => {}),
}));

vi.mock('../src/utils/idGenerator.js', () => ({
  generateBusinessId: vi.fn(async (prefix) => {
    store.seq += 1;
    return `${prefix}-2027-${String(store.seq).padStart(4, '0')}`;
  }),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async (e) => store.activityLogs.push(e)),
}));

vi.mock('../src/repositories/notification.repository.js', () => ({
  createNotification: vi.fn(async (n) => store.notifications.push(n)),
  createNotificationsForUsers: vi.fn(async (ids, p) => ids.forEach((userId) => store.notifications.push({ userId, ...p }))),
}));

vi.mock('../src/repositories/settings.repository.js', () => ({
  getSettingsMap: vi.fn(async () => ({ incident_auto_alert_severity: 'CRITICAL' })),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: { created_at: 'u.created_at' },
  findByIdWithRole: vi.fn(async (id) => enrichUser(store.users.find((u) => u.id === id))),
  listActiveAdminIds: vi.fn(async () => store.users.filter((u) => u.role_id === 1 && u.is_active).map((u) => u.id)),
}));

vi.mock('../src/repositories/asset.repository.js', () => ({
  ALLOWED_ASSET_SORT_COLUMNS: { created_at: 'a.created_at' },
  countExistingAssetIds: vi.fn(async (ids) => store.assets.filter((a) => ids.includes(a.id)).length),
}));

vi.mock('../src/repositories/incident.repository.js', () => ({
  ALLOWED_INCIDENT_SORT_COLUMNS: { detected_at: 'i.detected_at', severity: 'i.severity', status: 'i.status', created_at: 'i.created_at', incident_number: 'i.incident_number' },
  listIncidents: vi.fn(async ({ assignedTo }) => {
    let rows = [...store.incidents];
    if (assignedTo) rows = rows.filter((i) => i.assigned_to === assignedTo);
    return { rows: rows.map(hydrateIncident), totalItems: rows.length };
  }),
  findById: vi.fn(async (id) => hydrateIncident(store.incidents.find((i) => i.id === id))),
  findRawByIdForUpdate: vi.fn(async (id) => store.incidents.find((i) => i.id === id) || null),
  createIncident: vi.fn(async (data) => {
    const id = store.nextIncId++;
    store.incidents.push({
      id,
      incident_number: data.incidentNumber,
      title: data.title,
      description: data.description,
      severity: data.severity,
      status: 'OPEN',
      affected_service: data.affectedService,
      reported_by: data.reportedBy,
      assigned_to: data.assignedTo,
      investigation_notes: null,
      root_cause: null,
      resolution_details: null,
      detected_at: new Date().toISOString(),
      resolved_at: null,
      closed_at: null,
    });
    return id;
  }),
  updateIncident: vi.fn(async (id, fields) => {
    const row = store.incidents.find((i) => i.id === id);
    if (!row) return;
    if (fields.investigationNotes !== undefined) row.investigation_notes = fields.investigationNotes;
    if (fields.rootCause !== undefined) row.root_cause = fields.rootCause;
    if (fields.resolutionDetails !== undefined) row.resolution_details = fields.resolutionDetails;
    if (fields.severity !== undefined) row.severity = fields.severity;
  }),
  updateAssignment: vi.fn(async (id, assigneeId) => {
    const row = store.incidents.find((i) => i.id === id);
    if (row) row.assigned_to = assigneeId;
  }),
  updateStatus: vi.fn(async (id, opts) => {
    const row = store.incidents.find((i) => i.id === id);
    if (!row) return;
    row.status = opts.status;
    if (opts.resolutionDetails !== undefined) row.resolution_details = opts.resolutionDetails;
    if (opts.setResolvedAt) row.resolved_at = new Date().toISOString();
    if (opts.setClosedAt) row.closed_at = new Date().toISOString();
  }),
  replaceLinkedAssets: vi.fn(async (incidentId, assetIds) => {
    const prev = store.incidentAssets.filter((x) => x.incident_id === incidentId).map((x) => x.asset_id);
    const added = assetIds.filter((id) => !prev.includes(id));
    const removed = prev.filter((id) => !assetIds.includes(id));
    store.incidentAssets = [
      ...store.incidentAssets.filter((x) => x.incident_id !== incidentId),
      ...assetIds.map((asset_id) => ({ incident_id: incidentId, asset_id })),
    ];
    return { added, removed };
  }),
  addHistory: vi.fn(async (e) => store.history.push({ id: store.nextHistId++, ...e })),
  listHistory: vi.fn(async (incidentId) => store.history.filter((h) => h.incidentId === incidentId)),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();
const tokenFor = (u) => signAccessToken({ id: u.id, roleCode: ROLE_MAP[u.role_id].code });

beforeEach(() => {
  store.incidents = [];
  store.incidentAssets = [];
  store.history = [];
  store.notifications = [];
  store.activityLogs = [];
  store.seq = 0;
  store.nextIncId = 1;
  store.users = [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Admin', email: 'a@local.dev', role_id: 1, is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tech', email: 't@local.dev', role_id: 2, is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Emp', email: 'e@local.dev', role_id: 3, is_active: 1, must_change_password: 0 },
  ];
  store.assets = [
    { id: 1, assetTag: 'AST-2027-0001', assetName: 'Core Switch A', category: 'NETWORKING' },
    { id: 2, assetTag: 'AST-2027-0002', assetName: 'Backup Router B', category: 'NETWORKING' },
  ];
});

describe('Incidents state machine & RBAC', () => {
  it('validates incident state transitions', () => {
    expect(isValidIncidentTransition('OPEN', 'INVESTIGATING')).toBe(true);
    expect(isValidIncidentTransition('OPEN', 'CLOSED')).toBe(false);
    expect(isValidIncidentTransition('INVESTIGATING', 'IDENTIFIED')).toBe(true);
    expect(isValidIncidentTransition('IDENTIFIED', 'MONITORING')).toBe(true);
    expect(isValidIncidentTransition('MONITORING', 'RESOLVED')).toBe(true);
    expect(isValidIncidentTransition('RESOLVED', 'CLOSED')).toBe(true);
  });

  it('blocks EMPLOYEE with 403, notifies admins on CRITICAL, and restricts closing to ADMIN', async () => {
    const adminToken = tokenFor(store.users[0]);
    const techToken = tokenFor(store.users[1]);
    const empToken = tokenFor(store.users[2]);

    // Employee blocked globally
    expect((await request(app).get('/api/v1/incidents').set('Authorization', `Bearer ${empToken}`)).status).toBe(403);

    // Admin creates CRITICAL incident with linked asset
    const created = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Core network outage on Floor 3',
        description: 'Packet loss exceeds 80% across multiple workstations.',
        severity: 'CRITICAL',
        affectedService: 'Corporate LAN',
        assignedTo: 2,
        affectedAssetIds: [1],
      });
    expect(created.status).toBe(201);
    expect(created.body.data.incident.incidentNumber).toBe('INC-2027-0001');
    expect(created.body.data.incident.affectedAssets).toHaveLength(1);
    expect(store.notifications.some((n) => n.type === 'CRITICAL_INCIDENT')).toBe(true);

    const incId = created.body.data.incident.id;

    // Tech progresses incident through INVESTIGATING -> RESOLVED
    expect((await request(app).post(`/api/v1/incidents/${incId}/status`).set('Authorization', `Bearer ${techToken}`).send({ status: 'INVESTIGATING' })).status).toBe(200);
    // Missing resolution details -> 400
    expect((await request(app).post(`/api/v1/incidents/${incId}/status`).set('Authorization', `Bearer ${techToken}`).send({ status: 'RESOLVED' })).status).toBe(400);
    expect((await request(app).post(`/api/v1/incidents/${incId}/status`).set('Authorization', `Bearer ${techToken}`).send({ status: 'RESOLVED', resolutionDetails: 'Replaced faulty SFP transceiver and verified link.' })).status).toBe(200);

    // Tech CANNOT close incident -> 403
    expect((await request(app).post(`/api/v1/incidents/${incId}/status`).set('Authorization', `Bearer ${techToken}`).send({ status: 'CLOSED' })).status).toBe(403);

    // Admin replaces M:N assets and closes incident
    const assetsUpdated = await request(app)
      .put(`/api/v1/incidents/${incId}/assets`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assetIds: [1, 2] });
    expect(assetsUpdated.status).toBe(200);
    expect(assetsUpdated.body.data.incident.affectedAssets).toHaveLength(2);

    const closed = await request(app)
      .post(`/api/v1/incidents/${incId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CLOSED' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.incident.status).toBe('CLOSED');
  });
});

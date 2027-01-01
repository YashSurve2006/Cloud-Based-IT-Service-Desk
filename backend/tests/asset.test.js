import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = {
  users: [],
  assets: [],
  assignments: [],
  notifications: [],
  activityLogs: [],
  seq: 0,
  nextAssetId: 1,
  nextAssignId: 1,
};

const ROLE_MAP = {
  1: { id: 1, code: 'ADMIN', name: 'Administrator' },
  2: { id: 2, code: 'TECHNICIAN', name: 'Technician' },
  3: { id: 3, code: 'EMPLOYEE', name: 'Employee' },
};

function enrichUser(u) {
  if (!u) return null;
  return { ...u, role_code: ROLE_MAP[u.role_id].code, role_name: ROLE_MAP[u.role_id].name };
}

function hydrateAsset(a) {
  if (!a) return null;
  const active = store.assignments.find((x) => x.asset_id === a.id && x.returned_at === null);
  const holder = active ? store.users.find((u) => u.id === active.user_id) : null;
  return {
    id: a.id,
    assetTag: a.asset_tag,
    assetName: a.asset_name,
    category: a.category,
    brand: a.brand,
    model: a.model,
    serialNumber: a.serial_number,
    status: a.status,
    purchaseDate: a.purchase_date,
    warrantyExpiry: a.warranty_expiry,
    location: a.location,
    specifications: a.specifications,
    notes: a.notes,
    createdBy: a.created_by,
    currentAssignee: holder
      ? {
          assignmentId: active.id,
          userId: holder.id,
          employeeCode: holder.employee_code,
          fullName: holder.full_name,
          email: holder.email,
          department: holder.department,
          assignedAt: active.assigned_at,
          conditionOut: active.condition_out,
        }
      : null,
    counts: {
      assignments: store.assignments.filter((x) => x.asset_id === a.id).length,
      tickets: 0,
      incidents: 0,
    },
    createdAt: a.created_at,
    updatedAt: a.updated_at,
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
  createNotificationsForUsers: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: { created_at: 'u.created_at' },
  findByIdWithRole: vi.fn(async (id) => enrichUser(store.users.find((u) => u.id === id))),
}));

vi.mock('../src/repositories/asset.repository.js', () => ({
  ALLOWED_ASSET_SORT_COLUMNS: {
    created_at: 'a.created_at',
    asset_tag: 'a.asset_tag',
    asset_name: 'a.asset_name',
    category: 'a.category',
    status: 'a.status',
    warranty_expiry: 'a.warranty_expiry',
  },
  listAssets: vi.fn(async ({ limit, offset }) => ({
    rows: store.assets.slice(offset, offset + limit).map(hydrateAsset),
    totalItems: store.assets.length,
  })),
  listAssetsForUser: vi.fn(async (userId, { includeHistory }) =>
    store.assignments
      .filter((x) => x.user_id === userId && (includeHistory || x.returned_at === null))
      .map((x) => ({
        assignmentId: x.id,
        assignedAt: x.assigned_at,
        returnedAt: x.returned_at,
        asset: hydrateAsset(store.assets.find((a) => a.id === x.asset_id)),
      }))
  ),
  findById: vi.fn(async (id) => hydrateAsset(store.assets.find((a) => a.id === id))),
  findRawByIdForUpdate: vi.fn(async (id) => store.assets.find((a) => a.id === id) || null),
  findActiveAssignmentForUpdate: vi.fn(
    async (assetId) => store.assignments.find((x) => x.asset_id === assetId && x.returned_at === null) || null
  ),
  countExistingAssetIds: vi.fn(async (ids) => store.assets.filter((a) => ids.includes(a.id)).length),
  createAsset: vi.fn(async (data) => {
    const id = store.nextAssetId++;
    const now = new Date().toISOString();
    store.assets.push({
      id,
      asset_tag: data.assetTag,
      asset_name: data.assetName,
      category: data.category,
      brand: data.brand,
      model: data.model,
      serial_number: data.serialNumber,
      status: 'AVAILABLE',
      purchase_date: data.purchaseDate,
      warranty_expiry: data.warrantyExpiry,
      location: data.location,
      specifications: data.specifications,
      notes: data.notes,
      created_by: data.createdBy,
      created_at: now,
      updated_at: now,
    });
    return id;
  }),
  updateAsset: vi.fn(async (id, fields) => {
    const a = store.assets.find((x) => x.id === id);
    if (a && fields.status) a.status = fields.status;
    if (a && fields.location !== undefined) a.location = fields.location;
  }),
  updateAssetStatus: vi.fn(async (id, status) => {
    const a = store.assets.find((x) => x.id === id);
    if (a) a.status = status;
  }),
  createAssignment: vi.fn(async (data) => {
    const id = store.nextAssignId++;
    store.assignments.push({
      id,
      asset_id: data.assetId,
      user_id: data.userId,
      assigned_by: data.assignedBy,
      assigned_at: new Date().toISOString(),
      returned_at: null,
      condition_out: data.conditionOut,
      condition_in: null,
      notes: data.notes,
    });
    return id;
  }),
  closeAssignment: vi.fn(async (id, { conditionIn }) => {
    const row = store.assignments.find((x) => x.id === id);
    if (row) {
      row.returned_at = new Date().toISOString();
      row.condition_in = conditionIn;
    }
  }),
  listAssignmentsByAsset: vi.fn(async (assetId) =>
    store.assignments.filter((x) => x.asset_id === assetId).map((x) => ({
      id: x.id,
      assetId: x.asset_id,
      isActive: x.returned_at === null,
    }))
  ),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();

function tokenFor(u) {
  return signAccessToken({ id: u.id, roleCode: ROLE_MAP[u.role_id].code });
}

beforeEach(() => {
  store.assets = [];
  store.assignments = [];
  store.notifications = [];
  store.activityLogs = [];
  store.seq = 0;
  store.nextAssetId = 1;
  store.nextAssignId = 1;
  store.users = [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Admin', email: 'a@local.dev', role_id: 1, department: 'IT', is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tech', email: 't@local.dev', role_id: 2, department: 'IT', is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Emp1', email: 'e1@local.dev', role_id: 3, department: 'Ops', is_active: 1, must_change_password: 0 },
    { id: 4, employee_code: 'EMP-0002', full_name: 'Emp2', email: 'e2@local.dev', role_id: 3, department: 'HR', is_active: 1, must_change_password: 0 },
  ];
});

describe('IT Assets API & RBAC', () => {
  it('enforces create/assign/return lifecycle, blocks double assignment, and isolates Employee reads', async () => {
    const adminToken = tokenFor(store.users[0]);
    const techToken = tokenFor(store.users[1]);
    const emp1Token = tokenFor(store.users[2]);
    const emp2Token = tokenFor(store.users[3]);

    // Employee blocked from directory and create
    expect((await request(app).get('/api/v1/assets').set('Authorization', `Bearer ${emp1Token}`)).status).toBe(403);
    expect(
      (await request(app).post('/api/v1/assets').set('Authorization', `Bearer ${techToken}`).send({
        assetName: 'Laptop', category: 'LAPTOP', brand: 'Dell', model: '5540', serialNumber: 'SN-1',
      })).status
    ).toBe(403);

    // Admin creates asset -> AST-2027-0001
    const created = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assetName: 'Dell Latitude 5540', category: 'LAPTOP', brand: 'Dell', model: '5540', serialNumber: 'DL-5540-001' });
    expect(created.status).toBe(201);
    expect(created.body.data.asset.assetTag).toBe('AST-2027-0001');
    const assetId = created.body.data.asset.id;

    // Technician can browse directory read-only
    expect((await request(app).get('/api/v1/assets').set('Authorization', `Bearer ${techToken}`)).status).toBe(200);

    // Admin assigns to Emp1
    const assigned = await request(app)
      .post(`/api/v1/assets/${assetId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 3, conditionOut: 'New in box' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.asset.status).toBe('ASSIGNED');

    // Double assign fails with 409
    const doubleAssign = await request(app)
      .post(`/api/v1/assets/${assetId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 4 });
    expect(doubleAssign.status).toBe(409);

    // Direct status override to AVAILABLE while assigned fails with 409
    const override = await request(app)
      .patch(`/api/v1/assets/${assetId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'AVAILABLE' });
    expect(override.status).toBe(409);

    // Emp1 sees own asset via /assets/my and /assets/:id; Emp2 blocked (403)
    expect((await request(app).get('/api/v1/assets/my').set('Authorization', `Bearer ${emp1Token}`)).body.data.assignments).toHaveLength(1);
    expect((await request(app).get(`/api/v1/assets/${assetId}`).set('Authorization', `Bearer ${emp1Token}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/assets/${assetId}`).set('Authorization', `Bearer ${emp2Token}`)).status).toBe(403);

    // Return asset -> AVAILABLE
    const returned = await request(app)
      .post(`/api/v1/assets/${assetId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nextStatus: 'AVAILABLE', conditionIn: 'Clean' });
    expect(returned.status).toBe(200);
    expect(returned.body.data.asset.status).toBe('AVAILABLE');
    expect(returned.body.data.asset.currentAssignee).toBeNull();
  });
});

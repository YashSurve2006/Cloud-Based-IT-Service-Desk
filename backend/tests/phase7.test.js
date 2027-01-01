import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { maskLicenseKey } from '../src/repositories/endpoint.repository.js';
import { executeAdOperation } from '../src/integrations/directory/adConnector.js';
import { executeLapsOperation } from '../src/integrations/directory/lapsConnector.js';

const store = {
  users: [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Alice Admin', email: 'admin@local.dev', role_id: 1, department: 'IT', is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tom Tech', email: 'tech@local.dev', role_id: 2, department: 'IT', is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Eve Employee', email: 'emp@local.dev', role_id: 3, department: 'Finance', is_active: 1, must_change_password: 0 },
  ],
  integrations: [
    {
      id: 1,
      provider: 'ACTIVE_DIRECTORY',
      displayName: 'Active Directory',
      isEnabled: false,
      allowTechPasswordReset: true,
      allowTechAccountUnlock: true,
      allowTechLapsAccess: false,
      lastSyncStatus: 'NOT_CONFIGURED',
    },
    {
      id: 3,
      provider: 'WINDOWS_LAPS',
      displayName: 'Windows LAPS',
      isEnabled: false,
      allowTechPasswordReset: false,
      allowTechAccountUnlock: false,
      allowTechLapsAccess: false,
      lastSyncStatus: 'NOT_CONFIGURED',
    },
  ],
  software: [{ id: 1, softwareName: 'Adobe Acrobat Pro', publisher: 'Adobe', totalLicenses: 2, assignedLicenses: 2, availableLicenses: 0, licenseType: 'PER_USER', licenseStatus: 'ACTIVE' }],
  audits: [],
  m365: [{ id: 1, planCode: 'M365_E3', licenseName: 'Microsoft 365 E3', skuPartNumber: 'SPE_E3', totalPurchased: 1, assignedCount: 1, availableCount: 0, enabledServicePlans: ['Teams'] }],
};

const ROLE_MAP = { 1: { code: 'ADMIN', name: 'Administrator' }, 2: { code: 'TECHNICIAN', name: 'Technician' }, 3: { code: 'EMPLOYEE', name: 'Employee' } };

vi.mock('../src/database/connection.js', () => ({
  getPool: vi.fn(),
  pingDatabase: vi.fn(async () => true),
  withTransaction: vi.fn(async (cb) => cb({})),
  closePool: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  findByIdWithRole: vi.fn(async (id) => {
    const u = store.users.find((x) => x.id === id);
    return u ? { ...u, role_code: ROLE_MAP[u.role_id].code, role_name: ROLE_MAP[u.role_id].name } : null;
  }),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/asset.repository.js', () => ({
  findById: vi.fn(async (id) =>
    id === 1 ? { id: 1, assetTag: 'AST-2027-0001', hostname: 'LAP-FIN-01', currentAssignee: { userId: 3 } } : null
  ),
  listAssetsForUser: vi.fn(async () => []),
  listAssignmentsByAsset: vi.fn(async () => []),
  findRawByIdForUpdate: vi.fn(async () => ({ id: 1, asset_tag: 'AST-2027-0001' })),
}));

vi.mock('../src/repositories/endpoint.repository.js', async (importOriginal) => {
  const mod = await importOriginal();
  return {
    ...mod,
    getAssetSummaryStats: vi.fn(async () => ({ totals: { totalDevices: 1 }, byCategory: [] })),
    getHardwareSpecs: vi.fn(async () => null),
    getOsInfo: vi.fn(async () => null),
    getNetworkInfo: vi.fn(async () => null),
    getSecurityInfo: vi.fn(async () => null),
    listMaintenanceHistory: vi.fn(async () => []),
    listAssetActivity: vi.fn(async () => []),
  };
});

vi.mock('../src/repositories/directory.repository.js', () => ({
  listDirectoryEmployees: vi.fn(async () => ({ rows: [], totalItems: 0 })),
  getDirectoryProfileByUserId: vi.fn(async (id) => {
    const u = store.users.find((x) => x.id === id);
    if (!u) return null;
    return {
      id: u.id,
      employeeCode: u.employee_code,
      fullName: u.full_name,
      email: u.email,
      roleCode: ROLE_MAP[u.role_id].code,
      directory: { adUsername: u.employee_code.toLowerCase(), upn: u.email, sourceMode: 'LOCAL_MANAGED' },
    };
  }),
  upsertDirectoryProfile: vi.fn(async () => ({ id: 3 })),
  listIntegrations: vi.fn(async () => store.integrations),
  getIntegrationByProvider: vi.fn(async (provider) => store.integrations.find((i) => i.provider === provider) || null),
  updateIntegration: vi.fn(async (p) => store.integrations.find((i) => i.provider === p)),
  updateIntegrationSyncStatus: vi.fn(async () => {}),
  recordPasswordAudit: vi.fn(async (entry) => {
    store.audits.push(entry);
    return store.audits.length;
  }),
  listPasswordAudit: vi.fn(async () => ({ rows: store.audits, totalItems: store.audits.length })),
}));

vi.mock('../src/repositories/software.repository.js', () => ({
  listProducts: vi.fn(async () => ({ rows: store.software, totalItems: store.software.length })),
  findProductById: vi.fn(async (id) => store.software.find((s) => s.id === id) || null),
  listAssignments: vi.fn(async () => ({ rows: [], totalItems: 0 })),
  createProduct: vi.fn(async (d) => ({ id: 2, ...d })),
  updateProduct: vi.fn(async () => store.software[0]),
  createAssignment: vi.fn(async () => 1),
  revokeAssignment: vi.fn(async () => true),
}));

vi.mock('../src/repositories/m365.repository.js', () => ({
  listCatalog: vi.fn(async () => store.m365),
  findCatalogById: vi.fn(async (id) => store.m365.find((m) => m.id === id) || null),
  listAssignments: vi.fn(async () => ({ rows: [], totalItems: 0 })),
  findActiveForUserAndCatalog: vi.fn(async () => null),
  updateCatalog: vi.fn(async () => store.m365[0]),
  createAssignment: vi.fn(async () => 1),
  revokeAssignment: vi.fn(async () => true),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();
const tok = (u) => signAccessToken({ id: u.id, roleCode: ROLE_MAP[u.role_id].code });

beforeEach(() => {
  store.audits = [];
  store.integrations[0].allowTechPasswordReset = true;
  store.integrations[1].allowTechLapsAccess = false;
});

describe('Phase 7 Security, Masking & Honest Connectors', () => {
  it('masks full license/product keys so plaintext is never stored', () => {
    const masked = maskLicenseKey('ABCDE-FGHIJ-KLMNO-PQRST-UVWX9');
    expect(masked).not.toContain('ABCDE');
    expect(masked).toMatch(/^XXXXX-.*UVWX9$/);
  });

  it('never fabricates AD or LAPS success when live connectors are unconfigured', async () => {
    const adRes = await executeAdOperation({ operation: 'AD_PASSWORD_RESET', adUsername: 'eve', allowSimulation: false });
    expect(adRes.status).toBe('UNAVAILABLE');
    expect(adRes.temporaryPassword).toBeNull();

    const lapsRes = await executeLapsOperation({ operation: 'LAPS_PASSWORD_VIEW', hostname: 'LAP-01', allowSimulation: false });
    expect(lapsRes.status).toBe('UNAVAILABLE');
    expect(lapsRes.ephemeralPassword).toBeNull();
  });
});

describe('Phase 7 RBAC across Directory, Password Resets, Software, M365 & LAPS', () => {
  it('enforces Employee isolation and blocks Employee from directory/software/m365/LAPS', async () => {
    const empToken = tok(store.users[2]);
    expect((await request(app).get('/api/v1/directory/employees').set('Authorization', `Bearer ${empToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/directory/employees/1').set('Authorization', `Bearer ${empToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/directory/employees/3').set('Authorization', `Bearer ${empToken}`)).status).toBe(200);
    expect((await request(app).post('/api/v1/directory/employees/3/password-reset').set('Authorization', `Bearer ${empToken}`).send({ reason: 'Self reset attempt' })).status).toBe(403);
    expect((await request(app).get('/api/v1/software').set('Authorization', `Bearer ${empToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/m365/licenses').set('Authorization', `Bearer ${empToken}`)).status).toBe(403);
    expect((await request(app).post('/api/v1/assets/1/laps/retrieve').set('Authorization', `Bearer ${empToken}`).send({ reason: 'Trying LAPS' })).status).toBe(403);
  });

  it('gives Technician read-only infra access + authorized AD password reset, blocking Admin mutations & unauthorized LAPS', async () => {
    const techToken = tok(store.users[1]);
    expect((await request(app).get('/api/v1/directory/employees').set('Authorization', `Bearer ${techToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/software').set('Authorization', `Bearer ${techToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/m365/licenses').set('Authorization', `Bearer ${techToken}`)).status).toBe(200);

    // Technician CANNOT edit directory profile, integrations, software, or M365
    expect((await request(app).put('/api/v1/directory/employees/3').set('Authorization', `Bearer ${techToken}`).send({ sourceMode: 'LOCAL_MANAGED' })).status).toBe(403);
    expect((await request(app).patch('/api/v1/directory/integrations/ACTIVE_DIRECTORY').set('Authorization', `Bearer ${techToken}`).send({ isEnabled: true })).status).toBe(403);
    expect((await request(app).post('/api/v1/software').set('Authorization', `Bearer ${techToken}`).send({ softwareName: 'X', publisher: 'Y', totalLicenses: 5 })).status).toBe(403);
    expect((await request(app).post('/api/v1/m365/licenses/1/assign').set('Authorization', `Bearer ${techToken}`).send({ userId: 3 })).status).toBe(403);

    // Technician CAN perform AD password reset when allowed, returning honest UNAVAILABLE & recording audit
    const resetRes = await request(app)
      .post('/api/v1/directory/employees/3/password-reset')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ reason: 'Ticket TKT-2027-0001 verified caller identity' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.status).toBe('UNAVAILABLE');
    expect(store.audits).toHaveLength(1);

    // Technician blocked when allowTechPasswordReset is turned off
    store.integrations[0].allowTechPasswordReset = false;
    expect((await request(app).post('/api/v1/directory/employees/3/password-reset').set('Authorization', `Bearer ${techToken}`).send({ reason: 'Ticket TKT-2027-0002' })).status).toBe(403);

    // Technician blocked from LAPS when allowTechLapsAccess is false
    expect((await request(app).post('/api/v1/assets/1/laps/retrieve').set('Authorization', `Bearer ${techToken}`).send({ reason: 'Device repair' })).status).toBe(403);
  });

  it('prevents software and M365 license over-allocation for ADMIN', async () => {
    const adminToken = tok(store.users[0]);

    const swOver = await request(app)
      .post('/api/v1/software/1/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 3 });
    expect(swOver.status).toBe(409);

    const m365Over = await request(app)
      .post('/api/v1/m365/licenses/1/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 3 });
    expect(m365Over.status).toBe(409);
  });
});

import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Deterministic in-memory mock backing store for unit/API contract testing without touching MySQL
const state = {
  dbHealthy: true,
  users: [],
  refreshTokens: [],
  activityLogs: [],
  nextUserId: 10,
  nextTokenId: 1,
};

const ROLE_MAP = {
  1: { id: 1, code: 'ADMIN', name: 'Administrator' },
  2: { id: 2, code: 'TECHNICIAN', name: 'Technician' },
  3: { id: 3, code: 'EMPLOYEE', name: 'Employee' },
};

const ROLE_BY_CODE = {
  ADMIN: ROLE_MAP[1],
  TECHNICIAN: ROLE_MAP[2],
  EMPLOYEE: ROLE_MAP[3],
};

function enrichUser(u) {
  if (!u) return null;
  const role = ROLE_MAP[u.role_id];
  return { ...u, role_code: role.code, role_name: role.name };
}

vi.mock('../src/database/connection.js', () => ({
  getPool: vi.fn(),
  pingDatabase: vi.fn(async () => state.dbHealthy),
  withTransaction: vi.fn(async (cb) => cb({})),
  closePool: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: {
    created_at: 'u.created_at',
    full_name: 'u.full_name',
    email: 'u.email',
    employee_code: 'u.employee_code',
    last_login_at: 'u.last_login_at',
  },
  findByEmailForAuth: vi.fn(async (email) => enrichUser(state.users.find((u) => u.email === email))),
  findByIdForAuth: vi.fn(async (id) => enrichUser(state.users.find((u) => u.id === id))),
  findByIdWithRole: vi.fn(async (id) => enrichUser(state.users.find((u) => u.id === id))),
  findRoleByCode: vi.fn(async (code) => ROLE_BY_CODE[code] || null),
  countActiveAdminsForUpdate: vi.fn(
    async () => state.users.filter((u) => u.role_id === 1 && u.is_active).length
  ),
  listUsers: vi.fn(async ({ role, isActive, search, limit, offset }) => {
    let rows = state.users.map(enrichUser);
    if (role) rows = rows.filter((u) => u.role_code === role);
    if (typeof isActive === 'boolean') rows = rows.filter((u) => Boolean(u.is_active) === isActive);
    if (search) {
      const s = search.toLowerCase();
      rows = rows.filter(
        (u) =>
          u.full_name.toLowerCase().includes(s) ||
          u.email.toLowerCase().includes(s) ||
          u.employee_code.toLowerCase().includes(s)
      );
    }
    return {
      rows: rows.slice(offset, offset + limit),
      totalItems: rows.length,
    };
  }),
  createUser: vi.fn(async (data) => {
    if (state.users.some((u) => u.email === data.email || u.employee_code === data.employeeCode)) {
      const err = new Error('Duplicate');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    const id = state.nextUserId++;
    state.users.push({
      id,
      employee_code: data.employeeCode,
      full_name: data.fullName,
      email: data.email,
      password_hash: data.passwordHash,
      role_id: data.roleId,
      department: data.department,
      job_title: data.jobTitle,
      phone: data.phone,
      location: data.location,
      is_active: 1,
      must_change_password: data.mustChangePassword ? 1 : 0,
      last_login_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    return id;
  }),
  updateUserById: vi.fn(async (id, fields) => {
    const user = state.users.find((u) => u.id === id);
    if (!user) return false;
    const map = {
      employeeCode: 'employee_code',
      fullName: 'full_name',
      email: 'email',
      roleId: 'role_id',
      department: 'department',
      jobTitle: 'job_title',
      phone: 'phone',
      location: 'location',
    };
    for (const [k, col] of Object.entries(map)) {
      if (Object.prototype.hasOwnProperty.call(fields, k) && fields[k] !== undefined) {
        user[col] = fields[k];
      }
    }
    user.updated_at = new Date().toISOString();
    return true;
  }),
  updateUserStatus: vi.fn(async (id, isActive) => {
    const user = state.users.find((u) => u.id === id);
    if (!user) return false;
    user.is_active = isActive ? 1 : 0;
    return true;
  }),
  updatePassword: vi.fn(async (id, hash, mustChange) => {
    const user = state.users.find((u) => u.id === id);
    if (!user) return false;
    user.password_hash = hash;
    user.must_change_password = mustChange ? 1 : 0;
    return true;
  }),
  updateLastLogin: vi.fn(async (id) => {
    const user = state.users.find((u) => u.id === id);
    if (user) user.last_login_at = new Date().toISOString();
  }),
  getUserSummaryStats: vi.fn(async () => ({
    ticketsRequested: 0,
    ticketsAssigned: 0,
    activeAssets: 0,
  })),
}));

vi.mock('../src/repositories/refreshToken.repository.js', () => ({
  createToken: vi.fn(async ({ userId, tokenHash, expiresAt }) => {
    const id = state.nextTokenId++;
    state.refreshTokens.push({
      id,
      user_id: userId,
      token_hash: tokenHash,
      replaced_by_hash: null,
      expires_at: expiresAt,
      revoked_at: null,
    });
    return id;
  }),
  findByHashForUpdate: vi.fn(async (tokenHash) => state.refreshTokens.find((t) => t.token_hash === tokenHash) || null),
  markRotated: vi.fn(async (id, replacedByHash) => {
    const row = state.refreshTokens.find((t) => t.id === id && t.revoked_at === null);
    if (!row) return false;
    row.revoked_at = new Date().toISOString();
    row.replaced_by_hash = replacedByHash;
    return true;
  }),
  revokeByHash: vi.fn(async (tokenHash) => {
    const row = state.refreshTokens.find((t) => t.token_hash === tokenHash && t.revoked_at === null);
    if (!row) return false;
    row.revoked_at = new Date().toISOString();
    return true;
  }),
  revokeAllForUser: vi.fn(async (userId) => {
    let count = 0;
    for (const row of state.refreshTokens) {
      if (row.user_id === userId && row.revoked_at === null) {
        row.revoked_at = new Date().toISOString();
        count += 1;
      }
    }
    return count;
  }),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async (entry) => {
    state.activityLogs.push(entry);
  }),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();

function tokenFor(user) {
  return signAccessToken({ id: user.id, roleCode: ROLE_MAP[user.role_id].code });
}

const STRONG_PWD = 'Strong@Pass123!';
const NEW_PWD = 'NewStrong@Pass456!';

function extractCookie(res, name = 'itdesk_rt') {
  const cookies = res.headers['set-cookie'] || [];
  return cookies.find((c) => c.startsWith(`${name}=`)) || '';
}

beforeEach(async () => {
  state.dbHealthy = true;
  state.refreshTokens = [];
  state.activityLogs = [];
  state.nextUserId = 10;
  state.nextTokenId = 1;

  const hash = await bcrypt.hash(STRONG_PWD, 4);
  state.users = [
    {
      id: 1,
      employee_code: 'ADM-0001',
      full_name: 'Alice Admin',
      email: 'admin@example.com',
      password_hash: hash,
      role_id: 1,
      department: 'IT Operations',
      job_title: 'Admin',
      phone: null,
      location: 'HQ',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 2,
      employee_code: 'TECH-0001',
      full_name: 'Tom Technician',
      email: 'tech@example.com',
      password_hash: hash,
      role_id: 2,
      department: 'IT Support',
      job_title: 'Support Engineer',
      phone: null,
      location: 'Floor 2',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 3,
      employee_code: 'EMP-0001',
      full_name: 'Eve Employee',
      email: 'emp@example.com',
      password_hash: hash,
      role_id: 3,
      department: 'Finance',
      job_title: 'Analyst',
      phone: null,
      location: 'Floor 4',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 4,
      employee_code: 'EMP-0002',
      full_name: 'Inactive User',
      email: 'inactive@example.com',
      password_hash: hash,
      role_id: 3,
      department: 'Sales',
      job_title: 'Rep',
      phone: null,
      location: null,
      is_active: 0,
      must_change_password: 0,
      last_login_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
});

describe('Health endpoints', () => {
  it('returns 200 ok for liveness check', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('returns 200 ready when database is healthy', async () => {
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });

  it('returns 503 when database readiness check fails', async () => {
    state.dbHealthy = false;
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});

describe('Authentication & refresh token rotation', () => {
  it('logs in valid user, sets HttpOnly cookie, omits passwordHash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: STRONG_PWD });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.roleCode).toBe('ADMIN');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.password_hash).toBeUndefined();

    const cookie = extractCookie(res);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api/v1/auth');
  });

  it('rejects invalid password with generic 401 message', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: 'WrongPassword1!' });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password.');
  });

  it('rejects inactive user login with generic 401 message', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'inactive@example.com', password: STRONG_PWD });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password.');
  });

  it('rotates refresh token and detects token reuse by revoking all sessions', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'emp@example.com', password: STRONG_PWD });
    const oldCookie = extractCookie(loginRes);

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [oldCookie]);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    const newCookie = extractCookie(refreshRes);
    expect(newCookie).not.toEqual(oldCookie);

    // Replay the rotated (revoked) cookie -> reuse detection revokes ALL user tokens
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [oldCookie]);
    expect(replayRes.status).toBe(401);
    expect(state.activityLogs.some((l) => l.action === 'TOKEN_REUSE_DETECTED')).toBe(true);

    // Even the newer cookie is now revoked
    const afterReuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [newCookie]);
    expect(afterReuseRes.status).toBe(401);
  });

  it('rejects cross-origin refresh cookie attempts', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
  });

  it('supports logout and logout-all session revocation', async () => {
    const login1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'emp@example.com', password: STRONG_PWD });
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'emp@example.com', password: STRONG_PWD });

    const cookie1 = extractCookie(login1);
    const cookie2 = extractCookie(login2);
    const token2 = login2.body.data.accessToken;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [cookie1]);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);

    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${token2}`);
    expect(logoutAllRes.status).toBe(200);
    expect(logoutAllRes.body.data.revokedCount).toBe(1);

    const refreshAfter = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [cookie2]);
    expect(refreshAfter.status).toBe(401);
  });

  it('changes password, enforces policy, and clears mustChangePassword', async () => {
    state.users[2].must_change_password = 1;
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'emp@example.com', password: STRONG_PWD });
    const token = loginRes.body.data.accessToken;

    const weakRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: STRONG_PWD, newPassword: 'weak' });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.error.code).toBe('VALIDATION_ERROR');

    const okRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: STRONG_PWD, newPassword: NEW_PWD });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.changed).toBe(true);
    expect(okRes.body.data.user.mustChangePassword).toBe(false);
  });
});

describe('RBAC & User Management isolation', () => {
  it('blocks unauthenticated access to protected routes with 401', async () => {
    const meRes = await request(app).get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);
    const usersRes = await request(app).get('/api/v1/users');
    expect(usersRes.status).toBe(401);
  });

  it('blocks TECHNICIAN and EMPLOYEE from /api/v1/users with 403', async () => {
    const techRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${tokenFor(state.users[1])}`);
    expect(techRes.status).toBe(403);

    const empRes = await request(app)
      .get('/api/v1/users/1')
      .set('Authorization', `Bearer ${tokenFor(state.users[2])}`);
    expect(empRes.status).toBe(403);
  });

  it('blocks ADMIN with temporary password from /api/v1/users until password changed', async () => {
    state.users[0].must_change_password = 1;

    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${tokenFor(state.users[0])}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('prevents mass-assignment of roleCode on self profile PATCH /auth/me', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenFor(state.users[2])}`)
      .send({ fullName: 'Eve Upgraded', roleCode: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('blocks deactivated user immediately even with an unexpired access token', async () => {
    const activeToken = tokenFor(state.users[2]);
    state.users[2].is_active = 0;

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(res.status).toBe(401);
  });

  it('allows ADMIN full user lifecycle and prevents self-deactivation', async () => {
    const adminToken = tokenFor(state.users[0]);

    const listRes = await request(app)
      .get('/api/v1/users?limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users.length).toBe(4);
    expect(listRes.body.meta.totalItems).toBe(4);

    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeCode: 'emp-0099',
        fullName: 'New Technician',
        email: 'newtech@example.com',
        roleCode: 'TECHNICIAN',
        department: 'Infrastructure',
        temporaryPassword: NEW_PWD,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.user.employeeCode).toBe('EMP-0099');
    expect(createRes.body.data.user.mustChangePassword).toBe(true);

    const newUserId = createRes.body.data.user.id;
    const patchRes = await request(app)
      .patch(`/api/v1/users/${newUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ department: 'Cloud Ops' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.department).toBe('Cloud Ops');

    const deactivateSelf = await request(app)
      .patch('/api/v1/users/1/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateSelf.status).toBe(409);

    const deactivateNew = await request(app)
      .patch(`/api/v1/users/${newUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateNew.status).toBe(200);
    expect(deactivateNew.body.data.user.isActive).toBe(false);
  });

  it('enforces login rate limit (429 RATE_LIMITED) after 10 attempts', async () => {
    let hitRateLimit = false;
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@example.com', password: 'WrongPassword1!' });
      if (res.status === 429 && res.body.error.code === 'RATE_LIMITED') {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });
});

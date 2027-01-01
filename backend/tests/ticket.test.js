import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidTicketTransition } from '../src/constants/ticketStates.js';

const store = {
  users: [],
  tickets: [],
  comments: [],
  history: [],
  notifications: [],
  activityLogs: [],
  settings: {
    sla_hours_critical: 4,
    sla_hours_high: 12,
    sla_hours_medium: 48,
    sla_hours_low: 96,
    ticket_reopen_window_days: 7,
    allow_technician_self_assign: true,
  },
  seq: 0,
  nextTicketId: 1,
  nextCommentId: 1,
  nextHistoryId: 1,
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

function hydrateTicket(t, includeInternalCounts) {
  if (!t) return null;
  const req = store.users.find((u) => u.id === t.requester_id);
  const asn = t.assigned_to ? store.users.find((u) => u.id === t.assigned_to) : null;
  const commentCount = store.comments.filter(
    (c) => c.ticket_id === t.id && (includeInternalCounts || !c.is_internal)
  ).length;
  return {
    id: t.id,
    ticketNumber: t.ticket_number,
    title: t.title,
    description: t.description,
    category: t.category,
    priority: t.priority,
    status: t.status,
    requester: { id: req.id, employeeCode: req.employee_code, fullName: req.full_name, email: req.email, department: req.department },
    assignee: asn ? { id: asn.id, employeeCode: asn.employee_code, fullName: asn.full_name, email: asn.email } : null,
    asset: null,
    resolutionNotes: t.resolution_notes,
    reopenedCount: t.reopened_count,
    dueAt: t.due_at ? new Date(t.due_at).toISOString() : null,
    isOverdue: false,
    firstRespondedAt: t.first_responded_at,
    resolvedAt: t.resolved_at,
    closedAt: t.closed_at,
    commentCount,
    attachmentCount: 0,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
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

vi.mock('../src/repositories/settings.repository.js', () => ({
  getSettingsMap: vi.fn(async () => ({ ...store.settings })),
}));

vi.mock('../src/repositories/notification.repository.js', () => ({
  createNotification: vi.fn(async (n) => store.notifications.push(n)),
  createNotificationsForUsers: vi.fn(async (ids, payload) => {
    for (const userId of ids) store.notifications.push({ userId, ...payload });
  }),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async (entry) => store.activityLogs.push(entry)),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: { created_at: 'u.created_at' },
  findByIdWithRole: vi.fn(async (id) => enrichUser(store.users.find((u) => u.id === id))),
  listActiveAdminIds: vi.fn(async () => store.users.filter((u) => u.role_id === 1 && u.is_active).map((u) => u.id)),
  listActiveTechniciansWithWorkload: vi.fn(async () =>
    store.users
      .filter((u) => u.is_active && (u.role_id === 1 || u.role_id === 2))
      .map((u) => ({
        id: u.id,
        employeeCode: u.employee_code,
        fullName: u.full_name,
        email: u.email,
        roleCode: ROLE_MAP[u.role_id].code,
        department: u.department,
        activeTicketCount: store.tickets.filter(
          (t) => t.assigned_to === u.id && ['ASSIGNED', 'IN_PROGRESS', 'REOPENED'].includes(t.status)
        ).length,
      }))
  ),
}));

vi.mock('../src/repositories/ticket.repository.js', () => ({
  ALLOWED_TICKET_SORT_COLUMNS: {
    created_at: 't.created_at',
    priority: 't.priority',
    status: 't.status',
    due_at: 't.due_at',
    updated_at: 't.updated_at',
    ticket_number: 't.ticket_number',
  },
  listTickets: vi.fn(async ({ includeInternalCounts, requesterId, assignedTo, unassignedOnly, status, limit, offset }) => {
    let rows = [...store.tickets];
    if (requesterId) rows = rows.filter((t) => t.requester_id === requesterId);
    if (assignedTo) rows = rows.filter((t) => t.assigned_to === assignedTo);
    if (unassignedOnly) rows = rows.filter((t) => t.assigned_to === null);
    if (status) rows = rows.filter((t) => t.status === status);
    return {
      rows: rows.slice(offset, offset + limit).map((t) => hydrateTicket(t, includeInternalCounts)),
      totalItems: rows.length,
    };
  }),
  findById: vi.fn(async (id, { includeInternalCounts }) =>
    hydrateTicket(store.tickets.find((t) => t.id === id), includeInternalCounts)
  ),
  findRawByIdForUpdate: vi.fn(async (id) => store.tickets.find((t) => t.id === id) || null),
  assetExists: vi.fn(async () => false),
  assetIsActivelyAssignedToUser: vi.fn(async () => false),
  createTicket: vi.fn(async (data) => {
    const id = store.nextTicketId++;
    const now = new Date().toISOString();
    store.tickets.push({
      id,
      ticket_number: data.ticketNumber,
      title: data.title,
      description: data.description,
      category: data.category,
      priority: data.priority,
      status: 'OPEN',
      requester_id: data.requesterId,
      assigned_to: null,
      asset_id: data.assetId,
      resolution_notes: null,
      reopened_count: 0,
      due_at: data.dueAt,
      first_responded_at: null,
      resolved_at: null,
      closed_at: null,
      created_at: now,
      updated_at: now,
    });
    return id;
  }),
  updateTicketFields: vi.fn(async (id, fields) => {
    const t = store.tickets.find((x) => x.id === id);
    if (!t) return false;
    if (fields.title !== undefined) t.title = fields.title;
    if (fields.description !== undefined) t.description = fields.description;
    if (fields.category !== undefined) t.category = fields.category;
    if (fields.priority !== undefined) t.priority = fields.priority;
    if (fields.dueAt !== undefined) t.due_at = fields.dueAt;
    return true;
  }),
  updateAssignment: vi.fn(async (id, { assignedTo, status }) => {
    const t = store.tickets.find((x) => x.id === id);
    if (!t) return false;
    t.assigned_to = assignedTo;
    t.status = status;
    return true;
  }),
  updateStatus: vi.fn(async (id, opts) => {
    const t = store.tickets.find((x) => x.id === id);
    if (!t) return false;
    t.status = opts.status;
    if (opts.resolutionNotes !== undefined) t.resolution_notes = opts.resolutionNotes;
    if (opts.assignedTo !== undefined) t.assigned_to = opts.assignedTo;
    if (opts.setFirstResponded && !t.first_responded_at) t.first_responded_at = new Date().toISOString();
    if (opts.setResolvedAt) t.resolved_at = new Date().toISOString();
    if (opts.setClosedAt) t.closed_at = new Date().toISOString();
    if (opts.clearResolvedClosed) {
      t.resolved_at = null;
      t.closed_at = null;
    }
    if (opts.incrementReopened) t.reopened_count += 1;
    return true;
  }),
  touchFirstResponded: vi.fn(async (id) => {
    const t = store.tickets.find((x) => x.id === id);
    if (t && !t.first_responded_at) t.first_responded_at = new Date().toISOString();
  }),
  listComments: vi.fn(async (ticketId, { includeInternal }) =>
    store.comments
      .filter((c) => c.ticket_id === ticketId && (includeInternal || !c.is_internal))
      .map((c) => {
        const author = store.users.find((u) => u.id === c.author_id);
        return {
          id: c.id,
          ticketId: c.ticket_id,
          author: { id: author.id, employeeCode: author.employee_code, fullName: author.full_name, roleCode: ROLE_MAP[author.role_id].code },
          body: c.body,
          isInternal: c.is_internal,
          createdAt: c.created_at,
          updatedAt: c.created_at,
        };
      })
  ),
  addComment: vi.fn(async ({ ticketId, authorId, body, isInternal }) => {
    const id = store.nextCommentId++;
    const now = new Date().toISOString();
    store.comments.push({ id, ticket_id: ticketId, author_id: authorId, body, is_internal: isInternal, created_at: now });
    const author = store.users.find((u) => u.id === authorId);
    return {
      id,
      ticketId,
      author: { id: author.id, employeeCode: author.employee_code, fullName: author.full_name, roleCode: ROLE_MAP[author.role_id].code },
      body,
      isInternal,
      createdAt: now,
      updatedAt: now,
    };
  }),
  addHistory: vi.fn(async (entry) => {
    store.history.push({ id: store.nextHistoryId++, created_at: new Date().toISOString(), ...entry });
  }),
  listHistory: vi.fn(async (ticketId, { includeInternal }) =>
    store.history
      .filter((h) => h.ticketId === ticketId && (includeInternal || h.action !== 'INTERNAL_NOTE_ADDED'))
      .map((h) => {
        const actor = store.users.find((u) => u.id === h.actorId);
        return {
          id: h.id,
          ticketId: h.ticketId,
          actor: { id: actor.id, employeeCode: actor.employee_code, fullName: actor.full_name, roleCode: ROLE_MAP[actor.role_id].code },
          action: h.action,
          fieldName: h.fieldName || null,
          oldValue: h.oldValue || null,
          newValue: h.newValue || null,
          note: h.note || null,
          createdAt: h.created_at,
        };
      })
  ),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();

function tokenFor(user) {
  return signAccessToken({ id: user.id, roleCode: ROLE_MAP[user.role_id].code });
}

beforeEach(() => {
  store.tickets = [];
  store.comments = [];
  store.history = [];
  store.notifications = [];
  store.activityLogs = [];
  store.seq = 0;
  store.nextTicketId = 1;
  store.nextCommentId = 1;
  store.nextHistoryId = 1;
  store.settings.allow_technician_self_assign = true;
  store.users = [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Alice Admin', email: 'admin@local.dev', role_id: 1, department: 'IT', is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tom Tech', email: 'tech@local.dev', role_id: 2, department: 'IT Support', is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Eve Employee', email: 'emp1@local.dev', role_id: 3, department: 'Finance', is_active: 1, must_change_password: 0 },
    { id: 4, employee_code: 'EMP-0002', full_name: 'Sam Employee', email: 'emp2@local.dev', role_id: 3, department: 'HR', is_active: 1, must_change_password: 0 },
  ];
});

describe('Ticket state machine rules', () => {
  it('permits documented transitions and blocks illegal jumps', () => {
    expect(isValidTicketTransition('OPEN', 'ASSIGNED')).toBe(true);
    expect(isValidTicketTransition('OPEN', 'RESOLVED')).toBe(false);
    expect(isValidTicketTransition('ASSIGNED', 'IN_PROGRESS')).toBe(true);
    expect(isValidTicketTransition('IN_PROGRESS', 'RESOLVED')).toBe(true);
    expect(isValidTicketTransition('RESOLVED', 'CLOSED')).toBe(true);
    expect(isValidTicketTransition('RESOLVED', 'REOPENED')).toBe(true);
    expect(isValidTicketTransition('CLOSED', 'REOPENED')).toBe(true);
    expect(isValidTicketTransition('CLOSED', 'IN_PROGRESS')).toBe(false);
  });
});

describe('Tickets API, lifecycle, RBAC & internal-note isolation', () => {
  it('runs complete ticket lifecycle end-to-end with mandatory resolution & reopen reasons', async () => {
    const adminToken = tokenFor(store.users[0]);
    const techToken = tokenFor(store.users[1]);
    const empToken = tokenFor(store.users[2]);

    // Technician cannot create tickets per RBAC matrix
    const techCreate = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ title: 'Tech attempt', description: 'Should be blocked by RBAC.', category: 'SOFTWARE', priority: 'LOW' });
    expect(techCreate.status).toBe(403);

    // Employee creates ticket -> TKT-2027-0001
    const created = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'VPN disconnects every 10 minutes',
        description: 'Corporate VPN drops connection on home Wi-Fi consistently.',
        category: 'NETWORK',
        priority: 'HIGH',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.ticket.ticketNumber).toBe('TKT-2027-0001');
    expect(created.body.data.ticket.status).toBe('OPEN');
    expect(created.body.data.ticket.dueAt).toBeTruthy();

    const ticketId = created.body.data.ticket.id;

    // Illegal jump OPEN -> RESOLVED must fail
    const badJump = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', resolutionNotes: 'Trying to skip steps.' });
    expect(badJump.status).toBe(409);

    // Admin assigns technician -> ASSIGNED
    const assigned = await request(app)
      .post(`/api/v1/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assigneeId: 2, note: 'Please check VPN profile.' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.ticket.status).toBe('ASSIGNED');
    expect(assigned.body.data.ticket.assignee.id).toBe(2);

    // Tech starts work -> IN_PROGRESS
    const started = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(started.status).toBe(200);
    expect(started.body.data.ticket.status).toBe('IN_PROGRESS');
    expect(started.body.data.ticket.firstRespondedAt).toBeTruthy();

    // Resolving without notes fails validation
    const missingNotes = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'RESOLVED' });
    expect(missingNotes.status).toBe(400);

    // Tech resolves with notes -> RESOLVED
    const resolved = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'RESOLVED', resolutionNotes: 'Reinstalled VPN client and refreshed MFA certificate.' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.ticket.status).toBe('RESOLVED');
    expect(resolved.body.data.ticket.resolvedAt).toBeTruthy();

    // Employee reopens without reason -> 400
    const badReopen = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'REOPENED' });
    expect(badReopen.status).toBe(400);

    // Employee reopens with reason -> REOPENED
    const reopened = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'REOPENED', reason: 'Issue returned after restarting laptop.' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.ticket.status).toBe('REOPENED');
    expect(reopened.body.data.ticket.reopenedCount).toBe(1);

    // Admin closes after resolving again
    await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'IN_PROGRESS' });
    await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'RESOLVED', resolutionNotes: 'Updated Wi-Fi driver and verified 30 min uptime.' });
    const closed = await request(app)
      .post(`/api/v1/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'CLOSED' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.ticket.status).toBe('CLOSED');
    expect(closed.body.data.ticket.closedAt).toBeTruthy();
  });

  it('prevents Employee IDOR and strictly hides internal notes in comments and history', async () => {
    const adminToken = tokenFor(store.users[0]);
    const techToken = tokenFor(store.users[1]);
    const emp1Token = tokenFor(store.users[2]);
    const emp2Token = tokenFor(store.users[3]);

    const created = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        title: 'Outlook keeps asking for password',
        description: 'Credentials prompt reappears repeatedly after restart.',
        category: 'EMAIL',
        priority: 'MEDIUM',
      });
    const ticketId = created.body.data.ticket.id;

    // Assign to tech
    await request(app)
      .post(`/api/v1/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assigneeId: 2 });

    // Employee 2 cannot read or comment on Employee 1's ticket
    const idorRead = await request(app)
      .get(`/api/v1/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${emp2Token}`);
    expect(idorRead.status).toBe(403);

    const idorComment = await request(app)
      .post(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${emp2Token}`)
      .send({ body: 'Snooping' });
    expect(idorComment.status).toBe(403);

    // Employee 1 cannot create internal notes
    const empInternal = await request(app)
      .post(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({ body: 'Trying internal', isInternal: true });
    expect(empInternal.status).toBe(403);

    // Tech adds 1 internal note + 1 public reply
    const notifBefore = store.notifications.length;
    await request(app)
      .post(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ body: 'SECRET internal AD lockout finding', isInternal: true });
    // Internal note MUST NOT notify employee requester
    expect(store.notifications.length).toBe(notifBefore);

    await request(app)
      .post(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ body: 'Please clear Credential Manager cache and test again.', isInternal: false });

    // Employee 1 sees ONLY public reply in comments and NO INTERNAL_NOTE_ADDED in history
    const empComments = await request(app)
      .get(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(empComments.body.data.comments).toHaveLength(1);
    expect(empComments.body.data.comments[0].isInternal).toBe(false);

    const empHistory = await request(app)
      .get(`/api/v1/tickets/${ticketId}/history`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(empHistory.body.data.history.some((h) => h.action === 'INTERNAL_NOTE_ADDED')).toBe(false);

    // Tech sees BOTH comments and internal history action
    const techComments = await request(app)
      .get(`/api/v1/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(techComments.body.data.comments).toHaveLength(2);
  });

  it('supports technician queue self-assign and enforces /users/technicians RBAC', async () => {
    const empToken = tokenFor(store.users[2]);
    const techToken = tokenFor(store.users[1]);
    const adminToken = tokenFor(store.users[0]);

    const empTechList = await request(app)
      .get('/api/v1/users/technicians')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empTechList.status).toBe(403);

    const adminTechList = await request(app)
      .get('/api/v1/users/technicians')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminTechList.status).toBe(200);
    expect(adminTechList.body.data.technicians.length).toBeGreaterThanOrEqual(2);

    const created = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Printer on Floor 4 jammed',
        description: 'Paper tray jam error persists even after clearing tray.',
        category: 'PRINTER_PERIPHERAL',
        priority: 'LOW',
      });
    const ticketId = created.body.data.ticket.id;

    // Queue list shows OPEN ticket
    const queue = await request(app)
      .get('/api/v1/tickets?scope=queue')
      .set('Authorization', `Bearer ${techToken}`);
    expect(queue.status).toBe(200);
    expect(queue.body.data.tickets).toHaveLength(1);

    // Tech claims ticket
    const claimed = await request(app)
      .post(`/api/v1/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ assigneeId: 2 });
    expect(claimed.status).toBe(200);
    expect(claimed.body.data.ticket.status).toBe('ASSIGNED');

    // When disabled by setting, queue returns 403
    store.settings.allow_technician_self_assign = false;
    const disabledQueue = await request(app)
      .get('/api/v1/tickets?scope=queue')
      .set('Authorization', `Bearer ${techToken}`);
    expect(disabledQueue.status).toBe(403);
  });
});

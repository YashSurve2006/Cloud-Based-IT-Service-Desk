import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __clearSnsDedupCacheForTests,
  publishNotificationEvent,
} from '../src/integrations/sns.service.js';

const store = {
  users: [],
  notifications: [],
  tickets: [],
  settings: {
    sns_notifications_enabled: true,
    sla_hours_critical: 4,
    sla_hours_high: 12,
    sla_hours_medium: 48,
    sla_hours_low: 96,
    ticket_reopen_window_days: 7,
    allow_technician_self_assign: true,
  },
  nextNotifId: 1,
  nextTicketId: 1,
  seq: 0,
};

const ROLE_MAP = {
  1: { id: 1, code: 'ADMIN', name: 'Administrator' },
  2: { id: 2, code: 'TECHNICIAN', name: 'Technician' },
  3: { id: 3, code: 'EMPLOYEE', name: 'Employee' },
};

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

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  ALLOWED_USER_SORT_COLUMNS: { created_at: 'u.created_at' },
  findByIdWithRole: vi.fn(async (id) => {
    const u = store.users.find((x) => x.id === id);
    return u ? { ...u, role_code: ROLE_MAP[u.role_id].code, role_name: ROLE_MAP[u.role_id].name } : null;
  }),
  listActiveAdminIds: vi.fn(async () => store.users.filter((u) => u.role_id === 1 && u.is_active).map((u) => u.id)),
}));

vi.mock('../src/repositories/notification.repository.js', () => ({
  createNotification: vi.fn(async ({ userId, type, title, message, entityType = null, entityId = null, snsMessageId = null }) => {
    const id = store.nextNotifId++;
    store.notifications.push({
      id,
      user_id: userId,
      type,
      title,
      message,
      entity_type: entityType,
      entity_id: entityId,
      is_read: false,
      read_at: null,
      sns_message_id: snsMessageId,
      created_at: new Date().toISOString(),
    });
    return id;
  }),
  createNotificationsForUsers: vi.fn(async (userIds, payload) => {
    const ids = [];
    for (const userId of [...new Set(userIds)]) {
      const id = store.nextNotifId++;
      store.notifications.push({
        id,
        user_id: userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        entity_type: payload.entityType || null,
        entity_id: payload.entityId || null,
        is_read: false,
        read_at: null,
        sns_message_id: null,
        created_at: new Date().toISOString(),
      });
      ids.push(id);
    }
    return ids;
  }),
  attachSnsMessageId: vi.fn(async (ids, snsMessageId) => {
    for (const n of store.notifications) {
      if (ids.includes(n.id)) n.sns_message_id = snsMessageId;
    }
  }),
  listForUser: vi.fn(async ({ userId, isRead, limit, offset }) => {
    let rows = store.notifications.filter((n) => n.user_id === userId);
    if (typeof isRead === 'boolean') rows = rows.filter((n) => n.is_read === isRead);
    rows.sort((a, b) => b.id - a.id);
    return {
      rows: rows.slice(offset, offset + limit).map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        message: r.message,
        entityType: r.entity_type,
        entityId: r.entity_id,
        isRead: r.is_read,
        readAt: r.read_at,
        snsDelivered: Boolean(r.sns_message_id),
        createdAt: r.created_at,
      })),
      totalItems: rows.length,
    };
  }),
  countUnread: vi.fn(async (userId) => store.notifications.filter((n) => n.user_id === userId && !n.is_read).length),
  markRead: vi.fn(async (id, userId) => {
    const n = store.notifications.find((x) => x.id === id && x.user_id === userId);
    if (!n) return false;
    n.is_read = true;
    n.read_at = new Date().toISOString();
    return true;
  }),
  markAllRead: vi.fn(async (userId) => {
    let count = 0;
    for (const n of store.notifications) {
      if (n.user_id === userId && !n.is_read) {
        n.is_read = true;
        n.read_at = new Date().toISOString();
        count += 1;
      }
    }
    return count;
  }),
  deleteForUser: vi.fn(async (id, userId) => {
    const idx = store.notifications.findIndex((x) => x.id === id && x.user_id === userId);
    if (idx === -1) return false;
    store.notifications.splice(idx, 1);
    return true;
  }),
  existsForUserEntityType: vi.fn(async () => false),
  findSlaAlertCandidatesForStaff: vi.fn(async () => []),
}));

vi.mock('../src/repositories/ticket.repository.js', () => ({
  ALLOWED_TICKET_SORT_COLUMNS: { created_at: 't.created_at' },
  findRawByIdForUpdate: vi.fn(async (id) => store.tickets.find((t) => t.id === id) || null),
  findById: vi.fn(async (id) => {
    const t = store.tickets.find((x) => x.id === id);
    if (!t) return null;
    const req = store.users.find((u) => u.id === t.requester_id);
    const asn = t.assigned_to ? store.users.find((u) => u.id === t.assigned_to) : null;
    return {
      id: t.id,
      ticketNumber: t.ticket_number,
      title: t.title,
      description: t.description,
      category: t.category,
      priority: t.priority,
      status: t.status,
      requester: { id: req.id, fullName: req.full_name, email: req.email, employeeCode: req.employee_code },
      assignee: asn ? { id: asn.id, fullName: asn.full_name, email: asn.email, employeeCode: asn.employee_code } : null,
      attachmentCount: 0,
      commentCount: 0,
      reopenedCount: 0,
    };
  }),
  createTicket: vi.fn(async (data) => {
    const id = store.nextTicketId++;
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
      due_at: data.dueAt,
    });
    return id;
  }),
  assetExists: vi.fn(async () => false),
  assetIsActivelyAssignedToUser: vi.fn(async () => false),
  addComment: vi.fn(async ({ ticketId, authorId, body, isInternal }) => ({
    id: 1,
    ticketId,
    author: { id: authorId, fullName: 'Tom Tech', roleCode: 'TECHNICIAN' },
    body,
    isInternal,
    createdAt: new Date().toISOString(),
  })),
  touchFirstResponded: vi.fn(async () => {}),
  addHistory: vi.fn(async () => {}),
  updateStatus: vi.fn(async (id, opts) => {
    const t = store.tickets.find((x) => x.id === id);
    if (t) t.status = opts.status;
  }),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();

function tokenFor(user) {
  return signAccessToken({ id: user.id, roleCode: ROLE_MAP[user.role_id].code });
}

beforeEach(() => {
  store.notifications = [];
  store.tickets = [];
  store.nextNotifId = 1;
  store.nextTicketId = 1;
  store.seq = 0;
  store.settings.sns_notifications_enabled = true;
  __clearSnsDedupCacheForTests();
  store.users = [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Alice Admin', email: 'admin@local.dev', role_id: 1, is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tom Tech', email: 'tech@local.dev', role_id: 2, is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Eve Employee', email: 'emp1@local.dev', role_id: 3, is_active: 1, must_change_password: 0 },
    { id: 4, employee_code: 'EMP-0002', full_name: 'Sam Employee', email: 'emp2@local.dev', role_id: 3, is_active: 1, must_change_password: 0 },
  ];
});

describe('Notifications Inbox API & ownership RBAC', () => {
  it('requires authentication on all notification endpoints', async () => {
    expect((await request(app).get('/api/v1/notifications')).status).toBe(401);
    expect((await request(app).get('/api/v1/notifications/unread-count')).status).toBe(401);
    expect((await request(app).patch('/api/v1/notifications/1/read')).status).toBe(401);
    expect((await request(app).patch('/api/v1/notifications/read-all')).status).toBe(401);
    expect((await request(app).delete('/api/v1/notifications/1')).status).toBe(401);
  });

  it('lists only own notifications, filters by isRead, and enforces IDOR protection on read/delete', async () => {
    const emp1Token = tokenFor(store.users[2]);
    const emp2Token = tokenFor(store.users[3]);

    store.notifications.push(
      { id: 1, user_id: 3, type: 'TICKET_ASSIGNED', title: 'Assigned', message: 'Your ticket was assigned.', entity_type: 'TICKET', entity_id: 10, is_read: false, read_at: null, sns_message_id: null, created_at: new Date().toISOString() },
      { id: 2, user_id: 3, type: 'TICKET_RESOLVED', title: 'Resolved', message: 'Your ticket was resolved.', entity_type: 'TICKET', entity_id: 10, is_read: true, read_at: new Date().toISOString(), sns_message_id: 'sns-123', created_at: new Date().toISOString() },
      { id: 3, user_id: 4, type: 'ASSET_ASSIGNED', title: 'Laptop Assigned', message: 'MacBook assigned.', entity_type: 'ASSET', entity_id: 5, is_read: false, read_at: null, sns_message_id: null, created_at: new Date().toISOString() }
    );

    const emp1All = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${emp1Token}`);
    expect(emp1All.status).toBe(200);
    expect(emp1All.body.data.notifications).toHaveLength(2);
    expect(emp1All.body.meta.unreadCount).toBe(1);
    expect(emp1All.body.data.notifications.find((n) => n.id === 2).snsDelivered).toBe(true);
    expect(emp1All.body.data.notifications.find((n) => n.id === 1).snsDelivered).toBe(false);

    const emp1Unread = await request(app).get('/api/v1/notifications?isRead=false').set('Authorization', `Bearer ${emp1Token}`);
    expect(emp1Unread.body.data.notifications).toHaveLength(1);
    expect(emp1Unread.body.data.notifications[0].id).toBe(1);

    const countRes = await request(app).get('/api/v1/notifications/unread-count').set('Authorization', `Bearer ${emp1Token}`);
    expect(countRes.status).toBe(200);
    expect(countRes.body.data.unreadCount).toBe(1);

    // IDOR: Employee 2 cannot mark read or delete Employee 1's notification
    expect((await request(app).patch('/api/v1/notifications/1/read').set('Authorization', `Bearer ${emp2Token}`)).status).toBe(404);
    expect((await request(app).delete('/api/v1/notifications/1').set('Authorization', `Bearer ${emp2Token}`)).status).toBe(404);

    // Owner marks read
    const readRes = await request(app).patch('/api/v1/notifications/1/read').set('Authorization', `Bearer ${emp1Token}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.unreadCount).toBe(0);

    // Owner deletes
    const delRes = await request(app).delete('/api/v1/notifications/2').set('Authorization', `Bearer ${emp1Token}`);
    expect(delRes.status).toBe(200);
    expect(store.notifications.find((n) => n.id === 2)).toBeUndefined();
    // Employee 2's notification untouched
    expect(store.notifications.find((n) => n.id === 3)).toBeDefined();
  });

  it('marks only authenticated user notifications read on PATCH /read-all', async () => {
    const emp1Token = tokenFor(store.users[2]);
    store.notifications.push(
      { id: 1, user_id: 3, type: 'TICKET_CREATED', title: 'A', message: 'A', is_read: false, created_at: new Date().toISOString() },
      { id: 2, user_id: 3, type: 'TICKET_COMMENT', title: 'B', message: 'B', is_read: false, created_at: new Date().toISOString() },
      { id: 3, user_id: 4, type: 'TICKET_CREATED', title: 'C', message: 'C', is_read: false, created_at: new Date().toISOString() }
    );

    const res = await request(app).patch('/api/v1/notifications/read-all').set('Authorization', `Bearer ${emp1Token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.updatedCount).toBe(2);
    expect(res.body.data.unreadCount).toBe(0);
    expect(store.notifications.find((n) => n.id === 3).is_read).toBe(false);
  });

  it('triggers TICKET_REOPENED and never notifies employees about internal notes', async () => {
    const techToken = tokenFor(store.users[1]);
    const empToken = tokenFor(store.users[2]);

    store.tickets.push({
      id: 1,
      ticket_number: 'TKT-2027-0001',
      title: 'Email client crash',
      description: 'Crashes on opening PDF attachments.',
      category: 'EMAIL',
      priority: 'MEDIUM',
      status: 'RESOLVED',
      requester_id: 3,
      assigned_to: 2,
    });

    // Internal note -> zero employee notifications
    await request(app)
      .post('/api/v1/tickets/1/comments')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ body: 'Internal escalation notes only', isInternal: true });
    expect(store.notifications.filter((n) => n.user_id === 3)).toHaveLength(0);

    // Public reply -> notifies employee requester
    await request(app)
      .post('/api/v1/tickets/1/comments')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ body: 'Please test after restarting.', isInternal: false });
    expect(store.notifications.filter((n) => n.user_id === 3 && n.type === 'TICKET_COMMENT')).toHaveLength(1);

    // Employee reopens -> notifies assigned tech with TICKET_REOPENED
    const reopen = await request(app)
      .post('/api/v1/tickets/1/status')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'REOPENED', reason: 'Still crashing after reboot.' });
    expect(reopen.status).toBe(200);
    expect(store.notifications.some((n) => n.user_id === 2 && n.type === 'TICKET_REOPENED')).toBe(true);
  });
});

describe('Amazon SNS provider abstraction & graceful failure handling', () => {
  it('returns SNS_DISABLED when feature flag or setting is false', async () => {
    const byEnv = await publishNotificationEvent(
      { eventType: 'TICKET_CREATED', subject: 'Test', message: 'Body', entityType: 'TICKET', entityId: 1 },
      { enabled: false, settingEnabled: true }
    );
    expect(byEnv).toEqual({ published: false, reason: 'SNS_DISABLED', messageId: null });

    const bySetting = await publishNotificationEvent(
      { eventType: 'TICKET_CREATED', subject: 'Test', message: 'Body', entityType: 'TICKET', entityId: 1 },
      { enabled: true, settingEnabled: false }
    );
    expect(bySetting).toEqual({ published: false, reason: 'SNS_DISABLED', messageId: null });
  });

  it('excludes non-email minor events and handles missing topic ARN safely', async () => {
    const excluded = await publishNotificationEvent(
      { eventType: 'TICKET_COMMENT', subject: 'Minor', message: 'Body', entityType: 'TICKET', entityId: 1 },
      { enabled: true, settingEnabled: true, topicArn: 'arn:aws:sns:us-east-1:123:topic' }
    );
    expect(excluded.reason).toBe('EVENT_EXCLUDED');

    const missingArn = await publishNotificationEvent(
      { eventType: 'TICKET_CREATED', subject: 'Test', message: 'Body', entityType: 'TICKET', entityId: 1 },
      { enabled: true, settingEnabled: true, topicArn: '' }
    );
    expect(missingArn.reason).toBe('MISSING_TOPIC_ARN');
  });

  it('publishes once with mock client, suppresses duplicate retries, and handles SNS failures gracefully', async () => {
    const mockClient = {
      send: vi.fn().mockResolvedValueOnce({ MessageId: 'sns-msg-001' }),
    };

    const first = await publishNotificationEvent(
      {
        eventType: 'CRITICAL_INCIDENT',
        subject: 'Core DB Down',
        message: 'Critical outage',
        entityType: 'INCIDENT',
        entityId: 9,
        isCritical: true,
      },
      {
        enabled: true,
        settingEnabled: true,
        criticalTopicArn: 'arn:aws:sns:us-east-1:123:critical',
        client: mockClient,
      }
    );
    expect(first).toEqual({ published: true, reason: 'PUBLISHED', messageId: 'sns-msg-001' });

    const duplicate = await publishNotificationEvent(
      {
        eventType: 'CRITICAL_INCIDENT',
        subject: 'Core DB Down',
        message: 'Critical outage',
        entityType: 'INCIDENT',
        entityId: 9,
        isCritical: true,
      },
      {
        enabled: true,
        settingEnabled: true,
        criticalTopicArn: 'arn:aws:sns:us-east-1:123:critical',
        client: mockClient,
      }
    );
    expect(duplicate.reason).toBe('DUPLICATE_SUPPRESSED');
    expect(mockClient.send).toHaveBeenCalledTimes(1);

    const failingClient = {
      send: vi.fn().mockRejectedValueOnce(new Error('CredentialsProviderError: missing creds')),
    };
    const failed = await publishNotificationEvent(
      {
        eventType: 'TICKET_ASSIGNED',
        subject: 'Assigned',
        message: 'Ticket assigned',
        entityType: 'TICKET',
        entityId: 42,
      },
      {
        enabled: true,
        settingEnabled: true,
        topicArn: 'arn:aws:sns:us-east-1:123:general',
        client: failingClient,
      }
    );
    expect(failed).toEqual({ published: false, reason: 'PUBLISH_FAILED', messageId: null });
  });
});

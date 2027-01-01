import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageProvider } from '../src/integrations/storage/localStorage.provider.js';
import { S3StorageProvider } from '../src/integrations/storage/s3Storage.provider.js';
import { resolveSafeLocalPath, verifyFileMagicAndHash } from '../src/utils/fileSecurity.js';

const testUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clouddesk-attachments-test-'));
const localProvider = new LocalStorageProvider(testUploadDir);

const store = {
  users: [],
  tickets: [],
  attachments: [],
  nextAttachmentId: 1,
  failNextInsert: false,
  settings: {
    max_attachment_size_mb: 10,
    max_attachments_per_ticket: 10,
  },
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

vi.mock('../src/integrations/storage/storageFactory.js', () => ({
  resolveLocalUploadBaseDir: () => testUploadDir,
  getActiveStorageProvider: () => localProvider,
  getProviderByName: () => localProvider,
}));

vi.mock('../src/repositories/settings.repository.js', () => ({
  getSettingsMap: vi.fn(async () => ({ ...store.settings })),
}));

vi.mock('../src/repositories/activityLog.repository.js', () => ({
  recordActivity: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/user.repository.js', () => ({
  findByIdWithRole: vi.fn(async (id) => {
    const u = store.users.find((x) => x.id === id);
    return u ? { ...u, role_code: ROLE_MAP[u.role_id].code, role_name: ROLE_MAP[u.role_id].name } : null;
  }),
}));

vi.mock('../src/repositories/ticket.repository.js', () => ({
  findRawByIdForUpdate: vi.fn(async (id) => store.tickets.find((t) => t.id === id) || null),
  addHistory: vi.fn(async () => {}),
}));

vi.mock('../src/repositories/attachment.repository.js', () => ({
  listByTicketId: vi.fn(async (ticketId) =>
    store.attachments
      .filter((a) => a.ticket_id === ticketId)
      .map((a) => ({
        id: a.id,
        ticketId: a.ticket_id,
        storageProvider: a.storage_provider,
        originalName: a.original_name,
        mimeType: a.mime_type,
        fileSizeBytes: a.file_size_bytes,
        sha256Checksum: a.sha256_checksum,
        uploadedBy: { id: a.uploaded_by, fullName: 'User', roleCode: 'EMPLOYEE' },
        createdAt: a.created_at,
      }))
  ),
  countByTicketId: vi.fn(async (ticketId) => store.attachments.filter((a) => a.ticket_id === ticketId).length),
  findByIdForTicket: vi.fn(async (attachmentId, ticketId) =>
    store.attachments.find((a) => a.id === attachmentId && a.ticket_id === ticketId) || null
  ),
  createAttachment: vi.fn(async (data) => {
    if (store.failNextInsert) {
      store.failNextInsert = false;
      throw new Error('Simulated DB insert failure');
    }
    const id = store.nextAttachmentId++;
    const row = {
      id,
      ticket_id: data.ticketId,
      uploaded_by: data.uploadedBy,
      storage_provider: data.storageProvider,
      s3_bucket: data.bucket,
      s3_key: data.storageKey,
      original_name: data.originalName,
      mime_type: data.mimeType,
      file_size_bytes: data.fileSizeBytes,
      sha256_checksum: data.sha256Checksum,
      created_at: new Date().toISOString(),
    };
    store.attachments.push(row);
    return {
      id,
      ticketId: data.ticketId,
      storageProvider: data.storageProvider,
      originalName: data.originalName,
      mimeType: data.mimeType,
      fileSizeBytes: data.fileSizeBytes,
      sha256Checksum: data.sha256Checksum,
      uploadedBy: { id: data.uploadedBy, fullName: 'User', roleCode: 'EMPLOYEE' },
      createdAt: row.created_at,
    };
  }),
  deleteByIdForTicket: vi.fn(async (attachmentId, ticketId) => {
    const idx = store.attachments.findIndex((a) => a.id === attachmentId && a.ticket_id === ticketId);
    if (idx === -1) return false;
    store.attachments.splice(idx, 1);
    return true;
  }),
}));

const { createApp } = await import('../src/app.js');
const { signAccessToken } = await import('../src/utils/tokens.js');
const app = createApp();

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_TXT = Buffer.from('Router diagnostic log: link up\n');

function tokenFor(user) {
  return signAccessToken({ id: user.id, roleCode: ROLE_MAP[user.role_id].code });
}

beforeEach(() => {
  store.attachments = [];
  store.nextAttachmentId = 1;
  store.failNextInsert = false;
  store.settings.max_attachment_size_mb = 10;
  store.settings.max_attachments_per_ticket = 10;
  store.users = [
    { id: 1, employee_code: 'ADM-0001', full_name: 'Alice Admin', role_id: 1, is_active: 1, must_change_password: 0 },
    { id: 2, employee_code: 'TECH-0001', full_name: 'Tom Tech', role_id: 2, is_active: 1, must_change_password: 0 },
    { id: 3, employee_code: 'EMP-0001', full_name: 'Eve Employee', role_id: 3, is_active: 1, must_change_password: 0 },
    { id: 4, employee_code: 'EMP-0002', full_name: 'Sam Employee', role_id: 3, is_active: 1, must_change_password: 0 },
    { id: 5, employee_code: 'TECH-0002', full_name: 'Other Tech', role_id: 2, is_active: 1, must_change_password: 0 },
  ];
  store.tickets = [
    { id: 1, ticket_number: 'TKT-2027-0001', status: 'OPEN', requester_id: 3, assigned_to: 2 },
    { id: 2, ticket_number: 'TKT-2027-0002', status: 'CLOSED', requester_id: 3, assigned_to: 2 },
  ];
});

afterAll(() => {
  fs.rmSync(testUploadDir, { recursive: true, force: true });
});

describe('Storage providers & file security utilities', () => {
  it('blocks path traversal attempts in LocalStorageProvider', async () => {
    expect(() => resolveSafeLocalPath(testUploadDir, '../../etc/passwd')).toThrow(/traversal/i);
    await expect(localProvider.createDownload({ storageKey: '../secret.env' })).rejects.toThrow(/traversal/i);
  });

  it('verifies magic bytes and rejects spoofed or binary text files', async () => {
    const tmpPdf = path.join(testUploadDir, 'fake.pdf');
    fs.writeFileSync(tmpPdf, 'not actually a pdf');
    const badPdf = await verifyFileMagicAndHash(tmpPdf, '.pdf');
    expect(badPdf.valid).toBe(false);
    expect(badPdf.reason).toBe('SIGNATURE_MISMATCH');

    const tmpBin = path.join(testUploadDir, 'fake.txt');
    fs.writeFileSync(tmpBin, Buffer.from([0x4d, 0x5a, 0x00, 0x01]));
    const badTxt = await verifyFileMagicAndHash(tmpBin, '.txt');
    expect(badTxt.valid).toBe(false);

    fs.unlinkSync(tmpPdf);
    fs.unlinkSync(tmpBin);
  });

  it('handles missing S3 bucket and S3 SDK failures safely', async () => {
    const unconfigured = new S3StorageProvider({ region: 'us-east-1', bucket: '' });
    await expect(unconfigured.ensureReady()).rejects.toThrow(/AWS_S3_BUCKET/i);

    const failingClient = {
      send: vi.fn().mockRejectedValueOnce(new Error('AccessDenied')),
    };
    const configured = new S3StorageProvider({
      region: 'us-east-1',
      bucket: 'private-bucket',
      client: failingClient,
    });
    const tmpFile = path.join(testUploadDir, 's3-temp.txt');
    fs.writeFileSync(tmpFile, VALID_TXT);
    await expect(
      configured.putFromTempFile({
        tempFilePath: tmpFile,
        storageKey: 'tickets/1/test.txt',
        mimeType: 'text/plain',
        sha256: 'abc',
      })
    ).rejects.toThrow('AccessDenied');
    // Temp file cleaned up even when S3 fails
    expect(fs.existsSync(tmpFile)).toBe(false);
  });
});

describe('Ticket Attachments API, validation, RBAC & orphan cleanup', () => {
  it('uploads, lists, downloads with safe headers, and deletes valid PDF/PNG/TXT files', async () => {
    const emp1Token = tokenFor(store.users[2]);

    const up = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', VALID_PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    expect(up.body.data.attachment.storageProvider).toBe('local');
    expect(up.body.data.attachment.originalName).toBe('report.pdf');
    expect(up.body.data.attachment.sha256Checksum).toMatch(/^[a-f0-9]{64}$/);
    const attId = up.body.data.attachment.id;

    // Upload PNG too
    const upPng = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', VALID_PNG, { filename: 'screenshot.png', contentType: 'image/png' });
    expect(upPng.status).toBe(201);

    const list = await request(app)
      .get('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.attachments).toHaveLength(2);

    const dl = await request(app)
      .get(`/api/v1/tickets/1/attachments/${attId}/download`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(dl.status).toBe(200);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(dl.headers['content-disposition']).toBe('attachment; filename="report.pdf"');
    expect(dl.headers['cache-control']).toBe('private, no-store');

    const storedKey = store.attachments[0].s3_key;
    const storedPath = resolveSafeLocalPath(testUploadDir, storedKey);
    expect(fs.existsSync(storedPath)).toBe(true);

    const del = await request(app)
      .delete(`/api/v1/tickets/1/attachments/${attId}`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(del.status).toBe(200);
    expect(fs.existsSync(storedPath)).toBe(false);
  });

  it('rejects unsupported extensions, mismatched MIME, spoofed signatures, and oversized uploads', async () => {
    const emp1Token = tokenFor(store.users[2]);

    const exe = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', Buffer.from('MZ'), { filename: 'malware.exe', contentType: 'application/octet-stream' });
    expect(exe.status).toBe(400);

    const badMime = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', VALID_PDF, { filename: 'report.pdf', contentType: 'text/html' });
    expect(badMime.status).toBe(400);

    const spoofed = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'xss.pdf',
        contentType: 'application/pdf',
      });
    expect(spoofed.status).toBe(400);

    store.settings.max_attachment_size_mb = 0.0001; // ~100 bytes cap for fast check
    const tooBig = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', Buffer.alloc(512, 'a'), { filename: 'big.txt', contentType: 'text/plain' });
    expect(tooBig.status).toBe(413);
  });

  it('enforces RBAC/IDOR and blocks non-admin delete after ticket closure', async () => {
    const adminToken = tokenFor(store.users[0]);
    const assignedTechToken = tokenFor(store.users[1]);
    const emp1Token = tokenFor(store.users[2]);
    const emp2Token = tokenFor(store.users[3]);
    const otherTechToken = tokenFor(store.users[4]);

    const up = await request(app)
      .post('/api/v1/tickets/2/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', VALID_TXT, { filename: 'diag.txt', contentType: 'text/plain' });
    expect(up.status).toBe(201);
    const attId = up.body.data.attachment.id;

    // Unrelated employee & unassigned technician blocked
    expect((await request(app).get('/api/v1/tickets/2/attachments').set('Authorization', `Bearer ${emp2Token}`)).status).toBe(403);
    expect((await request(app).get(`/api/v1/tickets/2/attachments/${attId}/download`).set('Authorization', `Bearer ${emp2Token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/tickets/2/attachments').set('Authorization', `Bearer ${otherTechToken}`)).status).toBe(403);

    // Assigned tech can view & download
    expect((await request(app).get('/api/v1/tickets/2/attachments').set('Authorization', `Bearer ${assignedTechToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/tickets/2/attachments/${attId}/download`).set('Authorization', `Bearer ${assignedTechToken}`)).status).toBe(200);

    // Employee cannot delete on CLOSED ticket, Admin can
    expect((await request(app).delete(`/api/v1/tickets/2/attachments/${attId}`).set('Authorization', `Bearer ${emp1Token}`)).status).toBe(403);
    expect((await request(app).delete(`/api/v1/tickets/2/attachments/${attId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
  });

  it('removes orphaned stored files if database insert fails', async () => {
    const emp1Token = tokenFor(store.users[2]);
    const ticketsDir = path.join(testUploadDir, 'tickets', '1');
    const beforeCount = fs.existsSync(ticketsDir) ? fs.readdirSync(ticketsDir).length : 0;

    store.failNextInsert = true;
    const res = await request(app)
      .post('/api/v1/tickets/1/attachments')
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('file', VALID_TXT, { filename: 'orphan.txt', contentType: 'text/plain' });
    expect(res.status).toBe(500);

    const afterCount = fs.existsSync(ticketsDir) ? fs.readdirSync(ticketsDir).length : 0;
    expect(afterCount).toBe(beforeCount);
  });
});

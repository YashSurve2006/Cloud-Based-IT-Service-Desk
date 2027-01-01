import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

function isoOrNull(val) {
  return val ? new Date(val).toISOString() : null;
}

export async function listByTicketId(ticketId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       ta.id,
       ta.ticket_id,
       ta.uploaded_by,
       u.employee_code AS uploader_code,
       u.full_name AS uploader_name,
       r.code AS uploader_role,
       ta.storage_provider,
       ta.original_name,
       ta.mime_type,
       ta.file_size_bytes,
       ta.sha256_checksum,
       ta.created_at
     FROM ticket_attachments ta
     INNER JOIN users u ON u.id = ta.uploaded_by
     INNER JOIN roles r ON r.id = u.role_id
     WHERE ta.ticket_id = ?
     ORDER BY ta.created_at DESC, ta.id DESC`,
    [ticketId]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    ticketId: Number(r.ticket_id),
    storageProvider: r.storage_provider,
    originalName: r.original_name,
    mimeType: r.mime_type,
    fileSizeBytes: Number(r.file_size_bytes),
    sha256Checksum: r.sha256_checksum,
    uploadedBy: {
      id: Number(r.uploaded_by),
      employeeCode: r.uploader_code,
      fullName: r.uploader_name,
      roleCode: r.uploader_role,
    },
    createdAt: isoOrNull(r.created_at),
  }));
}

export async function countByTicketId(ticketId, conn) {
  const [[row]] = await executor(conn).execute(
    'SELECT COUNT(*) AS cnt FROM ticket_attachments WHERE ticket_id = ?',
    [ticketId]
  );
  return Number(row?.cnt || 0);
}

export async function findByIdForTicket(attachmentId, ticketId, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT *
     FROM ticket_attachments
     WHERE id = ? AND ticket_id = ?
     LIMIT 1`,
    [attachmentId, ticketId]
  );
  return rows[0] || null;
}

export async function createAttachment(data, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO ticket_attachments
      (ticket_id, uploaded_by, storage_provider, s3_bucket, s3_key, original_name, mime_type, file_size_bytes, sha256_checksum)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.ticketId,
      data.uploadedBy,
      data.storageProvider,
      data.bucket,
      data.storageKey,
      data.originalName,
      data.mimeType,
      data.fileSizeBytes,
      data.sha256Checksum,
    ]
  );
  const id = Number(result.insertId);
  const [rows] = await executor(conn).execute(
    `SELECT
       ta.id,
       ta.ticket_id,
       ta.uploaded_by,
       u.employee_code AS uploader_code,
       u.full_name AS uploader_name,
       r.code AS uploader_role,
       ta.storage_provider,
       ta.original_name,
       ta.mime_type,
       ta.file_size_bytes,
       ta.sha256_checksum,
       ta.created_at
     FROM ticket_attachments ta
     INNER JOIN users u ON u.id = ta.uploaded_by
     INNER JOIN roles r ON r.id = u.role_id
     WHERE ta.id = ?
     LIMIT 1`,
    [id]
  );
  const r = rows[0];
  return {
    id: Number(r.id),
    ticketId: Number(r.ticket_id),
    storageProvider: r.storage_provider,
    originalName: r.original_name,
    mimeType: r.mime_type,
    fileSizeBytes: Number(r.file_size_bytes),
    sha256Checksum: r.sha256_checksum,
    uploadedBy: {
      id: Number(r.uploaded_by),
      employeeCode: r.uploader_code,
      fullName: r.uploader_name,
      roleCode: r.uploader_role,
    },
    createdAt: isoOrNull(r.created_at),
  };
}

export async function deleteByIdForTicket(attachmentId, ticketId, conn) {
  const [result] = await executor(conn).execute(
    'DELETE FROM ticket_attachments WHERE id = ? AND ticket_id = ?',
    [attachmentId, ticketId]
  );
  return result.affectedRows > 0;
}

import fs from 'node:fs';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { ROLES } from '../constants/roles.js';
import { TICKET_STATUS } from '../constants/ticketStates.js';
import { withTransaction } from '../database/connection.js';
import { getActiveStorageProvider, getProviderByName } from '../integrations/storage/storageFactory.js';
import * as activityLogRepository from '../repositories/activityLog.repository.js';
import * as attachmentRepository from '../repositories/attachment.repository.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import * as ticketRepository from '../repositories/ticket.repository.js';
import { ApiError } from '../utils/ApiError.js';
import {
  buildStorageKey,
  getSafeExtension,
  sanitizeDisplayFilename,
  verifyFileMagicAndHash,
} from '../utils/fileSecurity.js';

function assertCanAccessTicketForAttachments(ticketRow, actor) {
  if (actor.roleCode === ROLES.ADMIN) return;
  if (actor.roleCode === ROLES.EMPLOYEE) {
    if (Number(ticketRow.requester_id) !== actor.id) {
      throw ApiError.forbidden('You do not have permission to access attachments for this ticket.');
    }
    return;
  }
  if (actor.roleCode === ROLES.TECHNICIAN) {
    if (Number(ticketRow.assigned_to) !== actor.id) {
      throw ApiError.forbidden('You can only access attachments for tickets assigned to you.');
    }
    return;
  }
  throw ApiError.forbidden();
}

async function cleanupTempFile(filePath) {
  if (!filePath) return;
  await fs.promises.unlink(filePath).catch(() => {});
}

export async function listAttachments({ ticketId, actor }) {
  const raw = await ticketRepository.findRawByIdForUpdate(ticketId);
  if (!raw) throw ApiError.notFound('Ticket not found.');
  assertCanAccessTicketForAttachments(raw, actor);

  const attachments = await attachmentRepository.listByTicketId(ticketId);
  return { attachments };
}

export async function uploadAttachment({ ticketId, file, actor, ipAddress, userAgent }) {
  const tempPath = file?.path;
  if (!file || !tempPath) {
    throw ApiError.badRequest('No file uploaded.', undefined, ERROR_CODES.VALIDATION_ERROR);
  }

  let storedResult = null;
  let activeProvider = null;

  try {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId);
    if (!raw) throw ApiError.notFound('Ticket not found.');
    assertCanAccessTicketForAttachments(raw, actor);

    const settings = await settingsRepository.getSettingsMap([
      'max_attachment_size_mb',
      'max_attachments_per_ticket',
    ]);
    const maxSizeMb = Number(settings.max_attachment_size_mb || env.MAX_ATTACHMENT_SIZE_MB || 10);
    const maxCount = Number(settings.max_attachments_per_ticket || 10);

    if (file.size > maxSizeMb * 1024 * 1024) {
      throw new ApiError(
        413,
        ERROR_CODES.VALIDATION_ERROR,
        `File exceeds the maximum allowed size of ${maxSizeMb} MB.`
      );
    }

    const currentCount = await attachmentRepository.countByTicketId(ticketId);
    if (currentCount >= maxCount) {
      throw ApiError.conflict(`Maximum of ${maxCount} attachment(s) allowed per ticket.`);
    }

    const ext = getSafeExtension(file.originalname);
    if (!ext) {
      throw ApiError.badRequest('Unsupported file type. Allowed formats: PDF, PNG, JPG/JPEG, and TXT.');
    }

    const verification = await verifyFileMagicAndHash(tempPath, ext);
    if (!verification.valid) {
      const msg =
        verification.reason === 'EMPTY_FILE'
          ? 'Uploaded file is empty.'
          : 'File content signature does not match the declared file type.';
      throw ApiError.badRequest(msg, [{ field: 'file', message: msg }], ERROR_CODES.VALIDATION_ERROR);
    }

    const safeName = sanitizeDisplayFilename(file.originalname);
    const storageKey = buildStorageKey(ticketId, ext);
    activeProvider = getActiveStorageProvider();

    storedResult = await activeProvider.putFromTempFile({
      tempFilePath: tempPath,
      storageKey,
      mimeType: file.mimetype,
      sha256: verification.sha256,
    });

    const record = await withTransaction(async (conn) => {
      const inserted = await attachmentRepository.createAttachment(
        {
          ticketId,
          uploadedBy: actor.id,
          storageProvider: storedResult.provider,
          bucket: storedResult.bucket,
          storageKey: storedResult.key,
          originalName: safeName,
          mimeType: file.mimetype,
          fileSizeBytes: file.size,
          sha256Checksum: verification.sha256,
        },
        conn
      );

      await ticketRepository.addHistory(
        {
          ticketId,
          actorId: actor.id,
          action: 'ATTACHMENT_ADDED',
          newValue: safeName,
        },
        conn
      );

      await activityLogRepository.recordActivity(
        {
          actorId: actor.id,
          actorRole: actor.roleCode,
          action: 'ATTACHMENT_UPLOADED',
          entityType: 'TICKET',
          entityId: ticketId,
          description: `Uploaded attachment "${safeName}" (${file.size} bytes) to ${raw.ticket_number}.`,
          metadata: { attachmentId: inserted.id, storageProvider: storedResult.provider, mimeType: file.mimetype },
          ipAddress,
          userAgent,
        },
        conn
      );

      return inserted;
    });

    return record;
  } catch (err) {
    // Always clean up temp files and orphaned stored objects if DB write fails
    await cleanupTempFile(tempPath);
    if (storedResult && activeProvider) {
      await activeProvider.deleteObject({ storageKey: storedResult.key }).catch((cleanupErr) => {
        logger.warn({ errName: cleanupErr?.name }, 'Failed cleaning up orphaned attachment object');
      });
    }
    throw err;
  }
}

export async function prepareDownload({ ticketId, attachmentId, actor }) {
  const raw = await ticketRepository.findRawByIdForUpdate(ticketId);
  if (!raw) throw ApiError.notFound('Ticket not found.');
  assertCanAccessTicketForAttachments(raw, actor);

  const attachment = await attachmentRepository.findByIdForTicket(attachmentId, ticketId);
  if (!attachment) {
    throw ApiError.notFound('Attachment not found on this ticket.');
  }

  const provider = getProviderByName(attachment.storage_provider);
  const download = await provider.createDownload({
    storageKey: attachment.s3_key,
    originalName: attachment.original_name,
    mimeType: attachment.mime_type,
    expiresInSeconds: 300,
  });

  return {
    ...download,
    originalName: attachment.original_name,
    mimeType: attachment.mime_type,
    fileSizeBytes: Number(attachment.file_size_bytes),
  };
}

export async function deleteAttachment({ ticketId, attachmentId, actor, ipAddress, userAgent }) {
  const deletedMeta = await withTransaction(async (conn) => {
    const raw = await ticketRepository.findRawByIdForUpdate(ticketId, conn);
    if (!raw) throw ApiError.notFound('Ticket not found.');
    assertCanAccessTicketForAttachments(raw, actor);

    const attachment = await attachmentRepository.findByIdForTicket(attachmentId, ticketId, conn);
    if (!attachment) {
      throw ApiError.notFound('Attachment not found on this ticket.');
    }

    const isUploader = Number(attachment.uploaded_by) === actor.id;
    const isAdmin = actor.roleCode === ROLES.ADMIN;
    if (!isAdmin && (!isUploader || raw.status === TICKET_STATUS.CLOSED)) {
      throw ApiError.forbidden('Only administrators or the uploader (before ticket closure) may delete attachments.');
    }

    await attachmentRepository.deleteByIdForTicket(attachmentId, ticketId, conn);
    await ticketRepository.addHistory(
      {
        ticketId,
        actorId: actor.id,
        action: 'ATTACHMENT_DELETED',
        oldValue: attachment.original_name,
      },
      conn
    );

    await activityLogRepository.recordActivity(
      {
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ATTACHMENT_DELETED',
        entityType: 'TICKET',
        entityId: ticketId,
        description: `Deleted attachment "${attachment.original_name}" from ${raw.ticket_number}.`,
        metadata: { attachmentId, storageProvider: attachment.storage_provider },
        ipAddress,
        userAgent,
      },
      conn
    );

    return attachment;
  });

  // Delete stored blob after DB commit succeeds (logs warning if storage delete fails)
  try {
    const provider = getProviderByName(deletedMeta.storage_provider);
    await provider.deleteObject({ storageKey: deletedMeta.s3_key });
  } catch (err) {
    logger.warn(
      { attachmentId, storageProvider: deletedMeta.storage_provider, errName: err?.name },
      'Deleted DB metadata but failed removing attachment object from storage'
    );
  }

  return { deleted: true };
}

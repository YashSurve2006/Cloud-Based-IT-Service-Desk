import * as attachmentService from '../services/attachment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildContentDisposition } from '../utils/fileSecurity.js';
import { sendSuccess } from '../utils/response.js';

export const listAttachments = asyncHandler(async (req, res) => {
  const data = await attachmentService.listAttachments({
    ticketId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, data);
});

export const uploadAttachment = asyncHandler(async (req, res) => {
  const attachment = await attachmentService.uploadAttachment({
    ticketId: req.params.id,
    file: req.file,
    actor: req.user,
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  });
  sendSuccess(res, 201, { attachment });
});

export const downloadAttachment = asyncHandler(async (req, res) => {
  const result = await attachmentService.prepareDownload({
    ticketId: req.params.id,
    attachmentId: req.params.attachmentId,
    actor: req.user,
  });

  if (result.mode === 'presigned_url') {
    return sendSuccess(res, 200, {
      mode: 'presigned_url',
      downloadUrl: result.downloadUrl,
      expiresInSeconds: result.expiresInSeconds,
      originalName: result.originalName,
    });
  }

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', buildContentDisposition(result.originalName));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Length', String(result.fileSizeBytes));
  res.setHeader('Cache-Control', 'private, no-store');

  result.stream.on('error', () => {
    if (!res.headersSent) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Attachment file is unavailable.', requestId: req.id },
      });
    } else {
      res.destroy();
    }
  });

  return result.stream.pipe(res);
});

export const deleteAttachment = asyncHandler(async (req, res) => {
  const data = await attachmentService.deleteAttachment({
    ticketId: req.params.id,
    attachmentId: req.params.attachmentId,
    actor: req.user,
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
  });
  sendSuccess(res, 200, data);
});

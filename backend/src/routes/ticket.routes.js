import { Router } from 'express';
import { z } from 'zod';
import { ROLES } from '../constants/roles.js';
import * as attachmentController from '../controllers/attachment.controller.js';
import * as ticketController from '../controllers/ticket.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { requirePasswordChanged } from '../middleware/enforcePasswordChange.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { uploadSingleAttachment } from '../middleware/upload.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  addCommentSchema,
  assignTicketSchema,
  createTicketSchema,
  listTicketsSchema,
  ticketIdParamSchema,
  transitionStatusSchema,
  updateTicketSchema,
} from '../validators/ticket.validator.js';

const attachmentParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Ticket ID must be a positive integer.'),
    attachmentId: z.coerce.number().int().positive('Attachment ID must be a positive integer.'),
  }),
};

const router = Router();

// Default-deny: all ticket endpoints require valid session & updated password
router.use(authenticate, requirePasswordChanged);

router.get('/', validateRequest(listTicketsSchema), ticketController.listTickets);
router.post(
  '/',
  authorizeRoles(ROLES.EMPLOYEE, ROLES.ADMIN),
  validateRequest(createTicketSchema),
  ticketController.createTicket
);
router.get('/:id', validateRequest(ticketIdParamSchema), ticketController.getTicketById);
router.patch('/:id', validateRequest(updateTicketSchema), ticketController.updateTicket);
router.post(
  '/:id/assign',
  authorizeRoles(ROLES.ADMIN, ROLES.TECHNICIAN),
  validateRequest(assignTicketSchema),
  ticketController.assignTicket
);
router.post(
  '/:id/status',
  validateRequest(transitionStatusSchema),
  ticketController.transitionStatus
);
router.get('/:id/history', validateRequest(ticketIdParamSchema), ticketController.listHistory);
router.get('/:id/comments', validateRequest(ticketIdParamSchema), ticketController.listComments);
router.post('/:id/comments', validateRequest(addCommentSchema), ticketController.addComment);

// Secure file attachments (local private storage or private S3)
router.get('/:id/attachments', validateRequest(ticketIdParamSchema), attachmentController.listAttachments);
router.post(
  '/:id/attachments',
  uploadLimiter,
  validateRequest(ticketIdParamSchema),
  uploadSingleAttachment,
  attachmentController.uploadAttachment
);
router.get(
  '/:id/attachments/:attachmentId/download',
  validateRequest(attachmentParamSchema),
  attachmentController.downloadAttachment
);
router.delete(
  '/:id/attachments/:attachmentId',
  validateRequest(attachmentParamSchema),
  attachmentController.deleteAttachment
);

export default router;

import * as notificationService from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { notifications, meta } = await notificationService.listNotifications({
    query: req.query,
    actor: req.user,
  });
  sendSuccess(res, 200, { notifications }, meta);
});

export const getUnreadCount = asyncHandler(async (req, res) => {
  const data = await notificationService.getUnreadCount({ actor: req.user });
  sendSuccess(res, 200, data);
});

export const markRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAsRead({
    notificationId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, data);
});

export const markAllRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAllAsRead({ actor: req.user });
  sendSuccess(res, 200, data);
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const data = await notificationService.deleteNotification({
    notificationId: req.params.id,
    actor: req.user,
  });
  sendSuccess(res, 200, data);
});

import { pingDatabase } from '../database/connection.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { ApiError } from '../utils/ApiError.js';

export const getHealth = asyncHandler(async (_req, res) => {
  sendSuccess(res, 200, {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export const getReadiness = asyncHandler(async (_req, res) => {
  try {
    const dbOk = await pingDatabase();
    if (!dbOk) {
      throw ApiError.serviceUnavailable('Database readiness check failed.');
    }
    sendSuccess(res, 200, {
      status: 'ready',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.serviceUnavailable('Database connection is unavailable.');
  }
});

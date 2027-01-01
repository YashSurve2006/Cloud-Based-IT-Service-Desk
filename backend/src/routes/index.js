import { Router } from 'express';
import activityLogRoutes from './activityLog.routes.js';
import assetRoutes from './asset.routes.js';
import authRoutes from './auth.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import directoryRoutes from './directory.routes.js';
import healthRoutes from './health.routes.js';
import incidentRoutes from './incident.routes.js';
import m365Routes from './m365.routes.js';
import notificationRoutes from './notification.routes.js';
import settingsRoutes from './settings.routes.js';
import softwareRoutes from './software.routes.js';
import ticketRoutes from './ticket.routes.js';
import userRoutes from './user.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tickets', ticketRoutes);
router.use('/assets', assetRoutes);
router.use('/incidents', incidentRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/activity-logs', activityLogRoutes);
router.use('/settings', settingsRoutes);
router.use('/notifications', notificationRoutes);
router.use('/directory', directoryRoutes);
router.use('/software', softwareRoutes);
router.use('/m365', m365Routes);

export default router;

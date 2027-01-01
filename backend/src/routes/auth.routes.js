import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { verifyCookieOrigin } from '../middleware/originCheck.js';
import { loginLimiter, refreshLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { toSafeUser } from '../utils/userMapper.js';
import * as userRepository from '../repositories/user.repository.js';
import {
  changePasswordSchema,
  loginSchema,
  updateProfileSchema,
} from '../validators/auth.validator.js';

const router = Router();

async function optionalAuthenticate(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return next();
  try {
    const payload = verifyAccessToken(header.slice(7).trim());
    const userId = Number(payload.sub);
    if (Number.isInteger(userId) && userId > 0) {
      const row = await userRepository.findByIdWithRole(userId);
      if (row) req.user = toSafeUser(row);
    }
  } catch {
    // Expired/invalid access token does not prevent cookie revocation on logout
  }
  return next();
}

router.post('/login', loginLimiter, validateRequest(loginSchema), authController.login);
router.post('/refresh', refreshLimiter, verifyCookieOrigin, authController.refresh);
router.post('/logout', verifyCookieOrigin, optionalAuthenticate, authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);
router.get('/me', authenticate, authController.getMe);
router.patch('/me', authenticate, validateRequest(updateProfileSchema), authController.updateMe);
router.post(
  '/change-password',
  authenticate,
  validateRequest(changePasswordSchema),
  authController.changePassword
);

export default router;

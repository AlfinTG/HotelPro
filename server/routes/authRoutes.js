const express = require('express');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/authController');
const { validateBody } = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { message: 'Too many attempts. Please try again later.', code: 'RATE_LIMITED' },
});

router.post('/register', authLimiter, validateBody(ctrl.schemas.registerSchema), ctrl.register);
router.post('/login', authLimiter, validateBody(ctrl.schemas.loginSchema), ctrl.login);
router.get('/me', authMiddleware, ctrl.getMe);
router.put('/me', authMiddleware, validateBody(ctrl.schemas.updateMeSchema), ctrl.updateMe);
router.put('/me/password', authMiddleware, validateBody(ctrl.schemas.changePasswordSchema), ctrl.changePassword);

module.exports = router;

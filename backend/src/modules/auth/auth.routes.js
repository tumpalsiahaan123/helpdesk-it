const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const config = require('../../config');
const prisma = require('../../lib/prisma');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const { unauthorized } = require('../../lib/errors');
const { publicUserSelect } = require('../../lib/userSelect');

const router = express.Router();

// Max 20 login/register attempts per 15 minutes per IP (brute-force protection).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.env === 'test',
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts, try again later' } },
});

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: passwordSchema,
  department: z.string().trim().max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

// Public self-registration always creates an EMPLOYEE account.
router.post('/register', authLimiter, validate(registerSchema), async (req, res) => {
  const { name, email, password, department } = req.body;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, passwordHash, department, role: 'EMPLOYEE' },
    select: publicUserSelect,
  });
  res.status(201).json({ token: signToken(user), user });
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });

  // Same message for "no user" and "wrong password" so emails cannot be guessed.
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw unauthorized('Invalid email or password');

  const { passwordHash, ...safeUser } = user;
  res.json({ token: signToken(user), user: safeUser });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: publicUserSelect });
  res.json({ user });
});

module.exports = router;
module.exports.passwordSchema = passwordSchema;

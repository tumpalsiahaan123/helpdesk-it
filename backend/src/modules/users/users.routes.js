const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../../lib/prisma');
const validate = require('../../middleware/validate');
const { authenticate, requireRole } = require('../../middleware/auth');
const { badRequest } = require('../../lib/errors');
const { publicUserSelect } = require('../../lib/userSelect');
const { paginationSchema, toPrismaPage, buildMeta } = require('../../lib/pagination');
const { passwordSchema } = require('../auth/auth.routes');

const router = express.Router();
const roles = ['ADMIN', 'TECHNICIAN', 'EMPLOYEE'];

router.use(authenticate);

const listQuery = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(roles).optional(),
});

// Staff can list users (technicians need it to see who to assign tickets to).
router.get('/', requireRole('ADMIN', 'TECHNICIAN'), validate(listQuery, 'query'), async (req, res) => {
  const query = req.validated.query;
  const where = {
    ...(query.role && { role: query.role }),
    ...(query.q && {
      OR: [
        { name: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
      ],
    }),
  };
  const [data, total] = await Promise.all([
    prisma.user.findMany({ where, select: publicUserSelect, orderBy: { name: 'asc' }, ...toPrismaPage(query) }),
    prisma.user.count({ where }),
  ]);
  res.json({ data, meta: buildMeta(query, total) });
});

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: passwordSchema,
  role: z.enum(roles).default('EMPLOYEE'),
  department: z.string().trim().max(100).optional(),
});

// Admin creates accounts with any role (e.g. new technicians).
router.post('/', requireRole('ADMIN'), validate(createSchema), async (req, res) => {
  const { password, ...rest } = req.body;
  const user = await prisma.user.create({
    data: { ...rest, passwordHash: await bcrypt.hash(password, 10) },
    select: publicUserSelect,
  });
  res.status(201).json({ data: user });
});

const idParam = z.object({ id: z.coerce.number().int().positive() });
const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    role: z.enum(roles),
    department: z.string().trim().max(100).nullable(),
    isActive: z.boolean(),
  })
  .partial();

router.patch('/:id', requireRole('ADMIN'), validate(idParam, 'params'), validate(updateSchema), async (req, res) => {
  const { id } = req.validated.params;
  // Protect against an admin locking themselves out.
  if (id === req.user.id && ((req.body.role && req.body.role !== 'ADMIN') || req.body.isActive === false)) {
    throw badRequest('You cannot remove your own admin access');
  }
  const user = await prisma.user.update({ where: { id }, data: req.body, select: publicUserSelect });
  res.json({ data: user });
});

module.exports = router;

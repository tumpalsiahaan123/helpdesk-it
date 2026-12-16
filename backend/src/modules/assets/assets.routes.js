const express = require('express');
const { z } = require('zod');
const prisma = require('../../lib/prisma');
const validate = require('../../middleware/validate');
const { authenticate, requireRole, isStaff } = require('../../middleware/auth');
const { notFound, badRequest } = require('../../lib/errors');
const { userSummarySelect } = require('../../lib/userSelect');
const { paginationSchema, toPrismaPage, buildMeta } = require('../../lib/pagination');

const router = express.Router();
router.use(authenticate);

const categories = ['LAPTOP', 'DESKTOP', 'SERVER', 'PRINTER', 'NETWORK', 'OTHER'];
const statuses = ['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'RETIRED'];

const idParam = z.object({ id: z.coerce.number().int().positive() });

const listQuery = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  category: z.enum(categories).optional(),
  status: z.enum(statuses).optional(),
});

const assetBody = z.object({
  assetTag: z.string().trim().min(2).max(30).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  category: z.enum(categories),
  status: z.enum(statuses).default('AVAILABLE'),
  serialNumber: z.string().trim().max(100).nullish(),
  location: z.string().trim().max(100).nullish(),
  purchaseDate: z.coerce.date().nullish(),
  notes: z.string().trim().max(1000).nullish(),
  assignedToId: z.number().int().positive().nullish(),
});

const assetInclude = { assignedTo: { select: userSummarySelect } };

// Keeps status consistent with who holds the asset.
function normalizeHolder(data) {
  if (data.assignedToId && (data.status === 'AVAILABLE' || data.status === undefined)) {
    data.status = 'IN_USE';
  }
  if (data.status === 'RETIRED' && data.assignedToId) {
    throw badRequest('A retired asset cannot be assigned to a user');
  }
  return data;
}

// Staff see every asset; employees only see assets they hold
// (so they can pick one when reporting a problem).
router.get('/', validate(listQuery, 'query'), async (req, res) => {
  const query = req.validated.query;
  const where = {
    ...(!isStaff(req.user) && { assignedToId: req.user.id }),
    ...(query.category && { category: query.category }),
    ...(query.status && { status: query.status }),
    ...(query.q && {
      OR: [
        { name: { contains: query.q, mode: 'insensitive' } },
        { assetTag: { contains: query.q, mode: 'insensitive' } },
        { serialNumber: { contains: query.q, mode: 'insensitive' } },
        { location: { contains: query.q, mode: 'insensitive' } },
      ],
    }),
  };
  const [data, total] = await Promise.all([
    prisma.asset.findMany({ where, include: assetInclude, orderBy: { assetTag: 'asc' }, ...toPrismaPage(query) }),
    prisma.asset.count({ where }),
  ]);
  res.json({ data, meta: buildMeta(query, total) });
});

router.get('/:id', validate(idParam, 'params'), async (req, res) => {
  const { id } = req.validated.params;
  const asset = await prisma.asset.findUnique({
    where: { id },
    include: {
      ...assetInclude,
      tickets: {
        select: { id: true, title: true, status: true, priority: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
    },
  });
  if (!asset || (!isStaff(req.user) && asset.assignedToId !== req.user.id)) throw notFound('Asset not found');
  res.json({ data: asset });
});

router.post('/', requireRole('ADMIN'), validate(assetBody), async (req, res) => {
  const asset = await prisma.asset.create({ data: normalizeHolder(req.body), include: assetInclude });
  res.status(201).json({ data: asset });
});

router.patch('/:id', requireRole('ADMIN'), validate(idParam, 'params'), validate(assetBody.partial()), async (req, res) => {
  const { id } = req.validated.params;
  const current = await prisma.asset.findUnique({ where: { id } });
  if (!current) throw notFound('Asset not found');

  const data = { ...req.body };
  const merged = { status: data.status ?? current.status, assignedToId: data.assignedToId !== undefined ? data.assignedToId : current.assignedToId };
  normalizeHolder(merged);
  if (merged.status !== current.status || data.status !== undefined) data.status = merged.status;

  const asset = await prisma.asset.update({ where: { id }, data, include: assetInclude });
  res.json({ data: asset });
});

router.delete('/:id', requireRole('ADMIN'), validate(idParam, 'params'), async (req, res) => {
  const { id } = req.validated.params;
  await prisma.asset.delete({ where: { id } });
  res.status(204).end();
});

module.exports = router;

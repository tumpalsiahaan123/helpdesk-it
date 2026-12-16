const express = require('express');
const { z } = require('zod');
const prisma = require('../../lib/prisma');
const validate = require('../../middleware/validate');
const { authenticate, requireRole, isStaff } = require('../../middleware/auth');
const { AppError, notFound, forbidden, badRequest, conflict } = require('../../lib/errors');
const { userSummarySelect } = require('../../lib/userSelect');
const { paginationSchema, toPrismaPage, buildMeta } = require('../../lib/pagination');
const { checkTransition, statusSideEffects } = require('./ticket.workflow');

const router = express.Router();
router.use(authenticate);

const statuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const idParam = z.object({ id: z.coerce.number().int().positive() });

const listQuery = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  assignedTo: z.union([z.literal('me'), z.literal('none'), z.coerce.number().int().positive()]).optional(),
  sort: z.enum(['newest', 'oldest', 'priority']).default('newest'),
});

const createSchema = z.object({
  title: z.string().trim().min(5).max(150),
  description: z.string().trim().min(10).max(5000),
  priority: z.enum(priorities).default('MEDIUM'),
  assetId: z.number().int().positive().nullish(),
});

const updateSchema = createSchema.partial();
const statusSchema = z.object({ status: z.enum(statuses) });
const assignSchema = z.object({ assigneeId: z.number().int().positive().nullable() });
const commentSchema = z.object({ body: z.string().trim().min(1).max(2000) });

const listInclude = {
  createdBy: { select: userSummarySelect },
  assignedTo: { select: userSummarySelect },
  asset: { select: { id: true, assetTag: true, name: true } },
  _count: { select: { comments: true } },
};

// Employees only see their own tickets. Returns 404 (not 403) for other
// people's tickets so ticket ids cannot be probed.
async function loadTicketForUser(id, user) {
  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) throw notFound('Ticket not found');
  if (!isStaff(user) && ticket.createdById !== user.id) throw notFound('Ticket not found');
  return ticket;
}

async function assertAssetUsable(assetId, user) {
  if (!assetId) return;
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) throw badRequest('Asset does not exist');
  if (!isStaff(user) && asset.assignedToId !== user.id) {
    throw badRequest('You can only link an asset that is assigned to you');
  }
}

router.get('/', validate(listQuery, 'query'), async (req, res) => {
  const query = req.validated.query;
  const where = {};
  if (!isStaff(req.user)) where.createdById = req.user.id;
  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.assignedTo === 'me') where.assignedToId = req.user.id;
  else if (query.assignedTo === 'none') where.assignedToId = null;
  else if (query.assignedTo) where.assignedToId = query.assignedTo;
  if (query.q) {
    const asNumber = Number(query.q.replace(/^HD-/i, ''));
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
      ...(Number.isInteger(asNumber) && asNumber > 0 ? [{ id: asNumber }] : []),
    ];
  }

  const orderBy = {
    newest: [{ createdAt: 'desc' }],
    oldest: [{ createdAt: 'asc' }],
    // enum order in DB is LOW..CRITICAL, so desc puts CRITICAL first
    priority: [{ priority: 'desc' }, { createdAt: 'asc' }],
  }[query.sort];

  const [data, total] = await Promise.all([
    prisma.ticket.findMany({ where, include: listInclude, orderBy, ...toPrismaPage(query) }),
    prisma.ticket.count({ where }),
  ]);
  res.json({ data, meta: buildMeta(query, total) });
});

router.get('/:id', validate(idParam, 'params'), async (req, res) => {
  const { id } = req.validated.params;
  await loadTicketForUser(id, req.user);
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      ...listInclude,
      comments: { include: { author: { select: userSummarySelect } }, orderBy: { createdAt: 'asc' } },
      events: { include: { actor: { select: userSummarySelect } }, orderBy: { createdAt: 'asc' } },
    },
  });
  res.json({ data: ticket });
});

router.post('/', validate(createSchema), async (req, res) => {
  await assertAssetUsable(req.body.assetId, req.user);
  const ticket = await prisma.ticket.create({
    data: {
      ...req.body,
      createdById: req.user.id,
      events: { create: { actorId: req.user.id, type: 'CREATED', toValue: 'OPEN' } },
    },
    include: listInclude,
  });
  res.status(201).json({ data: ticket });
});

// Edit title/description/priority/asset.
// Reporter can edit only while OPEN; staff can edit until CLOSED.
router.patch('/:id', validate(idParam, 'params'), validate(updateSchema), async (req, res) => {
  const { id } = req.validated.params;
  const ticket = await loadTicketForUser(id, req.user);
  if (ticket.status === 'CLOSED') throw conflict('Closed tickets cannot be edited');
  if (!isStaff(req.user) && ticket.status !== 'OPEN') {
    throw forbidden('You can only edit your ticket while it is OPEN');
  }
  if (Object.keys(req.body).length === 0) throw badRequest('Nothing to update');
  await assertAssetUsable(req.body.assetId, req.user);

  const events = [];
  if (req.body.priority && req.body.priority !== ticket.priority) {
    events.push({ actorId: req.user.id, type: 'UPDATED', fromValue: `priority:${ticket.priority}`, toValue: `priority:${req.body.priority}` });
  } else {
    events.push({ actorId: req.user.id, type: 'UPDATED' });
  }

  const updated = await prisma.ticket.update({
    where: { id },
    data: { ...req.body, events: { create: events } },
    include: listInclude,
  });
  res.json({ data: updated });
});

router.patch('/:id/status', validate(idParam, 'params'), validate(statusSchema), async (req, res) => {
  const { id } = req.validated.params;
  const ticket = await loadTicketForUser(id, req.user);
  const to = req.body.status;

  const check = checkTransition(ticket.status, to, {
    role: req.user.role,
    isReporter: ticket.createdById === req.user.id,
  });
  if (!check.ok) throw new AppError(check.status, check.reason, 'INVALID_TRANSITION');

  const data = { status: to, ...statusSideEffects(to) };
  const events = [{ actorId: req.user.id, type: 'STATUS_CHANGED', fromValue: ticket.status, toValue: to }];

  // A technician who starts an unassigned ticket automatically takes it.
  if (to === 'IN_PROGRESS' && !ticket.assignedToId && isStaff(req.user)) {
    data.assignedToId = req.user.id;
    events.push({ actorId: req.user.id, type: 'ASSIGNED', fromValue: null, toValue: String(req.user.id) });
  }

  // One transaction: status change and its history are saved together or not at all.
  // Optimistic concurrency: only update if nobody changed the status meanwhile.
  await prisma.$transaction(async (tx) => {
    const result = await tx.ticket.updateMany({ where: { id, status: ticket.status }, data });
    if (result.count === 0) throw conflict('Ticket was changed by someone else, please reload');
    await tx.ticketEvent.createMany({ data: events.map((e) => ({ ...e, ticketId: id })) });
  });

  const updated = await prisma.ticket.findUnique({ where: { id }, include: listInclude });
  res.json({ data: updated });
});

router.patch('/:id/assign', requireRole('ADMIN', 'TECHNICIAN'), validate(idParam, 'params'), validate(assignSchema), async (req, res) => {
  const { id } = req.validated.params;
  const ticket = await loadTicketForUser(id, req.user);
  if (ticket.status === 'CLOSED') throw conflict('Closed tickets cannot be reassigned');

  const { assigneeId } = req.body;
  if (assigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee || !assignee.isActive || assignee.role === 'EMPLOYEE') {
      throw badRequest('Assignee must be an active technician or admin');
    }
  }
  if (assigneeId === ticket.assignedToId) throw badRequest('Ticket is already assigned to this user');

  const updated = await prisma.ticket.update({
    where: { id },
    data: {
      assignedToId: assigneeId,
      events: {
        create: {
          actorId: req.user.id,
          type: 'ASSIGNED',
          fromValue: ticket.assignedToId ? String(ticket.assignedToId) : null,
          toValue: assigneeId ? String(assigneeId) : null,
        },
      },
    },
    include: listInclude,
  });
  res.json({ data: updated });
});

router.post('/:id/comments', validate(idParam, 'params'), validate(commentSchema), async (req, res) => {
  const { id } = req.validated.params;
  const ticket = await loadTicketForUser(id, req.user);
  if (ticket.status === 'CLOSED') throw conflict('Cannot comment on a closed ticket');

  const [comment] = await prisma.$transaction([
    prisma.comment.create({
      data: { ticketId: id, authorId: req.user.id, body: req.body.body },
      include: { author: { select: userSummarySelect } },
    }),
    prisma.ticketEvent.create({ data: { ticketId: id, actorId: req.user.id, type: 'COMMENTED' } }),
    prisma.ticket.update({ where: { id }, data: { updatedAt: new Date() } }),
  ]);
  res.status(201).json({ data: comment });
});

module.exports = router;

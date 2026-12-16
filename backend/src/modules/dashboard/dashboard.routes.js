const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../../lib/prisma');
const { authenticate, isStaff } = require('../../middleware/auth');
const { userSummarySelect } = require('../../lib/userSelect');

const router = express.Router();
router.use(authenticate);

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

// Turns Prisma groupBy output into { OPEN: 3, IN_PROGRESS: 0, ... } with zeros filled in.
function countMap(keys, rows, field) {
  const map = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const row of rows) map[row[field]] = row._count._all;
  return map;
}

// Staff get statistics for the whole helpdesk; employees get stats for their own tickets.
router.get('/stats', async (req, res) => {
  const staff = isStaff(req.user);
  const scope = staff ? {} : { createdById: req.user.id };
  const scopeSql = staff ? Prisma.empty : Prisma.sql`AND created_by_id = ${req.user.id}`;
  const active = { status: { in: ['OPEN', 'IN_PROGRESS'] } };

  const [byStatus, byPriority, oldestOpen, avgRow, perDay] = await Promise.all([
    prisma.ticket.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    prisma.ticket.groupBy({ by: ['priority'], where: { ...scope, ...active }, _count: { _all: true } }),
    prisma.ticket.findMany({
      where: { ...scope, ...active },
      orderBy: { createdAt: 'asc' },
      take: 5,
      select: {
        id: true, title: true, status: true, priority: true, createdAt: true,
        assignedTo: { select: userSummarySelect },
      },
    }),
    prisma.$queryRaw`
      SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)::float AS hours
      FROM tickets WHERE resolved_at IS NOT NULL ${scopeSql}`,
    prisma.$queryRaw`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date, COUNT(t.id)::int AS count
      FROM generate_series(current_date - interval '6 days', current_date, interval '1 day') AS d(day)
      LEFT JOIN tickets t ON t.created_at::date = d.day::date ${scopeSql}
      GROUP BY d.day ORDER BY d.day`,
  ]);

  const stats = {
    ticketsByStatus: countMap(STATUSES, byStatus, 'status'),
    activeTicketsByPriority: countMap(PRIORITIES, byPriority, 'priority'),
    avgResolutionHours: avgRow[0]?.hours == null ? null : Math.round(avgRow[0].hours * 10) / 10,
    ticketsLast7Days: perDay,
    oldestActiveTickets: oldestOpen,
  };

  if (staff) {
    const [workload, technicians, assetsByStatus, unassigned] = await Promise.all([
      prisma.ticket.groupBy({ by: ['assignedToId'], where: { ...active, assignedToId: { not: null } }, _count: { _all: true } }),
      prisma.user.findMany({ where: { role: { in: ['TECHNICIAN', 'ADMIN'] }, isActive: true }, select: userSummarySelect }),
      prisma.asset.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.ticket.count({ where: { ...active, assignedToId: null } }),
    ]);
    const load = Object.fromEntries(workload.map((w) => [w.assignedToId, w._count._all]));
    stats.unassignedActiveTickets = unassigned;
    stats.technicianWorkload = technicians
      .map((t) => ({ ...t, activeTickets: load[t.id] || 0 }))
      .sort((a, b) => b.activeTickets - a.activeTickets);
    stats.assetsByStatus = countMap(['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'RETIRED'], assetsByStatus, 'status');
  }

  res.json({ data: stats });
});

module.exports = router;

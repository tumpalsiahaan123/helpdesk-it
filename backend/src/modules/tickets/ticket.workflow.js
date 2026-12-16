// Ticket status workflow (a small state machine).
//
//   OPEN ──> IN_PROGRESS ──> RESOLVED ──> CLOSED
//    │  <──────┘   ^             │
//    │             └──(reopen)───┘
//    └──(cancel by reporter)──────────────> CLOSED
//
// Pure functions only, so it is easy to unit test.

const TRANSITIONS = {
  OPEN: ['IN_PROGRESS', 'CLOSED'],
  IN_PROGRESS: ['RESOLVED', 'OPEN'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
};

// What the reporter (an employee who created the ticket) may do themselves.
const REPORTER_TRANSITIONS = {
  OPEN: ['CLOSED'], // cancel a ticket nobody worked on yet
  RESOLVED: ['CLOSED', 'IN_PROGRESS'], // confirm the fix, or reopen if not fixed
};

/**
 * @param {string} from current status
 * @param {string} to requested status
 * @param {{ role: string, isReporter: boolean }} actor
 * @returns {{ ok: true } | { ok: false, status: number, reason: string }}
 */
function checkTransition(from, to, actor) {
  if (from === to) return { ok: false, status: 400, reason: `Ticket is already ${to}` };

  const allowed = TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    return { ok: false, status: 409, reason: `Cannot change status from ${from} to ${to}` };
  }

  const isStaff = actor.role === 'ADMIN' || actor.role === 'TECHNICIAN';
  if (isStaff) return { ok: true };

  const reporterAllowed = (actor.isReporter && REPORTER_TRANSITIONS[from]) || [];
  if (!reporterAllowed.includes(to)) {
    return { ok: false, status: 403, reason: `You are not allowed to change status from ${from} to ${to}` };
  }
  return { ok: true };
}

// Extra fields that must change together with the status.
function statusSideEffects(to, now = new Date()) {
  switch (to) {
    case 'RESOLVED':
      return { resolvedAt: now, closedAt: null };
    case 'CLOSED':
      return { closedAt: now };
    case 'OPEN':
    case 'IN_PROGRESS':
      return { resolvedAt: null, closedAt: null };
    default:
      return {};
  }
}

module.exports = { TRANSITIONS, checkTransition, statusSideEffects };

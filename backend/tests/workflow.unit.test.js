const { checkTransition, statusSideEffects } = require('../src/modules/tickets/ticket.workflow');

const tech = { role: 'TECHNICIAN', isReporter: false };
const reporter = { role: 'EMPLOYEE', isReporter: true };
const otherEmployee = { role: 'EMPLOYEE', isReporter: false };

describe('ticket workflow', () => {
  test.each([
    ['OPEN', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'RESOLVED'],
    ['IN_PROGRESS', 'OPEN'],
    ['RESOLVED', 'CLOSED'],
    ['RESOLVED', 'IN_PROGRESS'],
  ])('staff can move %s -> %s', (from, to) => {
    expect(checkTransition(from, to, tech).ok).toBe(true);
  });

  test('cannot skip steps (OPEN -> RESOLVED)', () => {
    expect(checkTransition('OPEN', 'RESOLVED', tech)).toMatchObject({ ok: false, status: 409 });
  });

  test('closed ticket is final', () => {
    expect(checkTransition('CLOSED', 'OPEN', tech)).toMatchObject({ ok: false, status: 409 });
  });

  test('same status is rejected', () => {
    expect(checkTransition('OPEN', 'OPEN', tech)).toMatchObject({ ok: false, status: 400 });
  });

  test('reporter can cancel, confirm or reopen', () => {
    expect(checkTransition('OPEN', 'CLOSED', reporter).ok).toBe(true);
    expect(checkTransition('RESOLVED', 'CLOSED', reporter).ok).toBe(true);
    expect(checkTransition('RESOLVED', 'IN_PROGRESS', reporter).ok).toBe(true);
  });

  test('reporter cannot do technician work', () => {
    expect(checkTransition('OPEN', 'IN_PROGRESS', reporter)).toMatchObject({ ok: false, status: 403 });
    expect(checkTransition('IN_PROGRESS', 'RESOLVED', reporter)).toMatchObject({ ok: false, status: 403 });
  });

  test('other employees cannot change the ticket', () => {
    expect(checkTransition('RESOLVED', 'CLOSED', otherEmployee)).toMatchObject({ ok: false, status: 403 });
  });

  test('side effects set and clear timestamps', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(statusSideEffects('RESOLVED', now)).toEqual({ resolvedAt: now, closedAt: null });
    expect(statusSideEffects('CLOSED', now)).toEqual({ closedAt: now });
    expect(statusSideEffects('IN_PROGRESS', now)).toEqual({ resolvedAt: null, closedAt: null });
  });
});

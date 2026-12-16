// Mirrors backend/src/modules/tickets/ticket.workflow.js so the UI only shows
// buttons the API will accept. The API still enforces the rules.
const ACTIONS = {
  OPEN: [
    { to: 'IN_PROGRESS', label: 'Start work', staff: true },
    { to: 'CLOSED', label: 'Cancel ticket', staff: true, reporter: true, danger: true },
  ],
  IN_PROGRESS: [
    { to: 'RESOLVED', label: 'Mark resolved', staff: true },
    { to: 'OPEN', label: 'Back to open', staff: true, secondary: true },
  ],
  RESOLVED: [
    { to: 'CLOSED', label: 'Confirm & close', staff: true, reporter: true },
    { to: 'IN_PROGRESS', label: 'Reopen', staff: true, reporter: true, secondary: true },
  ],
  CLOSED: [],
};

export function availableActions(ticket, user) {
  const staff = user.role === 'ADMIN' || user.role === 'TECHNICIAN';
  const reporter = ticket.createdBy.id === user.id;
  return (ACTIONS[ticket.status] || []).filter((a) => (staff && a.staff) || (reporter && a.reporter));
}

const { api, auth, login } = require('./helpers');
const prisma = require('../src/lib/prisma');

let admin, tech, andi, rina;

beforeAll(async () => {
  [admin, tech, andi, rina] = await Promise.all([login('admin'), login('tech'), login('andi'), login('rina')]);
});
afterAll(() => prisma.$disconnect());

async function createTicket(user, body = {}) {
  const res = await api().post('/api/tickets').set(auth(user.token)).send({
    title: 'Keyboard not working',
    description: 'Some keys on my keyboard do not respond at all.',
    priority: 'MEDIUM',
    ...body,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('tickets: visibility', () => {
  test('employee only sees own tickets', async () => {
    const res = await api().get('/api/tickets?limit=100').set(auth(andi.token));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((t) => t.createdBy.id === andi.user.id)).toBe(true);
  });

  test("employee gets 404 for someone else's ticket", async () => {
    const ticket = await createTicket(rina);
    const res = await api().get(`/api/tickets/${ticket.id}`).set(auth(andi.token));
    expect(res.status).toBe(404);
  });

  test('staff sees all tickets with pagination meta', async () => {
    const res = await api().get('/api/tickets?limit=2&page=1').set(auth(tech.token));
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(9);
  });

  test('filter by status and search by text', async () => {
    const res = await api().get('/api/tickets?status=OPEN&q=wifi').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.every((t) => t.status === 'OPEN')).toBe(true);
    expect(res.body.data.some((t) => /wifi/i.test(t.title))).toBe(true);
  });

  test('invalid query value gives 400', async () => {
    const res = await api().get('/api/tickets?status=DONE').set(auth(admin.token));
    expect(res.status).toBe(400);
  });
});

describe('tickets: full lifecycle', () => {
  test('OPEN -> IN_PROGRESS -> RESOLVED -> CLOSED with history', async () => {
    const ticket = await createTicket(andi);
    const path = `/api/tickets/${ticket.id}`;

    // technician starts work -> automatically assigned
    let res = await api().patch(`${path}/status`).set(auth(tech.token)).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(200);
    expect(res.body.data.assignedTo.id).toBe(tech.user.id);

    // reporter cannot resolve it themselves
    res = await api().patch(`${path}/status`).set(auth(andi.token)).send({ status: 'RESOLVED' });
    expect(res.status).toBe(403);

    res = await api().post(`${path}/comments`).set(auth(tech.token)).send({ body: 'Replaced the keyboard.' });
    expect(res.status).toBe(201);

    res = await api().patch(`${path}/status`).set(auth(tech.token)).send({ status: 'RESOLVED' });
    expect(res.status).toBe(200);
    expect(res.body.data.resolvedAt).not.toBeNull();

    // reporter confirms the fix
    res = await api().patch(`${path}/status`).set(auth(andi.token)).send({ status: 'CLOSED' });
    expect(res.status).toBe(200);

    // closed ticket is final
    res = await api().post(`${path}/comments`).set(auth(andi.token)).send({ body: 'one more thing' });
    expect(res.status).toBe(409);

    const detail = await api().get(path).set(auth(andi.token));
    const types = detail.body.data.events.map((e) => e.type);
    expect(types).toEqual(['CREATED', 'STATUS_CHANGED', 'ASSIGNED', 'COMMENTED', 'STATUS_CHANGED', 'STATUS_CHANGED']);
    expect(detail.body.data.comments).toHaveLength(1);
  });

  test('cannot skip from OPEN to RESOLVED', async () => {
    const ticket = await createTicket(andi);
    const res = await api().patch(`/api/tickets/${ticket.id}/status`).set(auth(tech.token)).send({ status: 'RESOLVED' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  test('reporter can edit only while OPEN', async () => {
    const ticket = await createTicket(andi);
    let res = await api().patch(`/api/tickets/${ticket.id}`).set(auth(andi.token)).send({ priority: 'HIGH' });
    expect(res.status).toBe(200);
    expect(res.body.data.priority).toBe('HIGH');

    await api().patch(`/api/tickets/${ticket.id}/status`).set(auth(tech.token)).send({ status: 'IN_PROGRESS' });
    res = await api().patch(`/api/tickets/${ticket.id}`).set(auth(andi.token)).send({ priority: 'LOW' });
    expect(res.status).toBe(403);
  });
});

describe('tickets: assignment and assets', () => {
  test('only staff can assign, and only to staff', async () => {
    const ticket = await createTicket(andi);
    const path = `/api/tickets/${ticket.id}/assign`;

    expect((await api().patch(path).set(auth(andi.token)).send({ assigneeId: tech.user.id })).status).toBe(403);
    expect((await api().patch(path).set(auth(admin.token)).send({ assigneeId: rina.user.id })).status).toBe(400);

    const res = await api().patch(path).set(auth(admin.token)).send({ assigneeId: tech.user.id });
    expect(res.status).toBe(200);
    expect(res.body.data.assignedTo.id).toBe(tech.user.id);
  });

  test("employee cannot link someone else's asset", async () => {
    const rinaLaptop = await prisma.asset.findUnique({ where: { assetTag: 'LPT-002' } });
    const res = await api().post('/api/tickets').set(auth(andi.token)).send({
      title: 'Borrowed laptop issue', description: 'Trying to report on a laptop that is not mine.', assetId: rinaLaptop.id,
    });
    expect(res.status).toBe(400);
  });
});

describe('dashboard', () => {
  test('staff gets global stats incl. workload and assets', async () => {
    const res = await api().get('/api/dashboard/stats').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.ticketsLast7Days).toHaveLength(7);
    expect(res.body.data.technicianWorkload.length).toBeGreaterThan(0);
    expect(res.body.data.assetsByStatus).toBeDefined();
  });

  test('employee gets only personal stats', async () => {
    const res = await api().get('/api/dashboard/stats').set(auth(andi.token));
    expect(res.status).toBe(200);
    expect(res.body.data.technicianWorkload).toBeUndefined();
    const total = Object.values(res.body.data.ticketsByStatus).reduce((a, b) => a + b, 0);
    const own = await prisma.ticket.count({ where: { createdById: andi.user.id } });
    expect(total).toBe(own);
  });
});

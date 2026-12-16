const { api, auth, login } = require('./helpers');
const prisma = require('../src/lib/prisma');

let admin, tech, andi;

beforeAll(async () => {
  [admin, tech, andi] = await Promise.all([login('admin'), login('tech'), login('andi')]);
});
afterAll(() => prisma.$disconnect());

describe('assets', () => {
  test('admin can create, update and delete an asset', async () => {
    let res = await api().post('/api/assets').set(auth(admin.token)).send({
      assetTag: 'lpt-900', name: 'Test Laptop', category: 'LAPTOP', assignedToId: andi.user.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.assetTag).toBe('LPT-900'); // normalised to upper case
    expect(res.body.data.status).toBe('IN_USE'); // assigned => in use
    const id = res.body.data.id;

    res = await api().patch(`/api/assets/${id}`).set(auth(admin.token)).send({ status: 'MAINTENANCE' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('MAINTENANCE');

    res = await api().delete(`/api/assets/${id}`).set(auth(admin.token));
    expect(res.status).toBe(204);
  });

  test('duplicate asset tag gives 409', async () => {
    const res = await api().post('/api/assets').set(auth(admin.token)).send({
      assetTag: 'LPT-001', name: 'Duplicate', category: 'LAPTOP',
    });
    expect(res.status).toBe(409);
  });

  test('retired asset cannot be assigned', async () => {
    const res = await api().post('/api/assets').set(auth(admin.token)).send({
      assetTag: 'LPT-901', name: 'Old', category: 'LAPTOP', status: 'RETIRED', assignedToId: andi.user.id,
    });
    expect(res.status).toBe(400);
  });

  test('technician can read but not create', async () => {
    expect((await api().get('/api/assets').set(auth(tech.token))).status).toBe(200);
    const res = await api().post('/api/assets').set(auth(tech.token)).send({ assetTag: 'X-1', name: 'X', category: 'OTHER' });
    expect(res.status).toBe(403);
  });

  test('employee only sees own assets', async () => {
    const res = await api().get('/api/assets').set(auth(andi.token));
    expect(res.status).toBe(200);
    expect(res.body.data.every((a) => a.assignedTo?.id === andi.user.id)).toBe(true);
  });

  test('search by tag works', async () => {
    const res = await api().get('/api/assets?q=srv').set(auth(admin.token));
    expect(res.body.data.map((a) => a.assetTag)).toContain('SRV-001');
  });
});

const { api, auth, login } = require('./helpers');
const prisma = require('../src/lib/prisma');

afterAll(() => prisma.$disconnect());

describe('auth', () => {
  test('login returns token and never the password hash', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'admin@helpdesk.local', password: 'Admin123!' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('ADMIN');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('wrong password gives 401 with a generic message', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'admin@helpdesk.local', password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('register always creates an EMPLOYEE', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'New Person', email: 'new.person@helpdesk.local', password: 'Secret123', role: 'ADMIN',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('EMPLOYEE');
  });

  test('duplicate email gives 409', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'Admin Again', email: 'admin@helpdesk.local', password: 'Secret123',
    });
    expect(res.status).toBe(409);
  });

  test('weak password gives 400 with field details', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Weak', email: 'weak@helpdesk.local', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('password');
  });

  test('protected route needs a token', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set(auth('not-a-token'))).status).toBe(401);
  });

  test('/me returns the logged-in user', async () => {
    const { token } = await login('tech');
    const res = await api().get('/api/auth/me').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('budi@helpdesk.local');
  });
});

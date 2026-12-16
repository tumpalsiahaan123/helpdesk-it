const request = require('supertest');
const app = require('../src/app');

const accounts = {
  admin: { email: 'admin@helpdesk.local', password: 'Admin123!' },
  tech: { email: 'budi@helpdesk.local', password: 'Tech123!' },
  tech2: { email: 'sari@helpdesk.local', password: 'Tech123!' },
  andi: { email: 'andi@helpdesk.local', password: 'Employee123!' },
  rina: { email: 'rina@helpdesk.local', password: 'Employee123!' },
};

async function login(who) {
  const res = await request(app).post('/api/auth/login').send(accounts[who]);
  if (res.status !== 200) throw new Error(`Login failed for ${who}: ${res.status}`);
  return { token: res.body.token, user: res.body.user };
}

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { api, auth, login };

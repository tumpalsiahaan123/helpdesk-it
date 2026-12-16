const jwt = require('jsonwebtoken');
const config = require('../config');
const prisma = require('../lib/prisma');
const { unauthorized, forbidden } = require('../lib/errors');

// Reads "Authorization: Bearer <token>", verifies it and loads the user.
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw unauthorized('Invalid or expired token');
  }

  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) throw unauthorized('User no longer active');

  req.user = user;
  next();
}

// Usage: requireRole('ADMIN') or requireRole('ADMIN', 'TECHNICIAN')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

const isStaff = (user) => user.role === 'ADMIN' || user.role === 'TECHNICIAN';

module.exports = { authenticate, requireRole, isStaff };

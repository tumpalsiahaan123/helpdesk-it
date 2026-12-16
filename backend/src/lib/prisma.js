const { PrismaClient } = require('@prisma/client');

// One shared Prisma client for the whole app (avoids opening many DB pools).
const prisma = new PrismaClient();

module.exports = prisma;

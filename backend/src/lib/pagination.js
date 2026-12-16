const { z } = require('zod');

// Shared query params for list endpoints: ?page=1&limit=10
const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

function toPrismaPage({ page, limit }) {
  return { skip: (page - 1) * limit, take: limit };
}

function buildMeta({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

module.exports = { paginationSchema, toPrismaPage, buildMeta };

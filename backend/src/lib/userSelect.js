// Fields of a user that are safe to return to clients (never the password hash).
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  isActive: true,
  createdAt: true,
};

const userSummarySelect = { id: true, name: true, email: true, role: true };

module.exports = { publicUserSelect, userSummarySelect };

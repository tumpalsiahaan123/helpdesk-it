const app = require('./app');
const config = require('./config');
const prisma = require('./lib/prisma');

const server = app.listen(config.port, () => {
  console.log(`HelpDesk IT API listening on port ${config.port} (${config.env})`);
});

// Graceful shutdown so Docker stop does not cut requests or leave DB connections open.
async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

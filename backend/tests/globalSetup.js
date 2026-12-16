const { execSync } = require('child_process');

// Before all tests: apply migrations to the TEST database and load fresh seed data.
module.exports = async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  // Safety net: the seed wipes tables, so refuse anything that is not a test database.
  const dbName = new URL(url).pathname.slice(1);
  if (!/test/i.test(dbName)) throw new Error(`Refusing to run tests on non-test database "${dbName}"`);

  const env = { ...process.env, DATABASE_URL: url };
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env });
  execSync('node prisma/seed.js', { stdio: 'inherit', env });
};

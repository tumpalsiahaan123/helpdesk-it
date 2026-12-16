// Takes README screenshots of the running app with a headless Chrome.
// Run it with scripts/take-screenshots.sh (uses the official Puppeteer Docker image).
let puppeteer;
try {
  puppeteer = require('puppeteer');
} catch {
  puppeteer = require('puppeteer-core'); // fallback when Chrome is installed locally
}

const BASE = process.env.APP_URL || 'http://127.0.0.1:8088';
const OUT = process.env.OUT_DIR || 'docs/screenshots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  const shot = async (name, path, opts = {}) => {
    if (path) await page.goto(BASE + path, { waitUntil: 'networkidle0' });
    await page.mouse.move(0, 0); // no hover tooltips in the picture
    await sleep(1800); // let charts finish their animation
    await page.screenshot({ path: `${OUT}/${name}.png`, ...opts });
    console.log(`saved ${OUT}/${name}.png`);
  };

  const loginAs = async (email, password) => {
    await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
    await page.type('#email', email);
    await page.type('#password', password);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form button.btn-primary')]);
  };

  await shot('01-login', '/login');

  await loginAs('admin@helpdesk.local', 'Admin123!');
  await shot('02-dashboard-admin', null);
  await shot('03-tickets', '/tickets');
  await shot('04-ticket-detail', '/tickets/3');
  await shot('05-assets', '/assets');
  await shot('06-users', '/users');

  await loginAs('andi@helpdesk.local', 'Employee123!');
  await shot('07-dashboard-employee', null);
  await page.goto(BASE + '/tickets?new=1', { waitUntil: 'networkidle0' });
  await page.type('input[placeholder^="e.g. Laptop"]', 'Mouse not detected');
  await page.type('textarea', 'My USB mouse is not detected since this morning.');
  await shot('08-new-ticket', null);

  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

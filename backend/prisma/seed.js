// Demo data so the app looks alive right after setup.
// Safe to run again: it wipes and recreates all demo data.
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

// d days and 2 hours before now (never in the future, whatever the server timezone)
const daysAgo = (d) => new Date(Date.now() - d * 86400000 - 2 * 3600000);
const hoursAfter = (date, h) => new Date(date.getTime() + h * 3600 * 1000);

async function main() {
  console.log('Clearing old data...');
  await prisma.ticketEvent.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.user.deleteMany();
  // Restart ids at 1 so demo ticket numbers stay the same (HD-1, HD-2, ...).
  for (const seq of ['users_id_seq', 'assets_id_seq', 'tickets_id_seq']) {
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE ${seq} RESTART WITH 1`);
  }

  console.log('Creating users...');
  const hash = (pw) => bcrypt.hash(pw, 10);
  const [adminPw, techPw, empPw] = await Promise.all([hash('Admin123!'), hash('Tech123!'), hash('Employee123!')]);

  const mk = (name, email, role, passwordHash, department) =>
    prisma.user.create({ data: { name, email, role, passwordHash, department } });

  const admin = await mk('Admin IT', 'admin@helpdesk.local', 'ADMIN', adminPw, 'IT');
  const budi = await mk('Budi Santoso', 'budi@helpdesk.local', 'TECHNICIAN', techPw, 'IT');
  const sari = await mk('Sari Wulandari', 'sari@helpdesk.local', 'TECHNICIAN', techPw, 'IT');
  const andi = await mk('Andi Pratama', 'andi@helpdesk.local', 'EMPLOYEE', empPw, 'Finance');
  const rina = await mk('Rina Hutapea', 'rina@helpdesk.local', 'EMPLOYEE', empPw, 'Marketing');
  const yoga = await mk('Yoga Siregar', 'yoga@helpdesk.local', 'EMPLOYEE', empPw, 'HR');

  console.log('Creating assets...');
  const asset = (data) => prisma.asset.create({ data });
  const lapAndi = await asset({ assetTag: 'LPT-001', name: 'Lenovo ThinkPad E14', category: 'LAPTOP', status: 'IN_USE', serialNumber: 'PF3K9A21', location: 'Floor 2 - Finance', purchaseDate: new Date('2024-02-10'), assignedToId: andi.id });
  const lapRina = await asset({ assetTag: 'LPT-002', name: 'Dell Latitude 5440', category: 'LAPTOP', status: 'IN_USE', serialNumber: 'DL5440X7', location: 'Floor 3 - Marketing', purchaseDate: new Date('2024-06-01'), assignedToId: rina.id });
  const pcYoga = await asset({ assetTag: 'PC-001', name: 'HP ProDesk 400 G9', category: 'DESKTOP', status: 'IN_USE', serialNumber: 'HPD400G9A', location: 'Floor 1 - HR', purchaseDate: new Date('2023-11-20'), assignedToId: yoga.id });
  const printer = await asset({ assetTag: 'PRN-001', name: 'Epson L6270 Printer', category: 'PRINTER', status: 'MAINTENANCE', location: 'Floor 2 - Shared', purchaseDate: new Date('2022-08-15'), notes: 'Paper jam often' });
  const server = await asset({ assetTag: 'SRV-001', name: 'Ubuntu File Server', category: 'SERVER', status: 'IN_USE', serialNumber: 'SRV-UB-24', location: 'Server Room', purchaseDate: new Date('2023-01-05') });
  const ap = await asset({ assetTag: 'NET-001', name: 'Ubiquiti UniFi AP Floor 3', category: 'NETWORK', status: 'IN_USE', location: 'Floor 3', purchaseDate: new Date('2023-03-12') });
  await asset({ assetTag: 'LPT-003', name: 'Lenovo ThinkPad E14 (spare)', category: 'LAPTOP', status: 'AVAILABLE', serialNumber: 'PF3K9B88', location: 'IT Storage', purchaseDate: new Date('2024-02-10') });
  await asset({ assetTag: 'PC-002', name: 'Old Dell OptiPlex 3020', category: 'DESKTOP', status: 'RETIRED', location: 'IT Storage', purchaseDate: new Date('2016-05-01') });

  console.log('Creating tickets...');
  // Helper that creates a ticket together with a realistic history.
  async function ticket({ title, description, priority, reporter, asset, createdDaysAgo, flow = [], comments = [] }) {
    const createdAt = daysAgo(createdDaysAgo);
    const events = [{ actorId: reporter.id, type: 'CREATED', toValue: 'OPEN', createdAt }];
    let status = 'OPEN';
    let assignedToId = null;
    let resolvedAt = null;
    let closedAt = null;

    for (const step of flow) {
      const at = hoursAfter(createdAt, step.afterHours);
      if (step.assign) {
        events.push({ actorId: step.by.id, type: 'ASSIGNED', toValue: String(step.assign.id), createdAt: at });
        assignedToId = step.assign.id;
      }
      if (step.status) {
        events.push({ actorId: step.by.id, type: 'STATUS_CHANGED', fromValue: status, toValue: step.status, createdAt: at });
        status = step.status;
        if (status === 'RESOLVED') resolvedAt = at;
        if (status === 'CLOSED') closedAt = at;
      }
    }

    // updatedAt = time of the last activity, so "Updated x ago" looks realistic
    const times = [...events.map((e) => e.createdAt), ...comments.map((c) => hoursAfter(createdAt, c.afterHours))];
    const updatedAt = new Date(Math.max(...times.map((t) => t.getTime())));

    return prisma.ticket.create({
      data: {
        title, description, priority, status, assignedToId, resolvedAt, closedAt, createdAt, updatedAt,
        createdById: reporter.id,
        assetId: asset?.id ?? null,
        events: { create: events },
        comments: {
          create: comments.map((c) => ({ authorId: c.by.id, body: c.body, createdAt: hoursAfter(createdAt, c.afterHours) })),
        },
      },
    });
  }

  await ticket({
    title: 'Laptop cannot connect to office WiFi',
    description: 'Since this morning my laptop shows "No internet, secured" on the office WiFi. Other devices work fine.',
    priority: 'HIGH', reporter: andi, asset: lapAndi, createdDaysAgo: 0,
  });
  await ticket({
    title: 'Printer on floor 2 keeps jamming',
    description: 'The shared printer jams every few pages. We need to print payroll documents today.',
    priority: 'MEDIUM', reporter: andi, asset: printer, createdDaysAgo: 1,
    flow: [{ by: budi, afterHours: 1, status: 'IN_PROGRESS', assign: budi }],
    comments: [{ by: budi, afterHours: 2, body: 'Cleaned the rollers, ordering a replacement pickup roller.' }],
  });
  await ticket({
    title: 'File server is very slow',
    description: 'Opening files from the shared drive takes more than 30 seconds for the whole marketing team.',
    priority: 'CRITICAL', reporter: rina, asset: server, createdDaysAgo: 2,
    flow: [{ by: admin, afterHours: 0.5, assign: sari }, { by: sari, afterHours: 1, status: 'IN_PROGRESS' }],
    comments: [
      { by: sari, afterHours: 1.5, body: 'Disk usage is at 97%. Cleaning old backups and checking disk health.' },
      { by: rina, afterHours: 3, body: 'Thanks, it is a bit better now but still slow.' },
    ],
  });
  await ticket({
    title: 'Request access to HR shared folder',
    description: 'I am a new HR staff member and need read/write access to the HR shared folder.',
    priority: 'LOW', reporter: yoga, asset: null, createdDaysAgo: 3,
  });
  await ticket({
    title: 'Outlook keeps asking for password',
    description: 'Outlook asks for my password every 10 minutes even though I type the correct one.',
    priority: 'MEDIUM', reporter: rina, asset: lapRina, createdDaysAgo: 4,
    flow: [{ by: budi, afterHours: 2, status: 'IN_PROGRESS', assign: budi }, { by: budi, afterHours: 5, status: 'RESOLVED' }],
    comments: [{ by: budi, afterHours: 5, body: 'Removed old saved credentials in Credential Manager and re-added the account.' }],
  });
  await ticket({
    title: 'Desktop very slow when starting up',
    description: 'My PC takes about 10 minutes to start every morning.',
    priority: 'MEDIUM', reporter: yoga, asset: pcYoga, createdDaysAgo: 5,
    flow: [
      { by: sari, afterHours: 3, status: 'IN_PROGRESS', assign: sari },
      { by: sari, afterHours: 20, status: 'RESOLVED' },
      { by: yoga, afterHours: 26, status: 'CLOSED' },
    ],
    comments: [{ by: sari, afterHours: 20, body: 'Disabled unnecessary startup apps and replaced HDD with SSD.' }],
  });
  await ticket({
    title: 'WiFi signal weak on floor 3',
    description: 'The WiFi signal in the meeting room on floor 3 drops often during video calls.',
    priority: 'HIGH', reporter: rina, asset: ap, createdDaysAgo: 6,
    flow: [
      { by: budi, afterHours: 1, status: 'IN_PROGRESS', assign: budi },
      { by: budi, afterHours: 8, status: 'RESOLVED' },
      { by: rina, afterHours: 30, status: 'CLOSED' },
    ],
    comments: [{ by: budi, afterHours: 8, body: 'Changed AP channel from 6 to 11 to avoid interference and updated firmware.' }],
  });
  await ticket({
    title: 'Install accounting software update',
    description: 'Please install the latest update of the accounting application on my laptop.',
    priority: 'LOW', reporter: andi, asset: lapAndi, createdDaysAgo: 8,
    flow: [{ by: sari, afterHours: 4, status: 'IN_PROGRESS', assign: sari }, { by: sari, afterHours: 6, status: 'RESOLVED' }, { by: andi, afterHours: 7, status: 'CLOSED' }],
  });
  await ticket({
    title: 'Monitor flickering',
    description: 'My second monitor flickers every few seconds.',
    priority: 'LOW', reporter: yoga, asset: pcYoga, createdDaysAgo: 0,
  });

  const counts = {
    users: await prisma.user.count(),
    assets: await prisma.asset.count(),
    tickets: await prisma.ticket.count(),
  };
  console.log('Seed done:', counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

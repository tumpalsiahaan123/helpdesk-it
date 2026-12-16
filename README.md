# HelpDesk IT

[![CI](https://github.com/tumpalsiahaan123/helpdesk-it/actions/workflows/ci.yml/badge.svg)](https://github.com/tumpalsiahaan123/helpdesk-it/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

A fullstack web application for an internal **IT support helpdesk**.
Employees report IT problems, technicians handle the tickets through a clear workflow,
and admins manage users and the company's IT assets (laptops, servers, printers, network devices).

![Admin dashboard](docs/screenshots/02-dashboard-admin.png)

## Why this project

Many small companies handle IT problems through chat messages, so requests get lost and nobody
knows who is working on what. HelpDesk IT turns every problem into a **ticket** with an owner,
a status, a history and a link to the affected device. It is the kind of internal tool a company
actually runs, and it covers the full stack: database design, a secured REST API, a React UI,
tests, containers and a CI pipeline.

## Features

**For employees**
- Report a problem and link it to one of their own devices
- Follow progress, chat with the technician in comments, confirm the fix or reopen it
- See only their own tickets and devices

**For technicians**
- Ticket queue with search, filters (status, priority, "assigned to me", "unassigned"), sorting and pagination
- Take a ticket (auto-assigned when work starts), move it through the workflow, reassign it
- Dashboard with workload per technician and the oldest waiting tickets

**For admins**
- Everything technicians can do, plus asset inventory CRUD and user management (roles, deactivate)

**Under the hood**
- **Ticket workflow as a state machine**: `OPEN → IN_PROGRESS → RESOLVED → CLOSED`, with cancel and reopen rules.
  Invalid jumps are rejected by the API (`409`), and the UI only shows the buttons that are allowed.
- **Audit trail**: every create, status change, assignment and comment is saved in `ticket_events`
- **Role-based access control** checked on the server. Other users' tickets return `404`, so IDs cannot be probed.
- **Optimistic concurrency**: two technicians changing the same ticket at once cannot overwrite each other
- **Validation** with zod and one consistent JSON error format
- **Security**: bcrypt hashing, JWT, helmet headers, login rate limiting, non-root containers, database not exposed
- **37 automated tests** (unit + API) against a real PostgreSQL test database, run in CI on every push

## Screenshots

| Login | Tickets |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Tickets](docs/screenshots/03-tickets.png) |
| **Ticket detail** (workflow, comments, activity) | **IT assets** |
| ![Ticket detail](docs/screenshots/04-ticket-detail.png) | ![Assets](docs/screenshots/05-assets.png) |
| **Employee dashboard** | **Report a problem** |
| ![Employee dashboard](docs/screenshots/07-dashboard-employee.png) | ![New ticket](docs/screenshots/08-new-ticket.png) |

Screenshots are generated automatically with `scripts/take-screenshots.sh` (headless Chrome via Puppeteer).

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>React SPA] -->|HTTP :8088| N[Nginx<br/>static files + reverse proxy]
    N -->|/api/*| A[Express API<br/>Node.js 22]
    A -->|Prisma ORM| D[(PostgreSQL 16)]
    subgraph Docker Compose
        N
        A
        D
    end
```

- **Nginx** serves the built React app and forwards `/api` to the backend, so the browser talks to one origin (no CORS setup needed).
- **Express API** is split into modules (`auth`, `users`, `assets`, `tickets`, `dashboard`), each with its own routes and zod schemas.
- **PostgreSQL** schema is managed with Prisma migrations, which run automatically when the API container starts.

### Data model

```mermaid
erDiagram
    USER ||--o{ TICKET : reports
    USER ||--o{ TICKET : "is assigned"
    USER ||--o{ ASSET : holds
    ASSET ||--o{ TICKET : "is affected by"
    TICKET ||--o{ COMMENT : has
    TICKET ||--o{ TICKET_EVENT : "history"
    USER ||--o{ COMMENT : writes
```

### Ticket workflow

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> IN_PROGRESS: technician starts
    OPEN --> CLOSED: reporter cancels
    IN_PROGRESS --> RESOLVED: technician fixes
    IN_PROGRESS --> OPEN: back to queue
    RESOLVED --> CLOSED: reporter confirms
    RESOLVED --> IN_PROGRESS: reopen
    CLOSED --> [*]
```

## Tech stack

| Layer      | Technology |
|------------|------------|
| Frontend   | React 19, Vite, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| Web server | Nginx (static files, SPA routing, reverse proxy, gzip, caching headers) |
| API        | Node.js 22, Express 5, zod, JSON Web Token, bcrypt, helmet |
| Database   | PostgreSQL 16, Prisma ORM (migrations, seed data) |
| Testing    | Jest, Supertest, Puppeteer (screenshots) |
| DevOps     | Docker Compose, multi-stage images, healthchecks, GitHub Actions, Dependabot |

## Quick start

Requirements: Docker with Docker Compose.

```bash
git clone git@github.com:tumpalsiahaan123/helpdesk-it.git && cd helpdesk-it
cp .env.example .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/; s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 24)/" .env
docker compose up -d --build --wait
docker compose exec api npm run seed        # demo data
```

Open **http://localhost:8088** (or `http://<server-ip>:8088`).

| Role       | Email                 | Password     |
|------------|-----------------------|--------------|
| Admin      | admin@helpdesk.local  | Admin123!    |
| Technician | budi@helpdesk.local   | Tech123!     |
| Employee   | andi@helpdesk.local   | Employee123! |

The login page has buttons that fill these in.

### Useful commands

```bash
docker compose --profile test run --rm api-test   # backend tests (separate test database)
bash scripts/smoke-test.sh                        # end-to-end check with curl
bash scripts/take-screenshots.sh                  # regenerate docs/screenshots
docker compose logs -f api                        # API logs
cd frontend && npm install && npm run dev         # frontend with hot reload (:5173, /api -> :3001)
```

## API overview

All endpoints except login, register and health need `Authorization: Bearer <token>`.

| Method | Endpoint                  | Who                    | Description |
|--------|---------------------------|------------------------|-------------|
| GET    | /api/health               | public                 | API + database health |
| POST   | /api/auth/register        | public                 | Create an employee account |
| POST   | /api/auth/login           | public                 | Get a JWT |
| GET    | /api/auth/me              | any                    | Current user |
| GET    | /api/users                | admin, technician      | List users (`?role=&q=&page=`) |
| POST   | /api/users                | admin                  | Create a user with any role |
| PATCH  | /api/users/:id            | admin                  | Change role, deactivate |
| GET    | /api/assets               | any (employee: own)    | List (`?q=&category=&status=&page=`) |
| GET    | /api/assets/:id           | any (employee: own)    | Detail with recent tickets |
| POST   | /api/assets               | admin                  | Create |
| PATCH  | /api/assets/:id           | admin                  | Update |
| DELETE | /api/assets/:id           | admin                  | Delete |
| GET    | /api/tickets              | any (employee: own)    | List (`?q=&status=&priority=&assignedTo=me&sort=&page=`) |
| GET    | /api/tickets/:id          | any (employee: own)    | Detail with comments and history |
| POST   | /api/tickets              | any                    | Report a problem |
| PATCH  | /api/tickets/:id          | reporter (OPEN), staff | Edit title, description, priority, asset |
| PATCH  | /api/tickets/:id/status   | staff, reporter*       | Move through the workflow |
| PATCH  | /api/tickets/:id/assign   | admin, technician      | Assign to a technician |
| POST   | /api/tickets/:id/comments | reporter, staff        | Add a comment |
| GET    | /api/dashboard/stats      | any (employee: own)    | Dashboard statistics |

\* The reporter may only cancel an `OPEN` ticket, or confirm / reopen a `RESOLVED` one.

Error format:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid input",
             "details": [{ "field": "password", "message": "Password must contain a number" }] } }
```

## Testing and CI/CD

- **Unit tests** for the workflow rules, **API tests** (Jest + Supertest) for auth, permissions, the full ticket lifecycle, assets and dashboard.
- Tests run against a **separate `helpdesk_test` database** that is migrated and seeded before every run, so demo data is never touched. A guard refuses to run if the database name does not contain "test".
- **GitHub Actions** on every push and pull request:
  1. Backend tests with a PostgreSQL service container
  2. Frontend production build
  3. Build the production Docker images, start the whole stack, seed it and run the smoke test through Nginx
- **Dependabot** groups minor and patch updates into one weekly pull request. Major upgrades
  (for example Prisma 7 or zod 4) are ignored on purpose and done manually, because they contain breaking changes.

## Production notes

- Multi-stage backend image: the `production` target has no dev dependencies and runs as the unprivileged `node` user.
- Database migrations run on container start (`prisma migrate deploy`).
- Healthchecks on all services; `depends_on: service_healthy` starts them in the right order.
- Only Nginx is published. The API listens on `127.0.0.1` only and PostgreSQL is not published at all.
- Secrets live in `.env` (git-ignored); `.env.example` documents them.
- Container logs are rotated (`max-size 10m`, 3 files).

## Project structure

```
helpdesk-it/
├── .github/
│   ├── workflows/ci.yml        # CI pipeline
│   └── dependabot.yml          # weekly dependency updates
├── docker-compose.yml          # db + api + web (+ api-test profile)
├── database/init/              # creates the test database on first start
├── docs/screenshots/           # README images (generated)
├── scripts/
│   ├── smoke-test.sh           # end-to-end check with curl
│   └── take-screenshots.sh     # headless Chrome screenshots
├── backend/
│   ├── Dockerfile              # targets: dev (tests) and production
│   ├── prisma/                 # schema.prisma, migrations, seed.js
│   ├── src/
│   │   ├── app.js              # Express app: middleware + routes
│   │   ├── server.js           # HTTP server, graceful shutdown
│   │   ├── middleware/         # JWT auth + roles, validation, error handler
│   │   ├── lib/                # Prisma client, errors, pagination
│   │   └── modules/            # auth, users, assets, tickets, dashboard
│   └── tests/                  # unit + API tests
└── frontend/
    ├── Dockerfile              # build with Node, serve with Nginx
    ├── nginx.conf              # SPA routing + /api reverse proxy
    └── src/
        ├── api/client.js       # fetch wrapper with JWT
        ├── context/            # AuthContext
        ├── components/         # Layout, badges, modal, pagination
        ├── lib/                # formatters, workflow rules, useDebounce
        └── pages/              # Dashboard, Tickets, TicketDetail, Assets, Users, Login
```

## Challenges and what I learned

- **Keeping business rules in one place.** The ticket workflow is a small pure module (`ticket.workflow.js`) with its own unit tests. The UI mirrors it only to hide buttons; the API is the source of truth.
- **Race conditions.** A status change uses `updateMany ... WHERE status = <old status>` inside a transaction, so if two people act at the same time the second one gets `409 Conflict` instead of silently overwriting.
- **Safe tests.** Tests use their own database, and a guard stops them from ever running against a non-test database, because the seed step wipes tables.
- **Express 5 changes.** `req.query` became read-only, so validated query parameters are stored in `req.validated` instead.
- **Small, secure images.** Splitting the Dockerfile into `dev` and `production` targets removed test tooling from the running image and lets CI and local tests use the same `dev` image.
- **CI needs its own environment.** `prisma validate` failed in GitHub Actions because `DATABASE_URL` was missing, fixed by giving that step a dummy value.
- **Dependency upgrades.** Dependabot opened major upgrades (Prisma 7, zod 4) that break the build, so major versions are now ignored and upgraded deliberately.

## Possible next steps

- Email or Telegram notifications when a ticket is assigned or resolved
- File attachments (screenshots of the error) on tickets
- SLA timers per priority and an "overdue" badge
- Refresh tokens and HTTPS with a real domain

## Author

**Tumpal Pandapotan Siahaan** · D3 Teknologi Komputer · [GitHub](https://github.com/tumpalsiahaan123)

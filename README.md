# HelpDesk IT

A fullstack web application for an internal **IT support helpdesk**: employees report IT problems,
technicians handle tickets through a clear workflow, and admins manage the company's IT assets.

> Status: **Phase 2 — Backend API + React frontend** (CI and production hardening come next).

## Features

### Frontend

- **React 19 + Vite** single-page app styled with **Tailwind CSS**
- **Role-aware UI**: menus, buttons and pages change per role (admin / technician / employee)
- **Dashboard** with charts (Recharts): tickets per day, tickets by status, technician workload
- **Tickets**: search (debounced), filters kept in the URL, sorting, pagination, create in a modal
- **Ticket detail**: workflow buttons, assign to technician, comments, activity timeline
- **Assets** CRUD (admin) and "My devices" (employee); **Users** management (admin)
- **TanStack Query** for server state (caching, loading/error states, cache invalidation)
- Route protection, automatic logout on expired token, lazy-loaded pages (code splitting)
- Served by **Nginx**, which also proxies `/api` to the backend (one origin, no CORS issues)

### Backend

- **JWT authentication** with 3 roles: `ADMIN`, `TECHNICIAN`, `EMPLOYEE`
- **Role-based access**: employees only see their own tickets and assets (404 for others, so IDs cannot be probed)
- **Ticket workflow** as a small state machine: `OPEN → IN_PROGRESS → RESOLVED → CLOSED`
  (reopen and cancel rules, invalid jumps rejected with `409`)
- **Audit trail**: every create / status change / assignment / comment is stored in `ticket_events`
- **Comments** on tickets, **assignment** to technicians (auto-assign when a technician starts a ticket)
- **IT asset inventory** (laptops, servers, printers, network devices) linked to tickets
- **Dashboard statistics**: tickets per status/priority, last 7 days, average resolution time, technician workload
- **Search, filters, sorting and pagination** on all list endpoints
- **Input validation** with zod and consistent JSON errors
- **Security**: bcrypt password hashing, helmet headers, login rate limiting, no DB port exposed
- **37 automated tests** (Jest + Supertest) running against a separate test database

## Tech stack

| Layer    | Technology                                  |
|----------|---------------------------------------------|
| Frontend | React 19, Vite, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| Web server | Nginx (static files + reverse proxy `/api`) |
| API      | Node.js 22, Express 5                       |
| Database | PostgreSQL 16, Prisma ORM (migrations, seed)|
| Auth     | JSON Web Token, bcrypt                      |
| Testing  | Jest, Supertest                             |
| Runtime  | Docker Compose                              |

## Quick start

    cp .env.example .env
    # put random values in .env (openssl rand -hex 24)
    docker compose up -d --build
    docker compose exec api npm run seed     # demo data
    docker compose exec api npm test         # run tests
    ./scripts/smoke-test.sh                  # end-to-end check

Web app: `http://<server-ip>:8088` · API (local only): `http://127.0.0.1:3001/api`

### Frontend development (hot reload)

    cd frontend && npm install && npm run dev   # http://localhost:5173, /api proxied to :3001

### Demo accounts

| Role       | Email                 | Password     |
|------------|-----------------------|--------------|
| Admin      | admin@helpdesk.local  | Admin123!    |
| Technician | budi@helpdesk.local   | Tech123!     |
| Employee   | andi@helpdesk.local   | Employee123! |

## API overview

All endpoints except login/register/health need `Authorization: Bearer <token>`.

| Method | Endpoint                     | Who                    | Description                          |
|--------|------------------------------|------------------------|--------------------------------------|
| GET    | /api/health                  | public                 | API + database health                |
| POST   | /api/auth/register           | public                 | Create an employee account           |
| POST   | /api/auth/login              | public                 | Get a JWT                            |
| GET    | /api/auth/me                 | any                    | Current user                         |
| GET    | /api/users                   | admin, technician      | List users (`?role=&q=`)             |
| POST   | /api/users                   | admin                  | Create user with any role            |
| PATCH  | /api/users/:id               | admin                  | Change role / deactivate             |
| GET    | /api/assets                  | any (employee: own)    | List (`?q=&category=&status=&page=`) |
| GET    | /api/assets/:id              | any (employee: own)    | Detail + recent tickets              |
| POST   | /api/assets                  | admin                  | Create asset                         |
| PATCH  | /api/assets/:id              | admin                  | Update asset                         |
| DELETE | /api/assets/:id              | admin                  | Delete asset                         |
| GET    | /api/tickets                 | any (employee: own)    | List (`?q=&status=&priority=&assignedTo=me&sort=`) |
| GET    | /api/tickets/:id             | any (employee: own)    | Detail with comments and history     |
| POST   | /api/tickets                 | any                    | Report a problem                     |
| PATCH  | /api/tickets/:id             | reporter (OPEN), staff | Edit title/description/priority      |
| PATCH  | /api/tickets/:id/status      | staff, reporter*       | Move through the workflow            |
| PATCH  | /api/tickets/:id/assign      | admin, technician      | Assign to a technician               |
| POST   | /api/tickets/:id/comments    | reporter, staff        | Add a comment                        |
| GET    | /api/dashboard/stats         | any (employee: own)    | Statistics for the dashboard         |

\* The reporter may only cancel an `OPEN` ticket, or confirm/reopen a `RESOLVED` one.

### Ticket workflow

    OPEN ──> IN_PROGRESS ──> RESOLVED ──> CLOSED
     │  <──────┘   ^             │
     │             └──(reopen)───┘
     └──(cancel by reporter)──────────────> CLOSED

### Error format

    { "error": { "code": "VALIDATION_ERROR", "message": "Invalid input",
                 "details": [{ "field": "password", "message": "Password must contain a number" }] } }

## Project structure

    helpdesk-it/
    ├── docker-compose.yml        # db + api + web
    ├── frontend/
    │   ├── Dockerfile            # build with Node, serve with Nginx
    │   ├── nginx.conf            # SPA routing + /api reverse proxy
    │   └── src/
    │       ├── api/client.js     # fetch wrapper with JWT
    │       ├── context/          # AuthContext (login state)
    │       ├── components/       # Layout, badges, modal, pagination...
    │       ├── lib/              # formatters, workflow rules, useDebounce
    │       └── pages/            # Dashboard, Tickets, TicketDetail, Assets, Users, Login
    ├── database/init/            # creates the test database on first start
    ├── scripts/smoke-test.sh     # end-to-end check with curl
    └── backend/
        ├── prisma/               # schema.prisma, migrations, seed.js
        ├── src/
        │   ├── app.js            # Express app (middleware + routes)
        │   ├── server.js         # starts HTTP server, graceful shutdown
        │   ├── middleware/       # auth (JWT + roles), validation, error handler
        │   ├── lib/              # prisma client, errors, pagination
        │   └── modules/          # auth, users, assets, tickets, dashboard
        └── tests/                # unit + API tests

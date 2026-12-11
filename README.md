# BotServer

Monorepo with a **Node.js + PostgreSQL** API and a **Next.js** frontend.

## Structure

```
backend/          Express API (routes → controllers → services → PostgreSQL)
frontend/         Next.js App Router (components, lib/api)
backend/sql/      Database schema (reference + manual apply)
```

## Prerequisites

Install **PostgreSQL** locally (no Docker). On Windows you can use the [PostgreSQL installer](https://www.postgresql.org/download/windows/) or `winget install PostgreSQL.PostgreSQL.17`.

Ensure the server is running and set credentials in `backend/.env`.

## Quick start

1. **Database** (creates DB if missing + runs migrations):

   ```bash
   cp backend/.env.example backend/.env
   # Edit PGPASSWORD / PGUSER for your local Postgres
   npm run db:init --prefix backend
   ```

2. **Backend**:

   ```bash
   npm run dev:backend
   ```

   API: `http://localhost:4000/api`

3. **Frontend**:

   ```bash
   cp frontend/.env.local.example frontend/.env.local
   npm run dev:frontend
   ```

   App: `http://localhost:3000`

## Production (built frontend + API)

1. Set `backend/.env` for your public/LAN IP: `HOST=0.0.0.0`, `NODE_ENV=production`, `CORS_ORIGIN=http://<host>:3000`, `PUBLIC_API_URL=http://<host>:4000/api`, and a strong `JWT_SECRET`.

2. Set `frontend/.env.local` before building (baked into the client):

   ```bash
   NEXT_PUBLIC_API_URL=http://<host>:4000/api
   ```

3. Build and run with [PM2](https://pm2.keymetrics.io/):

   ```bash
   npm run db:init
   npm run build
   npm install -g pm2
   npm run start:prod
   pm2 save
   pm2 startup   # optional: start on boot
   ```

   - UI: `http://<host>:3000`
   - API: `http://<host>:4000/api`

   Stop: `npm run stop:prod`. Logs: `npm run logs:prod`.

   Stop dev servers first if ports 3000/4000 are in use.

## Auth bootstrap

Create the **first super admin** (once):

```bash
cd backend
npm run create-admin -- --email admin@example.com --name "Super Admin" --password "yourpassword"
```

Sign in at `http://localhost:3000/login`, then open **Admin** to create additional admins and users.

## API

| Method | Path                | Auth   | Description              |
|--------|---------------------|--------|--------------------------|
| GET    | `/api/health`       | —      | Health + DB status       |
| POST   | `/api/auth/login`   | —      | Login                    |
| GET    | `/api/auth/me`      | Bearer | Current user             |
| GET    | `/api/admin/users`  | Admin  | List users               |
| POST   | `/api/admin/users`  | Admin  | Create admin/user        |

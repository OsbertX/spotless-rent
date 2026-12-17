# SpotlessRent

A Ghana-focused rental marketplace designed to connect tenants directly with verified landlords and reduce rental fraud.

## MVP architecture

- **Mobile:** React Native (planned)
- **API:** Node.js, Express, TypeScript
- **Database:** PostgreSQL + PostGIS
- **AI services:** Python (planned)
- **Authentication:** JWT access tokens

## Repository layout

```
apps/
  api/                 Express + TypeScript REST API
    src/
      config/
      middleware/
      routes/
      server.ts
    database/
      schema.sql
    package.json
    tsconfig.json
  mobile/              React Native application (next milestone)
.env.example
.gitignore
docker-compose.yml
```

## Getting started

### Requirements

- Node.js 20+
- npm 10+
- Docker Desktop (recommended) or PostgreSQL 16 with PostGIS

### 1. Configure environment

Copy `.env.example` to `.env` in the repository root and set a strong `JWT_SECRET`.

### 2. Start PostgreSQL

```bash
docker compose up -d db
```

The database container initializes the schema from `apps/api/database/schema.sql` on first creation.

### 3. Install and run the API

```bash
cd apps/api
npm install
npm run dev
```

The API listens on `http://localhost:4000` by default. Check `GET /api/v1/health`.

## Initial API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Service health check |

Authentication, user accounts, property listings, verification, search and payments will be delivered incrementally. Payment and escrow flows must use a licensed payment provider; this starter does not collect or hold funds.

## Environment variables

See [.env.example](.env.example).

## Development principles

- Validate all external input.
- Never commit secrets or real customer data.
- Store password hashes, never plaintext passwords.
- Enforce authorization on the server, not only in the mobile app.
- Keep payment provider credentials server-side.
- Treat property and landlord verification as explicit workflows, not assumed facts.

## Status

**Milestone 1:** Repository foundation and API health endpoint.

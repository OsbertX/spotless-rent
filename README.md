# SpotlessRent

Ghana-focused rental marketplace with multi-layer property evidence, fraud screening and protected viewing workflow.

## Stack
- API: Node.js, Express, TypeScript, PostgreSQL + PostGIS.
- AI service: Python FastAPI, pHash image similarity and rule-based suspicious-message screening.
- Security: bcrypt, JWT, role-based authorization, Helmet, rate limiting and signed one-time QR tokens.
- Escrow: simulated state transitions only; no real funds are collected or held.

## Run
1. Install Node.js 20+, Docker Desktop and Python 3.12+.
2. Copy .env.example to .env and set two different random secrets of at least 32 characters.
3. Run docker compose up -d db ai.
4. In apps/api run npm install and npm run dev.
5. API listens on port 4000; health endpoint is GET /api/v1/health.
6. For local AI development run pip install -r services/ai/requirements.txt and uvicorn main:app --reload --port 8000 from services/ai.

## API
Authentication: POST /api/v1/auth/register, POST /api/v1/auth/login, GET /api/v1/auth/me.
Properties: GET and POST /api/v1/properties.
Verification: POST /api/v1/verification/identity, POST /api/v1/verification/property/:id/location.
Bookings: POST /api/v1/bookings, POST /api/v1/bookings/:id/accept, POST /api/v1/bookings/:id/simulate-payment, POST /api/v1/bookings/:id/qr, POST /api/v1/bookings/:id/check-in, POST /api/v1/bookings/:id/refund-simulation.
Fraud: POST /api/v1/fraud/message-check. Admin: GET /api/v1/admin/fraud-flags, PATCH /api/v1/admin/properties/:id.

## Trust boundaries
GPS/GhanaPostGPS consistency is evidence, not proof of ownership or immunity from spoofing. Identity review does not establish property ownership or authority to rent. QR check-in records a tokenized event only. AI flags are advisory. Escrow is simulated; the prototype does not collect, hold or release actual Mobile Money. Production requires provider integrations, privacy/legal review, persistent object storage, migrations, automated tests and security review.

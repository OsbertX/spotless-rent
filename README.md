# SpotlessRent

A Ghana-focused rental marketplace connecting prospective tenants directly with landlords and authorized representatives, supported by multi-layer property evidence and fraud screening.

## Stack
- Mobile starter: Expo / React Native / TypeScript.
- API: Node.js 20+, Express and TypeScript.
- Database: PostgreSQL + PostGIS.
- AI service: Python FastAPI, perceptual image hashing and rule-based suspicious-message screening.
- Security: bcrypt password hashing, JWT authentication, role checks, Helmet, rate limiting and signed, expiring, one-time QR tokens.

## Run locally
1. Install Node.js 20+, Docker Desktop and Python 3.12+.
2. Copy .env.example to .env. Replace JWT_SECRET and QR_TOKEN_SECRET with two different random values of at least 32 characters.
3. Run docker compose up -d db ai.
4. From apps/api run npm install and npm run dev.
5. API listens on port 4000; health endpoint is GET /api/v1/health.
6. For mobile, from apps/mobile run npm install and npx expo start. Set EXPO_PUBLIC_API_URL to an address reachable by the device; a physical phone cannot use localhost to reach your computer.
7. For local AI development, from services/ai run pip install -r requirements.txt and uvicorn main:app --reload --port 8000.

## API endpoints
- Authentication: POST /api/v1/auth/register, POST /api/v1/auth/login, GET /api/v1/auth/me.
- Property discovery and listing: GET /api/v1/properties, POST /api/v1/properties.
- Verification: POST /api/v1/verification/identity, POST /api/v1/verification/property/:id/location.
- Bookings and simulated escrow: POST /api/v1/bookings, POST /api/v1/bookings/:id/accept, POST /api/v1/bookings/:id/simulate-payment, POST /api/v1/bookings/:id/qr, POST /api/v1/bookings/:id/check-in, POST /api/v1/bookings/:id/refund-simulation.
- Fraud and messaging: POST /api/v1/fraud/message-check, POST /api/v1/fraud/image-check, POST /api/v1/messages, GET /api/v1/properties/:id/messages.
- Reviews and reports: POST /api/v1/properties/:id/reviews, GET /api/v1/properties/:id/reviews, POST /api/v1/properties/:id/report.
- Administration: GET /api/v1/admin/fraud-flags, PATCH /api/v1/admin/identity/:id, PATCH /api/v1/admin/property-checks/:id, PATCH /api/v1/admin/properties/:id.

Protected endpoints require Authorization: Bearer <JWT>. Registration returns a JWT. Landlord and agent listings remain pending until administrator review. Publishing requires verified advertiser identity, reviewed location evidence and at least one property image.

## Trust boundaries and prototype limits
- GPS/GhanaPostGPS consistency is location evidence, not proof of ownership or immunity from spoofing. GhanaPostGPS is stored as an address reference; live authoritative address validation is not yet integrated.
- Identity submission is a review workflow, not a live Ghana Card/NIA verification integration. Identity verification does not prove property ownership or authority to rent.
- The QR flow requires a landlord-issued, expiring token and tenant check-in. It records a check-in event; it does not prove the property is genuine or the inspection satisfactory.
- AI screening is advisory. The current message classifier is rule-based, and the image-hash service uses in-memory prototype storage. False positives and false negatives are possible.
- Escrow is simulated only. No real Mobile Money funds are collected, held or released. Production requires a licensed provider integration, legal review and compliance controls.
- The mobile app is currently a property-discovery starter; camera-only property capture, full authentication screens, landlord workflows, QR scanning and admin screens remain to be built.
- Run typechecking, database integration tests, security tests and device testing before demonstration or deployment. Existing Postgres volumes need a proper migration when schema changes; the init SQL runs only on a fresh database volume.

## Privacy and security
Do not commit secrets or real customer data. Minimize identity data, protect verification evidence, enforce authorization on the server and require human review of automated flags.

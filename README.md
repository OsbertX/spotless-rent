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
2. Copy .env.example to .env. Replace JWT_SECRET, QR_TOKEN_SECRET and CAPTURE_TOKEN_SECRET with three different random values of at least 32 characters.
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
- GPS/GhanaPostGPS consistency is location evidence, not proof of ownership or immunity from spoofing. GhanaPostGPS codes are resolved through the configured AfriHex registry-backed API and compared with captured coordinates (250 m tolerance). AfriHex is a third-party provider, not the GhanaPostGPS operator; address resolution does not establish property ownership.
- NIA biometric verification is routed through a configurable private adapter gateway. NIA's integration contract and credentials require formal onboarding; without them, identity verification fails closed and cannot be marked as provider-verified. No Ghana Card image is collected. Identity verification does not prove property ownership or authority to rent.
- The QR flow requires a landlord-issued, expiring token and tenant check-in. It records a check-in event; it does not prove the property is genuine or the inspection satisfactory.
- AI screening is advisory. The message classifier is rule-based; perceptual hashes are persisted in PostgreSQL and compared across all property accounts. Captured image files are stored in the API uploads volume. False positives and false negatives are possible.
- Paystack test-mode checkout and server-side verification/webhooks/refund requests are integrated. Test keys are mandatory. Payments settle to the merchant account, not a legally segregated escrow; the internal ledger is conditional workflow only. No real funds can be moved with this code.
- The mobile app includes tenant, landlord and admin workspaces, camera-only capture flow, QR scanning, Paystack checkout and NIA verification-session screens. Device testing and complete end-to-end QA remain required.
- For an existing database, apply both migrations from apps/api in order: `psql "$DATABASE_URL" -f database/migrations/002_trust_integrations.sql` then `psql "$DATABASE_URL" -f database/migrations/003_payment_checkout_idempotency.sql`. Fresh Docker volumes run both migrations automatically. The payment checkout migration stores the hosted checkout URL/access code so retrying payment initialization reuses the existing checkout. Run API/mobile tests, typechecks and Python tests before demonstration. Test on a physical Android/iOS device.

## Privacy and security
Do not commit secrets or real customer data. Minimize identity data, protect verification evidence, enforce authorization on the server and require human review of automated flags.

## External integration setup
- **GhanaPostGPS registry lookup:** create an AfriHex developer key and set `AFRIHEX_API_KEY`; requests remain server-side. The provider's lookup API resolves GhanaPostGPS codes to coordinates. It is not an official GhanaPostGPS-operated API.
- **NIA IVSP:** NIA requires institutional onboarding, supporting documents, technical setup and a signed agreement before access is granted. The mobile flow uses a private adapter contract at `NIA_IVSP_ADAPTER_URL`; implement that gateway against the exact contract NIA issues to SpotlessRent. No card-photo/manual visual verification fallback is provided.
- **Paystack:** create a Paystack account, enable Test Mode, set `PAYSTACK_SECRET_KEY=sk_test_...` and `PAYSTACK_WEBHOOK_SECRET`. Register `POST /api/v1/webhooks/paystack` as the test webhook URL. The app opens the hosted authorization URL and verifies the reference server-side.
- **Camera uploads:** the API writes image files under `apps/api/uploads`; keep that directory on a persistent volume and move to private object storage before multi-instance production.
- **Secrets:** use distinct random values for JWT, QR and camera capture secrets. Never commit real keys.

NIA adapter callbacks are accepted at `POST /api/v1/webhooks/nia-ivsp` and must include an HMAC-SHA256 hex signature in `x-nia-signature` over the raw JSON request body.

## Administrator account setup

Admin accounts cannot self-register through the mobile app. Create the account as a normal user, then promote it through a trusted database administrator session using `UPDATE users SET role='admin' WHERE email=LOWER('admin@example.com');`. Replace the example address with the account's email and confirm exactly one row was updated. Never expose this operation through a public API. Admin-only mobile routes require the resulting `admin` role.

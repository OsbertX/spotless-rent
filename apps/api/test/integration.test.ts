import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const enabled = process.env.SPOTLESSRENT_INTEGRATION === "1";

test("PostGIS-backed API integration: auth, roles, property and booking lifecycle", { skip: !enabled }, async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL ??= "postgresql://spotlessrent:spotlessrent_test@127.0.0.1:5432/spotlessrent_test";
  process.env.JWT_SECRET ??= "integration-test-jwt-secret-32-characters-minimum";
  process.env.QR_TOKEN_SECRET ??= "integration-test-qr-secret-32-characters-minimum";
  process.env.CAPTURE_TOKEN_SECRET ??= "integration-test-capture-secret-32-characters-minimum";
  process.env.AI_SERVICE_URL ??= "http://127.0.0.1:1";
  process.env.CORS_ORIGIN ??= "http://localhost:8081";

  const [{ app }, { db }] = await Promise.all([
    import("../src/app"),
    import("../src/config/db")
  ]);

  const schemaPath = path.resolve(process.cwd(), "database/schema.sql");
  const migration2Path = path.resolve(process.cwd(), "database/migrations/002_trust_integrations.sql");
  const migration3Path = path.resolve(process.cwd(), "database/migrations/003_payment_checkout_idempotency.sql");
  const schema = await readFile(schemaPath, "utf8");
  const migration2 = await readFile(migration2Path, "utf8");
  const migration3 = await readFile(migration3Path, "utf8");

  let server: ReturnType<typeof app.listen> | undefined;
  try {
    await db.query(schema);
    await db.query(migration2);
    await db.query(migration3);
    await db.query("TRUNCATE payment_provider_events, escrow_disputes, escrow_transactions, bookings, property_capture_sessions, property_verification_checks, property_images, identity_verifications, fraud_flags, reviews, reports, audit_logs, messages, properties, users RESTART IDENTITY CASCADE");

    server = app.listen(0);
    await new Promise<void>((resolve, reject) => {
      server!.once("listening", resolve);
      server!.once("error", reject);
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const base = `http://127.0.0.1:${address.port}/api/v1`;
    const request = async (route: string, method = "GET", body?: unknown, token?: string) => {
      const response = await fetch(base + route, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      return { status: response.status, body: await response.json() as any };
    };
    const suffix = randomUUID().slice(0, 8);
    const register = async (role: "tenant" | "landlord" | "agent", label: string) => {
      const result = await request("/auth/register", "POST", {
        fullName: `Integration ${label}`,
        email: `${label}-${suffix}@example.test`,
        phone: `+23320${Math.floor(1000000 + Math.random() * 8999999)}`,
        password: "IntegrationPassword!2026",
        role
      });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      return result.body.data;
    };

    const tenant = await register("tenant", "tenant");
    const landlord = await register("landlord", "landlord");

    const login = await request("/auth/login", "POST", {
      email: `tenant-${suffix}@example.test`,
      password: "IntegrationPassword!2026"
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.role, "tenant");

    const me = await request("/auth/me", "GET", undefined, tenant.token);
    assert.equal(me.status, 200);
    assert.equal(me.body.data.id, tenant.user.id);

    const forbiddenProperty = await request("/properties", "POST", {
      title: "Tenant should not list this",
      description: "This payload is long enough to pass basic validation.",
      propertyType: "apartment", bedrooms: 2, bathrooms: 1, rentAmount: 1200,
      region: "Greater Accra", city: "Accra", ghanaPostGps: "GA-123-4567",
      latitude: 5.6037, longitude: -0.187
    }, tenant.token);
    assert.equal(forbiddenProperty.status, 403);

    const created = await request("/properties", "POST", {
      title: "Integration test apartment",
      description: "A realistic test property used to verify the booking workflow.",
      propertyType: "apartment", bedrooms: 2, bathrooms: 1, rentAmount: 1200,
      rentPeriod: "month", region: "Greater Accra", city: "Accra",
      area: "Osu", ghanaPostGps: "GA-123-4567",
      latitude: 5.6037, longitude: -0.187, images: []
    }, landlord.token);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.status, "pending_review");

    const stored = await db.query("SELECT status FROM properties WHERE id=$1", [created.body.data.id]);
    assert.equal(stored.rows[0].status, "pending_review");

    await db.query("UPDATE properties SET status='published' WHERE id=$1", [created.body.data.id]);
    const booking = await request("/bookings", "POST", {
      propertyId: created.body.data.id,
      scheduledAt: new Date(Date.now() + 86400000).toISOString()
    }, tenant.token);
    assert.equal(booking.status, 201, JSON.stringify(booking.body));
    assert.equal(booking.body.data.status, "requested");

    const accepted = await request(`/bookings/${booking.body.data.id}/accept`, "POST", {}, landlord.token);
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    assert.equal(accepted.body.data.status, "pending_payment");

    const storedBooking = await db.query(
      "SELECT b.status, e.status AS payment_status FROM bookings b JOIN escrow_transactions e ON e.booking_id=b.id WHERE b.id=$1",
      [booking.body.data.id]
    );
    assert.equal(storedBooking.rows[0].status, "accepted");
    assert.equal(storedBooking.rows[0].payment_status, "pending_payment");
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
    await db.end();
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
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
  process.env.PAYSTACK_SECRET_KEY = "sk_test_spotlessrent_integration_only";
  process.env.PAYSTACK_WEBHOOK_SECRET = "spotlessrent-paystack-webhook-test-secret";
  process.env.NIA_IVSP_WEBHOOK_SECRET = "spotlessrent-nia-webhook-test-secret";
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

    const adminHash = await (await import("bcryptjs")).default.hash("IntegrationAdminPassword!2026", 12);
    const admin = await db.query(
      "INSERT INTO users(full_name,email,phone,password_hash,role) VALUES($1,$2,$3,$4,'admin') RETURNING id",
      ["Integration Admin", `admin-${suffix}@example.test`, `+23324${Math.floor(1000000 + Math.random() * 8999999)}`, adminHash]
    );
    const adminToken = (await request("/auth/login", "POST", {
      email: `admin-${suffix}@example.test`,
      password: "IntegrationAdminPassword!2026"
    })).body.data.token;

    const blockedPublish = await request(`/admin/properties/${created.body.data.id}`, "PATCH", { status: "published" }, adminToken);
    assert.equal(blockedPublish.status, 409);

    await db.query("UPDATE users SET identity_status='verified' WHERE id=$1", [landlord.user.id]);
    const locationCheck = await db.query(
      "INSERT INTO property_verification_checks(property_id,check_type,status,evidence) VALUES($1,'location_consistency','verified','{}'::jsonb) RETURNING id",
      [created.body.data.id]
    );
    const stillBlocked = await request(`/admin/properties/${created.body.data.id}`, "PATCH", { status: "published" }, adminToken);
    assert.equal(stillBlocked.status, 409);

    await db.query(
      "INSERT INTO property_images(property_id,image_url) VALUES($1,$2)",
      [created.body.data.id, "https://example.test/integration-property.jpg"]
    );
    const published = await request(`/admin/properties/${created.body.data.id}`, "PATCH", { status: "published" }, adminToken);
    assert.equal(published.status, 200, JSON.stringify(published.body));
    assert.equal(published.body.data.status, "published");

    const rollbackBookingId = randomUUID();
    await db.query(
      "INSERT INTO bookings(id,property_id,tenant_id,landlord_id,scheduled_at) VALUES($1,$2,$3,$4,$5)",
      [rollbackBookingId, created.body.data.id, tenant.user.id, landlord.user.id, new Date(Date.now() + 172800000).toISOString()]
    );
    await db.query("CREATE OR REPLACE FUNCTION integration_reject_escrow_insert() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''forced integration failure''; END;'");
    await db.query(`CREATE TRIGGER integration_reject_escrow_insert BEFORE INSERT ON escrow_transactions FOR EACH ROW WHEN (NEW.booking_id = '${rollbackBookingId}'::uuid) EXECUTE FUNCTION integration_reject_escrow_insert()`);
    let failedAcceptance;
    try {
      failedAcceptance = await request(`/bookings/${rollbackBookingId}/accept`, "POST", {}, landlord.token);
    } finally {
      await db.query("DROP TRIGGER IF EXISTS integration_reject_escrow_insert ON escrow_transactions");
      await db.query("DROP FUNCTION IF EXISTS integration_reject_escrow_insert()");
    }
    assert.equal(failedAcceptance?.status, 500);
    const rolledBackBooking = await db.query("SELECT status FROM bookings WHERE id=$1", [rollbackBookingId]);
    assert.equal(rolledBackBooking.rows[0].status, "requested");
    const rolledBackFee = await db.query("SELECT COUNT(*)::int AS count FROM escrow_transactions WHERE booking_id=$1", [rollbackBookingId]);
    assert.equal(rolledBackFee.rows[0].count, 0);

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

    const qrBeforePayment = await request(`/bookings/${booking.body.data.id}/qr`, "POST", {}, landlord.token);
    assert.equal(qrBeforePayment.status, 409);
    const invalidQr = await request(`/bookings/${booking.body.data.id}/check-in`, "POST", { token: "not-a-valid-jwt" }, tenant.token);
    assert.equal(invalidQr.status, 401);

    const fakeReference = `sr_integration_${suffix}`;
    await db.query(
      "UPDATE escrow_transactions SET provider='paystack_test',provider_reference=$1,authorization_url='https://checkout.example.test',access_code='test-access-code' WHERE booking_id=$2",
      [fakeReference, booking.body.data.id]
    );
    const paystackEvent = {
      event: "charge.success",
      data: { reference: fakeReference, status: "success", amount: 2000, currency: "GHS", id: 900001 }
    };
    const paystackRaw = Buffer.from(JSON.stringify(paystackEvent));
    const paystackSignature = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!).update(paystackRaw).digest("hex");
    const paystackResponse = await fetch(base.replace("/api/v1", "") + "/api/v1/webhooks/paystack", {
      method: "POST",
      headers: { "content-type": "application/json", "paystack-signature": paystackSignature },
      body: paystackRaw
    });
    assert.equal(paystackResponse.status, 200);
    const paystackReplay = await fetch(base.replace("/api/v1", "") + "/api/v1/webhooks/paystack", {
      method: "POST",
      headers: { "content-type": "application/json", "paystack-signature": paystackSignature },
      body: paystackRaw
    });
    assert.equal(paystackReplay.status, 200);
    const paid = await db.query("SELECT status FROM escrow_transactions WHERE booking_id=$1", [booking.body.data.id]);
    assert.equal(paid.rows[0].status, "paid_test");
    const eventCount = await db.query("SELECT COUNT(*)::int AS count FROM payment_provider_events WHERE provider='paystack' AND transaction_reference=$1", [fakeReference]);
    assert.equal(eventCount.rows[0].count, 1);

    const disputeAttempts = await Promise.all([1, 2].map(() => request(`/bookings/${booking.body.data.id}/disputes`, "POST", {
      reason: "landlord_absent",
      description: "The landlord did not attend the scheduled viewing appointment."
    }, tenant.token)));
    assert.deepEqual(disputeAttempts.map(result => result.status).sort(), [201, 409]);
    const disputeCount = await db.query("SELECT COUNT(*)::int AS count FROM escrow_disputes WHERE booking_id=$1", [booking.body.data.id]);
    assert.equal(disputeCount.rows[0].count, 1);

    const lateSuccessEvent = {
      event: "charge.success",
      data: { reference: fakeReference, status: "success", amount: 2000, currency: "GHS", id: 900002 }
    };
    const lateSuccessRaw = Buffer.from(JSON.stringify(lateSuccessEvent));
    const lateSuccessSignature = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!).update(lateSuccessRaw).digest("hex");
    const lateSuccessResponse = await fetch(base.replace("/api/v1", "") + "/api/v1/webhooks/paystack", {
      method: "POST",
      headers: { "content-type": "application/json", "paystack-signature": lateSuccessSignature },
      body: lateSuccessRaw
    });
    assert.equal(lateSuccessResponse.status, 200);
    const disputedPayment = await db.query("SELECT status FROM escrow_transactions WHERE booking_id=$1", [booking.body.data.id]);
    assert.equal(disputedPayment.rows[0].status, "disputed");

    const identity = await db.query(
      "INSERT INTO identity_verifications(user_id,provider_name,provider_reference,provider_session_id,status) VALUES($1,'NIA_IVSP',$2,$3,'pending') RETURNING id",
      [tenant.user.id, `nia-ref-${suffix}`, `nia-session-${suffix}`]
    );
    const sendNia = async (
      status: "verified" | "rejected" | "needs_review" | "pending",
      eventId: string,
      options: { reference?: string; signature?: string } = {}
    ) => {
      const event = {
        reference: options.reference ?? `nia-ref-${suffix}`,
        providerSessionId: `nia-session-${suffix}`,
        status,
        eventId
      };
      const raw = Buffer.from(JSON.stringify(event));
      const signature = options.signature ?? createHmac("sha256", process.env.NIA_IVSP_WEBHOOK_SECRET!).update(raw).digest("hex");
      return fetch(base.replace("/api/v1", "") + "/api/v1/webhooks/nia-ivsp", {
        method: "POST",
        headers: { "content-type": "application/json", "x-nia-signature": signature },
        body: raw
      });
    };
    assert.equal((await sendNia("verified", `nia-event-verified-${suffix}`, { signature: "invalid-signature" })).status, 401);
    assert.equal((await sendNia("verified", `nia-event-unknown-${suffix}`, { reference: `unknown-ref-${suffix}` })).status, 404);
    const verifiedEventId = `nia-event-verified-${suffix}`;
    assert.equal((await sendNia("verified", verifiedEventId)).status, 200);
    assert.equal((await sendNia("verified", verifiedEventId)).status, 200);
    assert.equal((await sendNia("pending", `nia-event-pending-${suffix}`)).status, 200);
    const identityStatus = await db.query(
      "SELECT iv.status, u.identity_status AS user_status FROM identity_verifications iv JOIN users u ON u.id=iv.user_id WHERE iv.id=$1",
      [identity.rows[0].id]
    );
    assert.equal(identityStatus.rows[0].status, "verified");
    assert.equal(identityStatus.rows[0].user_status, "verified");
    const niaEvents = await db.query(
      "SELECT COUNT(*)::int AS count FROM payment_provider_events WHERE provider='nia_ivsp' AND transaction_reference=$1",
      [`nia-ref-${suffix}`]
    );
    assert.equal(niaEvents.rows[0].count, 2);

    const revokedLocation = await request(`/admin/property-checks/${locationCheck.rows[0].id}`, "PATCH", {
      status: "needs_review",
      reviewNote: "Integration test: location evidence requires renewed review."
    }, adminToken);
    assert.equal(revokedLocation.status, 200, JSON.stringify(revokedLocation.body));
    const suspendedProperty = await db.query("SELECT status FROM properties WHERE id=$1", [created.body.data.id]);
    assert.equal(suspendedProperty.rows[0].status, "suspended");
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
    await db.end();
  }
});

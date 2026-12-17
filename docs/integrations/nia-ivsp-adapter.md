# NIA IVSP adapter contract

SpotlessRent must not collect Ghana Card photographs or treat visual inspection as official identity verification. NIA's 2026 implementation notice requires real-time biometric verification through its Identity Verification System Platform (IVSP).

NIA's integration is institution-specific. Its public onboarding instructions require an institutional request, supporting business/regulatory/data-protection documentation, technical setup and a signed service agreement before IVSP access is granted. The public NIA pages do not publish a general-purpose API specification or reusable credentials.

## SpotlessRent adapter boundary

After NIA approves SpotlessRent and provides its technical contract, configure a private server-side gateway using NIA_IVSP_ADAPTER_URL, NIA_IVSP_API_KEY, NIA_IVSP_WEBHOOK_SECRET and NIA_IVSP_CALLBACK_URL.

The gateway expected by this code exposes:
- POST /v1/biometric-sessions with { reference, fullName, phone, callbackUrl }; returns { providerSessionId, redirectUrl, status }.
- GET /v1/biometric-sessions/:providerSessionId; returns { status } where status is pending, verified, rejected or needs_review.
- POST the callback payload { reference, providerSessionId, status, eventId } to /api/v1/webhooks/nia-ivsp and sign the exact raw JSON request body with HMAC-SHA256 using NIA_IVSP_WEBHOOK_SECRET. Send the hex digest in x-nia-signature.

The gateway must map those calls to the exact NIA-issued IVSP protocol, keep NIA credentials server-side, use TLS, verify NIA responses, and return verified only after NIA's biometric result confirms it. Do not implement a Ghana Card number lookup or photo-upload fallback. Until the gateway and NIA approval exist, the app fails closed and reports that NIA verification is unavailable.
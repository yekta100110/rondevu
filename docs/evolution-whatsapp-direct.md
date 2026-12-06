# Direct Evolution API WhatsApp (n8n-Independent)

This document describes the n8n-independent Evolution API integration for:
1. **Phone verification (OTP)** via WhatsApp (`packages/features/auth/lib/phoneVerification.ts`).
2. **Booking lifecycle notifications** (`BOOKING_CREATED`, `BOOKING_REQUESTED`, `BOOKING_CANCELLED`, `BOOKING_RESCHEDULED`, `BOOKING_REMINDER`) via `packages/features/whatsapp/services/WhatsAppBookingNotificationService.ts`.
3. **Direct inbound opt-out webhook** (`POST /api/webhooks/evolution`) handling `STOP`, `DUR`, and `İPTAL` replies without n8n.

## Architecture Overview

- `packages/lib/evolutionApi.ts`: Pure HTTP client for Evolution API (`POST /message/sendText/:instance`, `GET /instance/connectionState/:instance`) with strict E.164 normalization, `AbortController` timeouts, controlled exponential backoff retries on `408`/`429`/`5xx`/network errors only (never retrying `4xx` auth/validation errors), simulation mode, and credential isolation.
- `packages/features/auth/lib/phoneVerification.ts`: Generates 6-digit CSPRNG OTPs (`randomInt`), stores only HMAC-SHA256 hashes (verified with `timingSafeEqual`), enforces configurable TTL (default 5 min), single-use consumption, per-number send cooldown (60s) + rolling window limit (5 / 15 min), and 5-attempt brute-force lockout.
- `packages/features/whatsapp/repositories/WhatsAppConsentRepository.ts`: Prisma data-access layer (`select`-only) for reading active host/guest consent (`noticeVersion === "whatsapp-booking-v1"`, `revokedAt === null`) and revoking consent in a transaction.
- `packages/features/whatsapp/services/WhatsAppBookingNotificationService.ts`: Enforces consent before every send, deduplicates identical host/guest numbers and rapid duplicate dispatches, sends privacy-safe Turkish/English messages (no booking notes, custom form answers, or private links), and isolates all errors so booking operations are never blocked.
- `apps/web/app/api/webhooks/evolution/route.ts`: Authenticates inbound Evolution `MESSAGES_UPSERT` webhooks with timing-safe secret comparison (`X-Rondevu-Evolution-Ingress`, `Authorization: Bearer`, or `apikey`), ignores group and self-sent messages, and revokes consent for `STOP`, `DUR`, or `İPTAL`.

## Environment Variables

Configure these in Dokploy (never commit secrets to Git):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `EVOLUTION_API_URL` | Yes (prod) | — | Base URL of Evolution API (e.g. `http://xyz-evolutionapi-6kspiv-evolution-api-1:8080` or `https://wp.rondevu.org`) |
| `EVOLUTION_API_KEY` | Yes (prod) | — | Evolution API authentication key sent in `apikey` header |
| `EVOLUTION_INSTANCE` | No | `rondevu` | Evolution instance name (`[a-zA-Z0-9._-]`) |
| `EVOLUTION_WHATSAPP_ENABLED` | No | enabled when URL+key set | Kill-switch: set to `false` or `0` to disable direct Evolution dispatch immediately |
| `EVOLUTION_API_TIMEOUT_MS` | No | `8000` | Request timeout in ms (`1000..30000`) |
| `EVOLUTION_API_MAX_RETRIES` | No | `1` | Retry count on `408`/`429`/`5xx`/network errors (`0..3`) |
| `EVOLUTION_API_ALLOW_PRIVATE_HTTP` | No | `true` | Set to `false` to enforce HTTPS only |
| `EVOLUTION_API_SIMULATION` | No | `false` | Set to `true` in local dev/testing to simulate sends without HTTP calls |
| `EVOLUTION_WEBHOOK_SECRET` | Yes (for opt-out) | — | 32+ byte secret verified on `POST /api/webhooks/evolution` (fail-closed `503` if unset) |
| `PHONE_VERIFICATION_CHANNEL` | No | `auto` | `auto` (Evolution WhatsApp if configured, else Twilio/SMS), `whatsapp`, or `sms` |
| `PHONE_OTP_TTL_MS` | No | `300000` | WhatsApp OTP validity window in ms (`60000..900000`) |
| `PHONE_OTP_COOLDOWN_MS` | No | `60000` | Minimum interval between OTP sends per phone in ms |

## Evolution API Inbound Webhook Setup (n8n-Free)

Point the Evolution instance webhook directly to rOndevu:
- **URL:** `https://rondevu.org/api/webhooks/evolution` (or internal Docker URL `http://rondevu-caldiy-i2yvzm:3000/api/webhooks/evolution`)
- **Events:** `["MESSAGES_UPSERT"]`
- **Headers:** `{ "X-Rondevu-Evolution-Ingress": "<EVOLUTION_WEBHOOK_SECRET>" }`

## Migration & Coexistence Notes

- When migrating off n8n, keep the legacy platform webhook inactive (or `RONDEVU_PLATFORM_WEBHOOK_ENABLE=0`) while `EVOLUTION_API_URL` and `EVOLUTION_API_KEY` are active so recipients do not receive duplicate notifications from both n8n and direct Evolution dispatch.
- Legacy endpoints `/api/internal/whatsapp/eligibility` and `/api/internal/whatsapp/opt-out` remain intact for backward compatibility until n8n is decommissioned.
- Note on multi-instance scaling: OTP pending state, send rate-limits, and 30s notification dedup cache are currently process-local in memory (`shortcut: move to Redis/DB when running >1 web replica`).

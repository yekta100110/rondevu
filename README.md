# rOndevu

**rOndevu** ([rondevu.org](https://rondevu.org)) is a vertical SaaS scheduling and calendar management platform built for local service businesses (clinics, salons, barbershops, and consultancies), powered by **WhatsApp & SMS notification pipelines**.

[![TypeScript](https://img.shields.io/badge/TypeScript-0D1117?style=flat-square&logo=typescript&logoColor=3178C6)](#architecture)
[![Next.js](https://img.shields.io/badge/Next.js-0D1117?style=flat-square&logo=nextdotjs&logoColor=FFFFFF)](#architecture)
[![tRPC](https://img.shields.io/badge/tRPC-0D1117?style=flat-square&logo=trpc&logoColor=2596BE)](#architecture)
[![Prisma](https://img.shields.io/badge/Prisma-0D1117?style=flat-square&logo=prisma&logoColor=2D3748)](#architecture)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0D1117?style=flat-square&logo=postgresql&logoColor=4169E1)](#architecture)

---

## Architecture

`rOndevu` is structured as a **Yarn + Turborepo** TypeScript monorepo with strict unidirectional package boundaries:

```text
packages/lib -> packages/app-store -> packages/features -> packages/trpc -> apps/web
```

- **Web & Application Layer (`apps/web`):** Next.js (App Router), Tailwind CSS, and bilingual i18n (`tr` / `en` via `packages/i18n`).
- **API & Domain Logic (`packages/trpc`, `packages/features`):** End-to-end type-safe tRPC routers, framework-agnostic domain services (`*Service.ts`), repository layers (`*Repository.ts`), and `@evyweb/ioctopus` dependency injection.
- **Database (`packages/prisma`):** PostgreSQL managed with Prisma ORM.
- **WhatsApp Notification & Consent Pipeline (`Evolution API + n8n`):**
  - Booking confirmations, reminders, cancellations, and reschedules flow through **Platform Webhook -> n8n -> Evolution API**.
  - Includes pre-delivery opt-in eligibility checks, keyword-based automatic opt-out handling, and an admin delivery monitor with retry controls.
- **SMS & Phone Verification (OTP) (`packages/sms`, `packages/lib`):**
  - **Twilio Verify** OTP verification with short-lived verified phone caching.
  - Multi-provider SMS transport abstraction (**Twilio Programmable SMS / Netgsm / Webhook**).
  - E.164 phone normalization and GSM 7-bit (`<= 160` chars) Turkish ASCII transliteration.

---

## Monorepo Layout

| Package | Responsibility |
| :--- | :--- |
| `apps/web/` | Main Next.js application (`app/` App Router and `modules/` UI views) |
| `packages/prisma/` | Prisma schema (`schema.prisma`), migrations, and seed scripts |
| `packages/trpc/` | tRPC server routers and client hooks |
| `packages/features/` | Domain services, repositories, and business rules |
| `packages/sms/` | Booking lifecycle SMS manager (`SMSManager`) and templates |
| `packages/ui/` | Shared UI components (governed by `package.json` `exports`) |
| `packages/lib/` | Core utilities (SMS transport, E.164, GSM 7-bit, error classes) |
| `packages/i18n/` | Turkish (`tr`) and English (`en`) translation bundles |

---

## Development & Verification

```bash
# Install dependencies
yarn install

# Start development server
yarn dev

# Generate Prisma client & enums (required after schema changes)
yarn prisma generate

# Build tRPC package after schema or router updates
yarn workspace @rondevu/trpc run build

# Full typecheck (required before commit/push)
yarn type-check:ci --force

# Format & lint with Biome
yarn biome check --write .

# Run unit tests (UTC timezone)
TZ=UTC yarn test
```

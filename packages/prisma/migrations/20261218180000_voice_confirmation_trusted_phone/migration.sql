-- Additive migration for Voice Confirmation settings, TrustedPhone list, and VoiceConfirmationCall logs (YEK-204)
-- Does NOT drop or alter any existing cash/ledger tables.

DO $$ BEGIN
  CREATE TYPE "VoiceConfirmScheduleMode" AS ENUM ('HOURS_BEFORE', 'FIXED_TIME_ON_DAY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "VoiceConfirmationStatus" AS ENUM (
    'PENDING',
    'CALLING',
    'CONFIRMED',
    'CANCELLED',
    'NO_ANSWER',
    'FAILED',
    'SKIPPED_TRUSTED'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "VoiceConfirmationSettings" (
  "id" SERIAL NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "scheduleMode" "VoiceConfirmScheduleMode" NOT NULL DEFAULT 'HOURS_BEFORE',
  "hoursBefore" INTEGER NOT NULL DEFAULT 3,
  "fixedTimeHHMM" TEXT NOT NULL DEFAULT '09:00',
  "skipTrustedPhones" BOOLEAN NOT NULL DEFAULT true,
  "maxRetries" INTEGER NOT NULL DEFAULT 2,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "VoiceConfirmationSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceConfirmationSettings_ownerUserId_key" ON "VoiceConfirmationSettings"("ownerUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "VoiceConfirmationSettings_teamId_key" ON "VoiceConfirmationSettings"("teamId");
CREATE INDEX IF NOT EXISTS "VoiceConfirmationSettings_enabled_idx" ON "VoiceConfirmationSettings"("enabled");

DO $$ BEGIN
  ALTER TABLE "VoiceConfirmationSettings"
    ADD CONSTRAINT "VoiceConfirmationSettings_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "VoiceConfirmationSettings"
    ADD CONSTRAINT "VoiceConfirmationSettings_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "TrustedPhone" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER,
  "teamId" INTEGER,
  "phone" TEXT NOT NULL,
  "label" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TrustedPhone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TrustedPhone_userId_phone_key" ON "TrustedPhone"("userId", "phone");
CREATE UNIQUE INDEX IF NOT EXISTS "TrustedPhone_teamId_phone_key" ON "TrustedPhone"("teamId", "phone");
CREATE INDEX IF NOT EXISTS "TrustedPhone_userId_idx" ON "TrustedPhone"("userId");
CREATE INDEX IF NOT EXISTS "TrustedPhone_teamId_idx" ON "TrustedPhone"("teamId");
CREATE INDEX IF NOT EXISTS "TrustedPhone_phone_idx" ON "TrustedPhone"("phone");

DO $$ BEGIN
  ALTER TABLE "TrustedPhone"
    ADD CONSTRAINT "TrustedPhone_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "TrustedPhone"
    ADD CONSTRAINT "TrustedPhone_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "VoiceConfirmationCall" (
  "id" SERIAL NOT NULL,
  "bookingId" INTEGER NOT NULL,
  "phone" TEXT NOT NULL,
  "status" "VoiceConfirmationStatus" NOT NULL DEFAULT 'PENDING',
  "twilioCallSid" TEXT,
  "digitPressed" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "scheduledFor" TIMESTAMP(3) NOT NULL,
  "calledAt" TIMESTAMP(3),
  "respondedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "VoiceConfirmationCall_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceConfirmationCall_twilioCallSid_key" ON "VoiceConfirmationCall"("twilioCallSid");
CREATE INDEX IF NOT EXISTS "VoiceConfirmationCall_bookingId_idx" ON "VoiceConfirmationCall"("bookingId");
CREATE INDEX IF NOT EXISTS "VoiceConfirmationCall_status_scheduledFor_idx" ON "VoiceConfirmationCall"("status", "scheduledFor");
CREATE INDEX IF NOT EXISTS "VoiceConfirmationCall_phone_idx" ON "VoiceConfirmationCall"("phone");

DO $$ BEGIN
  ALTER TABLE "VoiceConfirmationCall"
    ADD CONSTRAINT "VoiceConfirmationCall_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

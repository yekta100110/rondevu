-- Additive migration for Waitlist, Atomic Slot Lock & Cascade Notification System (YEK-291)
-- Strictly additive & idempotent: does NOT drop or alter any existing tables or columns.

DO $$ BEGIN
  CREATE TYPE "WaitlistChannel" AS ENUM ('WHATSAPP', 'VOICE', 'BOTH');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WaitlistEntryStatus" AS ENUM ('ACTIVE', 'OFFERED', 'CONFIRMED', 'EXPIRED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WaitlistSlotStatus" AS ENUM ('OPEN', 'OFFERING', 'LOCKED', 'FILLED', 'ANNOUNCED', 'EXPIRED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WaitlistSlotSource" AS ENUM ('CANCELLATION', 'RESCHEDULE', 'MANUAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WaitlistOfferStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DECLINED', 'EXPIRED', 'CANCELLED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WaitlistRankingStrategy" AS ENUM ('BALANCED', 'FIFO', 'LOYALTY_FIRST', 'SPECIFICITY_FIRST');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "WaitlistSettings" (
  "id" SERIAL NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "autoCascadeOnCancel" BOOLEAN NOT NULL DEFAULT true,
  "autoCascadeOnReschedule" BOOLEAN NOT NULL DEFAULT true,
  "allowPublicAnnouncement" BOOLEAN NOT NULL DEFAULT true,
  "autoAnnounceWhenQueueEmpty" BOOLEAN NOT NULL DEFAULT false,
  "defaultChannel" "WaitlistChannel" NOT NULL DEFAULT 'BOTH',
  "offerTimeoutMinutes" INTEGER NOT NULL DEFAULT 15,
  "maxCascadeAttempts" INTEGER NOT NULL DEFAULT 5,
  "maxActiveEntriesPerCustomer" INTEGER NOT NULL DEFAULT 3,
  "requirePhoneOtp" BOOLEAN NOT NULL DEFAULT true,
  "rankingStrategy" "WaitlistRankingStrategy" NOT NULL DEFAULT 'BALANCED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WaitlistSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistSettings_ownerUserId_key" ON "WaitlistSettings"("ownerUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistSettings_teamId_key" ON "WaitlistSettings"("teamId");
CREATE INDEX IF NOT EXISTS "WaitlistSettings_enabled_idx" ON "WaitlistSettings"("enabled");

DO $$ BEGIN
  ALTER TABLE "WaitlistSettings"
    ADD CONSTRAINT "WaitlistSettings_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSettings"
    ADD CONSTRAINT "WaitlistSettings_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "WaitlistEntry" (
  "id" SERIAL NOT NULL,
  "publicToken" TEXT NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "eventTypeId" INTEGER,
  "preferredStaffUserId" INTEGER,
  "customerName" TEXT NOT NULL,
  "customerPhone" TEXT NOT NULL,
  "customerEmail" TEXT,
  "customerTimeZone" TEXT NOT NULL DEFAULT 'Europe/Istanbul',
  "customerLocale" TEXT NOT NULL DEFAULT 'tr',
  "dateFrom" TIMESTAMP(3) NOT NULL,
  "dateTo" TIMESTAMP(3) NOT NULL,
  "daysOfWeek" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "timeRanges" JSONB,
  "preferredChannel" "WaitlistChannel" NOT NULL DEFAULT 'WHATSAPP',
  "whatsappConsentAt" TIMESTAMP(3),
  "phoneVerifiedAt" TIMESTAMP(3),
  "status" "WaitlistEntryStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "priorityBoost" INTEGER NOT NULL DEFAULT 0,
  "lastOfferedAt" TIMESTAMP(3),
  "fulfilledBookingId" INTEGER,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistEntry_publicToken_key" ON "WaitlistEntry"("publicToken");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_ownerUserId_status_idx" ON "WaitlistEntry"("ownerUserId", "status");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_teamId_status_idx" ON "WaitlistEntry"("teamId", "status");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_eventTypeId_status_idx" ON "WaitlistEntry"("eventTypeId", "status");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_customerPhone_status_idx" ON "WaitlistEntry"("customerPhone", "status");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_dateFrom_dateTo_idx" ON "WaitlistEntry"("dateFrom", "dateTo");

DO $$ BEGIN
  ALTER TABLE "WaitlistEntry"
    ADD CONSTRAINT "WaitlistEntry_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistEntry"
    ADD CONSTRAINT "WaitlistEntry_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistEntry"
    ADD CONSTRAINT "WaitlistEntry_eventTypeId_fkey"
    FOREIGN KEY ("eventTypeId") REFERENCES "EventType"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistEntry"
    ADD CONSTRAINT "WaitlistEntry_preferredStaffUserId_fkey"
    FOREIGN KEY ("preferredStaffUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistEntry"
    ADD CONSTRAINT "WaitlistEntry_fulfilledBookingId_fkey"
    FOREIGN KEY ("fulfilledBookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "WaitlistSlot" (
  "id" SERIAL NOT NULL,
  "publicToken" TEXT NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "eventTypeId" INTEGER NOT NULL,
  "staffUserId" INTEGER,
  "source" "WaitlistSlotSource" NOT NULL DEFAULT 'CANCELLATION',
  "sourceBookingId" INTEGER,
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "timeZone" TEXT NOT NULL DEFAULT 'Europe/Istanbul',
  "status" "WaitlistSlotStatus" NOT NULL DEFAULT 'OPEN',
  "activeOfferId" INTEGER,
  "lockedUntil" TIMESTAMP(3),
  "lockVersion" INTEGER NOT NULL DEFAULT 0,
  "isPublicAnnouncement" BOOLEAN NOT NULL DEFAULT false,
  "announcedAt" TIMESTAMP(3),
  "announcementNote" TEXT,
  "cascadeAttemptCount" INTEGER NOT NULL DEFAULT 0,
  "filledBookingId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WaitlistSlot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistSlot_publicToken_key" ON "WaitlistSlot"("publicToken");
CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistSlot_activeOfferId_key" ON "WaitlistSlot"("activeOfferId");
CREATE INDEX IF NOT EXISTS "WaitlistSlot_ownerUserId_status_startTime_idx" ON "WaitlistSlot"("ownerUserId", "status", "startTime");
CREATE INDEX IF NOT EXISTS "WaitlistSlot_teamId_status_startTime_idx" ON "WaitlistSlot"("teamId", "status", "startTime");
CREATE INDEX IF NOT EXISTS "WaitlistSlot_eventTypeId_startTime_idx" ON "WaitlistSlot"("eventTypeId", "startTime");
CREATE INDEX IF NOT EXISTS "WaitlistSlot_status_lockedUntil_idx" ON "WaitlistSlot"("status", "lockedUntil");
CREATE INDEX IF NOT EXISTS "WaitlistSlot_isPublicAnnouncement_status_startTime_idx" ON "WaitlistSlot"("isPublicAnnouncement", "status", "startTime");

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_eventTypeId_fkey"
    FOREIGN KEY ("eventTypeId") REFERENCES "EventType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_staffUserId_fkey"
    FOREIGN KEY ("staffUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_sourceBookingId_fkey"
    FOREIGN KEY ("sourceBookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistSlot"
    ADD CONSTRAINT "WaitlistSlot_filledBookingId_fkey"
    FOREIGN KEY ("filledBookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "WaitlistOffer" (
  "id" SERIAL NOT NULL,
  "slotId" INTEGER NOT NULL,
  "entryId" INTEGER NOT NULL,
  "token" TEXT NOT NULL,
  "cascadeOrder" INTEGER NOT NULL DEFAULT 1,
  "matchScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "channel" "WaitlistChannel" NOT NULL,
  "status" "WaitlistOfferStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  "responseChannel" TEXT,
  "whatsappMessageId" TEXT,
  "whatsappSentAt" TIMESTAMP(3),
  "whatsappError" TEXT,
  "voiceCallSid" TEXT,
  "voiceCalledAt" TIMESTAMP(3),
  "voiceDigitPressed" TEXT,
  "voiceError" TEXT,
  "bookingId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WaitlistOffer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistOffer_token_key" ON "WaitlistOffer"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistOffer_voiceCallSid_key" ON "WaitlistOffer"("voiceCallSid");
CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistOffer_slotId_entryId_key" ON "WaitlistOffer"("slotId", "entryId");
CREATE INDEX IF NOT EXISTS "WaitlistOffer_slotId_status_idx" ON "WaitlistOffer"("slotId", "status");
CREATE INDEX IF NOT EXISTS "WaitlistOffer_entryId_status_idx" ON "WaitlistOffer"("entryId", "status");
CREATE INDEX IF NOT EXISTS "WaitlistOffer_status_expiresAt_idx" ON "WaitlistOffer"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "WaitlistOffer_voiceCallSid_idx" ON "WaitlistOffer"("voiceCallSid");

DO $$ BEGIN
  ALTER TABLE "WaitlistOffer"
    ADD CONSTRAINT "WaitlistOffer_slotId_fkey"
    FOREIGN KEY ("slotId") REFERENCES "WaitlistSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistOffer"
    ADD CONSTRAINT "WaitlistOffer_entryId_fkey"
    FOREIGN KEY ("entryId") REFERENCES "WaitlistEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WaitlistOffer"
    ADD CONSTRAINT "WaitlistOffer_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Additive migration for No-Show Loyalty/Discount & Automatic Customer Restriction (YEK-246)
-- Strictly additive & idempotent: does NOT drop or alter any existing tables or columns.

DO $$ BEGIN
  CREATE TYPE "NoShowDiscountType" AS ENUM ('PERCENT', 'FIXED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "NoShowPolicySettings" (
  "id" SERIAL NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "loyaltyEnabled" BOOLEAN NOT NULL DEFAULT false,
  "loyaltyRequiredStreak" INTEGER NOT NULL DEFAULT 5,
  "loyaltyDiscountType" "NoShowDiscountType" NOT NULL DEFAULT 'PERCENT',
  "loyaltyDiscountValue" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "restrictionEnabled" BOOLEAN NOT NULL DEFAULT false,
  "restrictionNoShowThreshold" INTEGER NOT NULL DEFAULT 2,
  "restrictionDurationDays" INTEGER NOT NULL DEFAULT 14,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "NoShowPolicySettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoShowPolicySettings_ownerUserId_key" ON "NoShowPolicySettings"("ownerUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "NoShowPolicySettings_teamId_key" ON "NoShowPolicySettings"("teamId");
CREATE INDEX IF NOT EXISTS "NoShowPolicySettings_loyaltyEnabled_idx" ON "NoShowPolicySettings"("loyaltyEnabled");
CREATE INDEX IF NOT EXISTS "NoShowPolicySettings_restrictionEnabled_idx" ON "NoShowPolicySettings"("restrictionEnabled");

DO $$ BEGIN
  ALTER TABLE "NoShowPolicySettings"
    ADD CONSTRAINT "NoShowPolicySettings_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "NoShowPolicySettings"
    ADD CONSTRAINT "NoShowPolicySettings_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "CustomerNoShowStanding" (
  "id" SERIAL NOT NULL,
  "ownerUserId" INTEGER,
  "teamId" INTEGER,
  "customerKey" TEXT NOT NULL,
  "customerPhone" TEXT,
  "customerEmail" TEXT,
  "customerName" TEXT,
  "consecutiveAttendedCount" INTEGER NOT NULL DEFAULT 0,
  "noShowCount" INTEGER NOT NULL DEFAULT 0,
  "totalNoShowCount" INTEGER NOT NULL DEFAULT 0,
  "loyaltyEligible" BOOLEAN NOT NULL DEFAULT false,
  "restrictedUntil" TIMESTAMP(3),
  "restrictionTriggeredAt" TIMESTAMP(3),
  "restrictionLiftedAt" TIMESTAMP(3),
  "restrictionLiftedByUserId" INTEGER,
  "restrictionLiftReason" TEXT,
  "lastNoShowAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CustomerNoShowStanding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerNoShowStanding_ownerUserId_customerKey_key" ON "CustomerNoShowStanding"("ownerUserId", "customerKey");
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerNoShowStanding_teamId_customerKey_key" ON "CustomerNoShowStanding"("teamId", "customerKey");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_ownerUserId_restrictedUntil_idx" ON "CustomerNoShowStanding"("ownerUserId", "restrictedUntil");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_teamId_restrictedUntil_idx" ON "CustomerNoShowStanding"("teamId", "restrictedUntil");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_ownerUserId_customerPhone_idx" ON "CustomerNoShowStanding"("ownerUserId", "customerPhone");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_teamId_customerPhone_idx" ON "CustomerNoShowStanding"("teamId", "customerPhone");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_ownerUserId_customerEmail_idx" ON "CustomerNoShowStanding"("ownerUserId", "customerEmail");
CREATE INDEX IF NOT EXISTS "CustomerNoShowStanding_teamId_customerEmail_idx" ON "CustomerNoShowStanding"("teamId", "customerEmail");

DO $$ BEGIN
  ALTER TABLE "CustomerNoShowStanding"
    ADD CONSTRAINT "CustomerNoShowStanding_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CustomerNoShowStanding"
    ADD CONSTRAINT "CustomerNoShowStanding_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

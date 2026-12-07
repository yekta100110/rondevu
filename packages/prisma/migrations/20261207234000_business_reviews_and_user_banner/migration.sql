-- Additive migration for User.bannerUrl, BusinessReview settings, and BusinessReview table (YEK-157)

DO $$ BEGIN
  CREATE TYPE "BusinessReviewMode" AS ENUM ('PUBLIC_REVIEW', 'INTERNAL_FEEDBACK');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "BusinessReviewScope" AS ENUM ('BUSINESS', 'STAFF', 'BOTH');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "bannerUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewMode" "BusinessReviewMode" NOT NULL DEFAULT 'PUBLIC_REVIEW',
  ADD COLUMN IF NOT EXISTS "reviewScope" "BusinessReviewScope" NOT NULL DEFAULT 'BOTH',
  ADD COLUMN IF NOT EXISTS "reviewNotify" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Team"
  ADD COLUMN IF NOT EXISTS "reviewMode" "BusinessReviewMode" NOT NULL DEFAULT 'PUBLIC_REVIEW',
  ADD COLUMN IF NOT EXISTS "reviewScope" "BusinessReviewScope" NOT NULL DEFAULT 'BOTH',
  ADD COLUMN IF NOT EXISTS "reviewNotify" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "BusinessReview" (
  "id" SERIAL NOT NULL,
  "ownerUserId" INTEGER NOT NULL,
  "teamId" INTEGER,
  "staffUserId" INTEGER,
  "bookingId" INTEGER,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "customerName" TEXT NOT NULL,
  "customerEmail" TEXT,
  "customerPhone" TEXT,
  "serviceTitle" TEXT,
  "mode" "BusinessReviewMode" NOT NULL DEFAULT 'PUBLIC_REVIEW',
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "notifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "BusinessReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BusinessReview_bookingId_key" ON "BusinessReview"("bookingId");
CREATE INDEX IF NOT EXISTS "BusinessReview_ownerUserId_createdAt_idx" ON "BusinessReview"("ownerUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "BusinessReview_teamId_createdAt_idx" ON "BusinessReview"("teamId", "createdAt");
CREATE INDEX IF NOT EXISTS "BusinessReview_staffUserId_isPublic_idx" ON "BusinessReview"("staffUserId", "isPublic");
CREATE INDEX IF NOT EXISTS "BusinessReview_ownerUserId_isRead_idx" ON "BusinessReview"("ownerUserId", "isRead");

DO $$ BEGIN
  ALTER TABLE "BusinessReview"
    ADD CONSTRAINT "BusinessReview_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessReview"
    ADD CONSTRAINT "BusinessReview_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessReview"
    ADD CONSTRAINT "BusinessReview_staffUserId_fkey"
    FOREIGN KEY ("staffUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessReview"
    ADD CONSTRAINT "BusinessReview_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

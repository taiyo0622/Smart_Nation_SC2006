BEGIN;

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "access_revoked_before" TIMESTAMPTZ(6),
ADD COLUMN     "invited_identity_subject" VARCHAR(255);

-- AlterTable
ALTER TABLE "centre_registrations" ADD COLUMN     "expected_owner_account_id" UUID;

-- CreateTable
CREATE TABLE "revoked_access_tokens" (
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "revoked_access_tokens_pkey" PRIMARY KEY ("token_hash")
);

-- CreateIndex
CREATE INDEX "revoked_access_tokens_expires_at_idx" ON "revoked_access_tokens"("expires_at");

-- Private application data is accessible through the guarded Express backend.
-- No anonymous/authenticated Data API policies are created; PostgreSQL owner access
-- used by the server and Prisma remains available.
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "parents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "child_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "search_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "availability_slots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tuition_centres" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "centre_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "centre_registrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shortlists" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shortlist_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revoked_access_tokens" ENABLE ROW LEVEL SECURITY;

-- Serialize and protect duplicate business identity at the storage boundary too.
CREATE UNIQUE INDEX "tuition_centres_business_address_key"
ON "tuition_centres" (lower(trim("business_identifier")), lower(trim("address")))
WHERE "business_identifier" IS NOT NULL AND "address" IS NOT NULL;

COMMIT;

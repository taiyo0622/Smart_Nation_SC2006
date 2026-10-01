BEGIN;

-- CreateEnum
CREATE TYPE "account_role" AS ENUM ('PARENT', 'TUITION_CENTRE', 'SYSTEM_ADMIN');

-- CreateEnum
CREATE TYPE "account_status" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED');

-- CreateEnum
CREATE TYPE "registration_status" AS ENUM ('PENDING', 'APPROVED', 'DENIED');

-- CreateEnum
CREATE TYPE "registration_type" AS ENUM ('NEW_CENTRE', 'CLAIM', 'IDENTITY_CHANGE', 'OWNERSHIP_TRANSFER');

-- CreateEnum
CREATE TYPE "transport_mode" AS ENUM ('CAR', 'BUS', 'PUBLIC_TRANSPORT', 'WALKING');

-- CreateEnum
CREATE TYPE "ranking_criterion" AS ENUM ('TRAVEL_TIME', 'RATING', 'MONTHLY_FEE');

-- CreateEnum
CREATE TYPE "offering_source" AS ENUM ('CURATED', 'SYNTHETIC', 'CENTRE_MANAGED');

-- CreateEnum
CREATE TYPE "audit_target_type" AS ENUM ('ACCOUNT', 'CENTRE', 'REGISTRATION');

-- CreateEnum
CREATE TYPE "audit_action" AS ENUM ('ACCOUNT_ADDED', 'ACCOUNT_UPDATED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REACTIVATED', 'ACCOUNT_REMOVED', 'ROLE_CHANGED', 'OWNERSHIP_TRANSFERRED', 'REGISTRATION_APPROVED', 'REGISTRATION_DENIED');

-- CreateEnum
CREATE TYPE "academic_level" AS ENUM ('P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'S1', 'S2', 'S3', 'S4', 'S5');

-- CreateEnum
CREATE TYPE "subject" AS ENUM ('ENGLISH', 'MATHEMATICS', 'SCIENCE', 'CHINESE', 'MALAY', 'TAMIL', 'ADDITIONAL_MATHEMATICS', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'HISTORY', 'GEOGRAPHY', 'LITERATURE');

-- CreateEnum
CREATE TYPE "weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "region" AS ENUM ('NORTH', 'SOUTH', 'EAST', 'WEST', 'CENTRAL');

-- CreateTable
CREATE TABLE "accounts" (
    "account_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identity_issuer" VARCHAR(255),
    "identity_subject" VARCHAR(255),
    "display_name" VARCHAR(64) NOT NULL,
    "contact_email" VARCHAR(320) NOT NULL,
    "role" "account_role" NOT NULL,
    "status" "account_status" NOT NULL DEFAULT 'INVITED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(6),

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "parents" (
    "parent_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,

    CONSTRAINT "parents_pkey" PRIMARY KEY ("parent_id")
);

-- CreateTable
CREATE TABLE "child_profiles" (
    "child_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "parent_id" UUID NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "level" "academic_level" NOT NULL,
    "subjects" "subject"[],

    CONSTRAINT "child_profiles_pkey" PRIMARY KEY ("child_id")
);

-- CreateTable
CREATE TABLE "search_preferences" (
    "preferences_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "child_id" UUID NOT NULL,
    "subject" "subject" NOT NULL,
    "budget" INTEGER NOT NULL,
    "preferred_regions" "region"[],
    "origin_address" VARCHAR(500),
    "origin_latitude" DECIMAL(9,6),
    "origin_longitude" DECIMAL(9,6),
    "buffer_minutes" INTEGER,
    "max_travel_minutes" INTEGER,
    "primary_transport_mode" "transport_mode" NOT NULL DEFAULT 'PUBLIC_TRANSPORT',
    "comparison_modes" "transport_mode"[],
    "ranking_priorities" "ranking_criterion"[],
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_preferences_pkey" PRIMARY KEY ("preferences_id")
);

-- CreateTable
CREATE TABLE "availability_slots" (
    "slot_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "preferences_id" UUID NOT NULL,
    "day" "weekday" NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,

    CONSTRAINT "availability_slots_pkey" PRIMARY KEY ("slot_id")
);

-- CreateTable
CREATE TABLE "tuition_centres" (
    "centre_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "place_id" VARCHAR(255),
    "owner_account_id" UUID,
    "business_identifier" VARCHAR(100),
    "name" VARCHAR(160),
    "description" TEXT,
    "address" VARCHAR(500),
    "postal_code" CHAR(6),
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "contact_email" VARCHAR(320),
    "phone_number" VARCHAR(32),
    "opening_hours" JSONB,
    "region" "region",
    "levels_offered" "academic_level"[],
    "subjects_offered" "subject"[],
    "fee_per_month" INTEGER,
    "offering_source" "offering_source" NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "current_approved_registration_id" UUID,
    "published_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "tuition_centres_pkey" PRIMARY KEY ("centre_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "session_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "centre_id" UUID NOT NULL,
    "day" "weekday" NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,
    "subject" "subject" NOT NULL,
    "level" "academic_level" NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "centre_drafts" (
    "centre_id" UUID NOT NULL,
    "editor_account_id" UUID NOT NULL,
    "profile_data" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "centre_drafts_pkey" PRIMARY KEY ("centre_id")
);

-- CreateTable
CREATE TABLE "centre_registrations" (
    "registration_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "centre_id" UUID NOT NULL,
    "applicant_account_id" UUID NOT NULL,
    "application_type" "registration_type" NOT NULL,
    "initiated_by_account_id" UUID NOT NULL,
    "submitted_profile" JSONB NOT NULL,
    "representative_name" VARCHAR(160) NOT NULL,
    "authority_evidence" TEXT NOT NULL,
    "status" "registration_status" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by_account_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_reason" TEXT,
    "previous_registration_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "centre_registrations_pkey" PRIMARY KEY ("registration_id")
);

-- CreateTable
CREATE TABLE "shortlists" (
    "shortlist_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "parent_id" UUID NOT NULL,

    CONSTRAINT "shortlists_pkey" PRIMARY KEY ("shortlist_id")
);

-- CreateTable
CREATE TABLE "shortlist_entries" (
    "shortlist_id" UUID NOT NULL,
    "centre_id" UUID NOT NULL,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shortlist_entries_pkey" PRIMARY KEY ("shortlist_id","centre_id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "conversation_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "parent_id" UUID NOT NULL,
    "centre_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parent_last_read_at" TIMESTAMPTZ(6),
    "centre_last_read_at" TIMESTAMPTZ(6),

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("conversation_id")
);

-- CreateTable
CREATE TABLE "messages" (
    "message_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "sender_account_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_send_key" VARCHAR(128) NOT NULL,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "audit_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_account_id" UUID NOT NULL,
    "target_type" "audit_target_type" NOT NULL,
    "target_id" UUID NOT NULL,
    "action" "audit_action" NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_metadata" JSONB NOT NULL,
    "reason" TEXT,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("audit_id")
);

-- CreateIndex
CREATE INDEX "accounts_role_status_idx" ON "accounts"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_identity_key" ON "accounts"("identity_issuer", "identity_subject");

-- CreateIndex
CREATE UNIQUE INDEX "parents_account_id_key" ON "parents"("account_id");

-- CreateIndex
CREATE INDEX "child_profiles_parent_id_idx" ON "child_profiles"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "search_preferences_child_id_key" ON "search_preferences"("child_id");

-- CreateIndex
CREATE INDEX "availability_slots_preferences_day_idx" ON "availability_slots"("preferences_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "availability_slots_exact_key" ON "availability_slots"("preferences_id", "day", "start_time", "end_time");

-- CreateIndex
CREATE UNIQUE INDEX "tuition_centres_place_id_key" ON "tuition_centres"("place_id");

-- CreateIndex
CREATE UNIQUE INDEX "tuition_centres_current_approved_registration_id_key" ON "tuition_centres"("current_approved_registration_id");

-- CreateIndex
CREATE INDEX "tuition_centres_owner_account_id_idx" ON "tuition_centres"("owner_account_id");

-- CreateIndex
CREATE INDEX "tuition_centres_public_region_idx" ON "tuition_centres"("is_public", "region");

-- CreateIndex
CREATE INDEX "sessions_centre_subject_level_idx" ON "sessions"("centre_id", "subject", "level");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_offering_key" ON "sessions"("centre_id", "day", "start_time", "end_time", "subject", "level");

-- CreateIndex
CREATE INDEX "centre_drafts_editor_account_id_idx" ON "centre_drafts"("editor_account_id");

-- CreateIndex
CREATE INDEX "centre_registrations_centre_submitted_at_idx" ON "centre_registrations"("centre_id", "submitted_at");

-- CreateIndex
CREATE INDEX "centre_registrations_applicant_account_id_idx" ON "centre_registrations"("applicant_account_id");

-- CreateIndex
CREATE INDEX "centre_registrations_decided_by_account_id_idx" ON "centre_registrations"("decided_by_account_id");

-- CreateIndex
CREATE INDEX "centre_registrations_previous_registration_id_idx" ON "centre_registrations"("previous_registration_id");

-- CreateIndex
CREATE UNIQUE INDEX "shortlists_parent_id_key" ON "shortlists"("parent_id");

-- CreateIndex
CREATE INDEX "shortlist_entries_centre_id_idx" ON "shortlist_entries"("centre_id");

-- CreateIndex
CREATE INDEX "conversations_centre_id_idx" ON "conversations"("centre_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_parent_centre_key" ON "conversations"("parent_id", "centre_id");

-- CreateIndex
CREATE INDEX "messages_conversation_order_idx" ON "messages"("conversation_id", "sent_at", "message_id");

-- CreateIndex
CREATE UNIQUE INDEX "messages_sender_client_send_key_key" ON "messages"("sender_account_id", "client_send_key");

-- CreateIndex
CREATE INDEX "audit_logs_actor_occurred_at_idx" ON "audit_logs"("actor_account_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_logs_target_occurred_at_idx" ON "audit_logs"("target_type", "target_id", "occurred_at");

-- AddForeignKey
ALTER TABLE "parents" ADD CONSTRAINT "parents_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profiles" ADD CONSTRAINT "child_profiles_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "parents"("parent_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "search_preferences" ADD CONSTRAINT "search_preferences_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("child_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_preferences_id_fkey" FOREIGN KEY ("preferences_id") REFERENCES "search_preferences"("preferences_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuition_centres" ADD CONSTRAINT "tuition_centres_owner_account_id_fkey" FOREIGN KEY ("owner_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuition_centres" ADD CONSTRAINT "tuition_centres_current_approved_registration_id_fkey" FOREIGN KEY ("current_approved_registration_id") REFERENCES "centre_registrations"("registration_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "tuition_centres"("centre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_drafts" ADD CONSTRAINT "centre_drafts_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "tuition_centres"("centre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_drafts" ADD CONSTRAINT "centre_drafts_editor_account_id_fkey" FOREIGN KEY ("editor_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "tuition_centres"("centre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_applicant_account_id_fkey" FOREIGN KEY ("applicant_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_initiated_by_account_id_fkey" FOREIGN KEY ("initiated_by_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_decided_by_account_id_fkey" FOREIGN KEY ("decided_by_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_previous_registration_id_fkey" FOREIGN KEY ("previous_registration_id") REFERENCES "centre_registrations"("registration_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlists" ADD CONSTRAINT "shortlists_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "parents"("parent_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlist_entries" ADD CONSTRAINT "shortlist_entries_shortlist_id_fkey" FOREIGN KEY ("shortlist_id") REFERENCES "shortlists"("shortlist_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlist_entries" ADD CONSTRAINT "shortlist_entries_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "tuition_centres"("centre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "parents"("parent_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "tuition_centres"("centre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("conversation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_account_id_fkey" FOREIGN KEY ("sender_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_account_id_fkey" FOREIGN KEY ("actor_account_id") REFERENCES "accounts"("account_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraints from the approved entity catalogue and Data Dictionary 1.5.
-- Prisma does not represent these CHECK constraints and partial indexes in its
-- schema language, so they are intentionally maintained in migration SQL.

CREATE FUNCTION "array_has_no_duplicates"(values_array anyarray)
RETURNS BOOLEAN
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public
AS $$
    SELECT COALESCE(
        cardinality(values_array) = (
            SELECT COUNT(DISTINCT value)
            FROM unnest(values_array) AS value
        ),
        true
    );
$$;

ALTER TABLE "accounts"
    ADD CONSTRAINT "accounts_display_name_check"
        CHECK (char_length(trim("display_name")) BETWEEN 1 AND 64),
    ADD CONSTRAINT "accounts_contact_email_check"
        CHECK (char_length(trim("contact_email")) > 0),
    ADD CONSTRAINT "accounts_identity_pair_check"
        CHECK (("identity_issuer" IS NULL) = ("identity_subject" IS NULL)),
    ADD CONSTRAINT "accounts_active_identity_check"
        CHECK ("status" <> 'ACTIVE' OR "identity_subject" IS NOT NULL),
    ADD CONSTRAINT "accounts_removed_at_check"
        CHECK (("status" = 'REMOVED') = ("removed_at" IS NOT NULL));

CREATE UNIQUE INDEX "accounts_invited_contact_email_key"
    ON "accounts" (lower("contact_email"))
    WHERE "status" = 'INVITED';

ALTER TABLE "child_profiles"
    ADD CONSTRAINT "child_profiles_name_check"
        CHECK (char_length(trim("name")) > 0),
    ADD CONSTRAINT "child_profiles_subjects_check"
        CHECK (
            cardinality("subjects") BETWEEN 1 AND 13
            AND array_has_no_duplicates("subjects")
        );

ALTER TABLE "search_preferences"
    ADD CONSTRAINT "search_preferences_budget_check"
        CHECK ("budget" BETWEEN 50 AND 2000),
    ADD CONSTRAINT "search_preferences_regions_check"
        CHECK (
            cardinality("preferred_regions") BETWEEN 1 AND 5
            AND array_has_no_duplicates("preferred_regions")
        ),
    ADD CONSTRAINT "search_preferences_origin_check"
        CHECK (
            (
                "origin_address" IS NULL
                AND "origin_latitude" IS NULL
                AND "origin_longitude" IS NULL
                AND "buffer_minutes" IS NULL
                AND "max_travel_minutes" IS NULL
            )
            OR
            (
                "origin_address" IS NOT NULL
                AND "origin_latitude" IS NOT NULL
                AND "origin_longitude" IS NOT NULL
                AND "buffer_minutes" IS NOT NULL
                AND "max_travel_minutes" IS NOT NULL
                AND char_length(trim("origin_address")) > 0
                AND "origin_latitude" BETWEEN -90 AND 90
                AND "origin_longitude" BETWEEN -180 AND 180
                AND "buffer_minutes" BETWEEN 0 AND 60
                AND "max_travel_minutes" BETWEEN 5 AND 120
            )
        ),
    ADD CONSTRAINT "search_preferences_comparison_modes_check"
        CHECK (
            cardinality("comparison_modes") BETWEEN 2 AND 4
            AND array_has_no_duplicates("comparison_modes")
            AND "primary_transport_mode" = ANY("comparison_modes")
        ),
    ADD CONSTRAINT "search_preferences_ranking_priorities_check"
        CHECK (
            cardinality("ranking_priorities") BETWEEN 1 AND 3
            AND array_has_no_duplicates("ranking_priorities")
            AND (
                "origin_address" IS NOT NULL
                OR NOT ('TRAVEL_TIME' = ANY("ranking_priorities"))
            )
        );

ALTER TABLE "availability_slots"
    ADD CONSTRAINT "availability_slots_time_check"
        CHECK ("end_time" > "start_time");

ALTER TABLE "tuition_centres"
    ADD CONSTRAINT "tuition_centres_place_id_check"
        CHECK ("place_id" IS NULL OR char_length(trim("place_id")) > 0),
    ADD CONSTRAINT "tuition_centres_business_identifier_check"
        CHECK ("business_identifier" IS NULL OR char_length(trim("business_identifier")) > 0),
    ADD CONSTRAINT "tuition_centres_postal_code_check"
        CHECK ("postal_code" IS NULL OR "postal_code" ~ '^[0-9]{6}$'),
    ADD CONSTRAINT "tuition_centres_coordinate_check"
        CHECK (
            ("latitude" IS NULL AND "longitude" IS NULL)
            OR
            (
                "latitude" IS NOT NULL
                AND "longitude" IS NOT NULL
                AND "latitude" BETWEEN -90 AND 90
                AND "longitude" BETWEEN -180 AND 180
            )
        ),
    ADD CONSTRAINT "tuition_centres_fee_check"
        CHECK ("fee_per_month" IS NULL OR "fee_per_month" >= 0),
    ADD CONSTRAINT "tuition_centres_level_set_check"
        CHECK (array_has_no_duplicates("levels_offered")),
    ADD CONSTRAINT "tuition_centres_subject_set_check"
        CHECK (array_has_no_duplicates("subjects_offered")),
    ADD CONSTRAINT "tuition_centres_public_identity_check"
        CHECK (
            NOT "is_public"
            OR (
                "name" IS NOT NULL
                AND "address" IS NOT NULL
                AND char_length(trim("name")) > 0
                AND char_length(trim("address")) > 0
                AND "postal_code" IS NOT NULL
                AND "latitude" IS NOT NULL
                AND "longitude" IS NOT NULL
                AND "published_at" IS NOT NULL
            )
        ),
    ADD CONSTRAINT "tuition_centres_managed_publication_check"
        CHECK (
            NOT ("is_public" AND "offering_source" = 'CENTRE_MANAGED')
            OR (
                "owner_account_id" IS NOT NULL
                AND "business_identifier" IS NOT NULL
                AND "contact_email" IS NOT NULL
                AND "phone_number" IS NOT NULL
                AND char_length(trim("business_identifier")) > 0
                AND char_length(trim("contact_email")) > 0
                AND char_length(trim("phone_number")) > 0
                AND "region" IS NOT NULL
                AND cardinality("levels_offered") > 0
                AND cardinality("subjects_offered") > 0
                AND "fee_per_month" IS NOT NULL
                AND "current_approved_registration_id" IS NOT NULL
            )
        );

ALTER TABLE "sessions"
    ADD CONSTRAINT "sessions_time_check"
        CHECK ("end_time" > "start_time");

ALTER TABLE "centre_drafts"
    ADD CONSTRAINT "centre_drafts_profile_data_check"
        CHECK (jsonb_typeof("profile_data") = 'object');

ALTER TABLE "centre_registrations"
    ADD CONSTRAINT "centre_registrations_profile_check"
        CHECK (jsonb_typeof("submitted_profile") = 'object'),
    ADD CONSTRAINT "centre_registrations_representative_name_check"
        CHECK (char_length(trim("representative_name")) > 0),
    ADD CONSTRAINT "centre_registrations_authority_evidence_check"
        CHECK (char_length(trim("authority_evidence")) > 0),
    ADD CONSTRAINT "centre_registrations_version_check"
        CHECK ("version" > 0),
    ADD CONSTRAINT "centre_registrations_previous_check"
        CHECK ("previous_registration_id" IS NULL OR "previous_registration_id" <> "registration_id"),
    ADD CONSTRAINT "centre_registrations_decision_check"
        CHECK (
            (
                "status" = 'PENDING'
                AND "decided_by_account_id" IS NULL
                AND "decided_at" IS NULL
                AND "decision_reason" IS NULL
            )
            OR
            (
                "status" IN ('APPROVED', 'DENIED')
                AND "decided_by_account_id" IS NOT NULL
                AND "decided_at" IS NOT NULL
                AND "decision_reason" IS NOT NULL
                AND char_length(trim("decision_reason")) > 0
            )
        );

CREATE UNIQUE INDEX "centre_registrations_one_pending_per_centre_key"
    ON "centre_registrations" ("centre_id")
    WHERE "status" = 'PENDING';

ALTER TABLE "messages"
    ADD CONSTRAINT "messages_body_check"
        CHECK (char_length(trim("body")) BETWEEN 1 AND 2000),
    ADD CONSTRAINT "messages_client_send_key_check"
        CHECK (char_length(trim("client_send_key")) > 0);

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_metadata_check"
        CHECK (jsonb_typeof("changed_metadata") = 'object'),
    ADD CONSTRAINT "audit_logs_decision_reason_check"
        CHECK (
            "action" NOT IN ('REGISTRATION_APPROVED', 'REGISTRATION_DENIED')
            OR (
                "reason" IS NOT NULL
                AND char_length(trim("reason")) > 0
            )
        );

CREATE FUNCTION "prevent_availability_overlap"()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    PERFORM 1
    FROM "search_preferences"
    WHERE "preferences_id" = NEW."preferences_id"
    FOR UPDATE;

    IF EXISTS (
        SELECT 1
        FROM "availability_slots" existing
        WHERE existing."preferences_id" = NEW."preferences_id"
          AND existing."day" = NEW."day"
          AND existing."slot_id" <> NEW."slot_id"
          AND existing."start_time" < NEW."end_time"
          AND existing."end_time" > NEW."start_time"
    ) THEN
        RAISE EXCEPTION 'availability slots for one preference set cannot overlap'
            USING ERRCODE = '23P01';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "availability_slots_no_overlap_trigger"
BEFORE INSERT OR UPDATE ON "availability_slots"
FOR EACH ROW
EXECUTE FUNCTION "prevent_availability_overlap"();

CREATE FUNCTION "enforce_shortlist_limit"()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    PERFORM 1
    FROM "shortlists"
    WHERE "shortlist_id" = NEW."shortlist_id"
    FOR UPDATE;

    IF (
        SELECT COUNT(*)
        FROM "shortlist_entries"
        WHERE "shortlist_id" = NEW."shortlist_id"
    ) >= 10 THEN
        RAISE EXCEPTION 'a shortlist cannot contain more than 10 centres'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "shortlist_entries_limit_trigger"
BEFORE INSERT ON "shortlist_entries"
FOR EACH ROW
EXECUTE FUNCTION "enforce_shortlist_limit"();

COMMIT;

BEGIN;

-- Preserve existing shared history while allowing permanent account/Parent deletion.
-- This migration changes constraints only: no row deletion, rewrite or backfill.
ALTER TABLE "conversations" ALTER COLUMN "parent_id" DROP NOT NULL;
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_parent_id_fkey";
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "parents"("parent_id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "messages" ALTER COLUMN "sender_account_id" DROP NOT NULL;
ALTER TABLE "messages" DROP CONSTRAINT "messages_sender_account_id_fkey";
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_account_id_fkey"
  FOREIGN KEY ("sender_account_id") REFERENCES "accounts"("account_id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "centre_registrations" ALTER COLUMN "applicant_account_id" DROP NOT NULL;
ALTER TABLE "centre_registrations" ALTER COLUMN "initiated_by_account_id" DROP NOT NULL;
ALTER TABLE "centre_registrations" DROP CONSTRAINT "centre_registrations_applicant_account_id_fkey";
ALTER TABLE "centre_registrations" DROP CONSTRAINT "centre_registrations_initiated_by_account_id_fkey";
ALTER TABLE "centre_registrations" DROP CONSTRAINT "centre_registrations_decided_by_account_id_fkey";
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_applicant_account_id_fkey"
  FOREIGN KEY ("applicant_account_id") REFERENCES "accounts"("account_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_initiated_by_account_id_fkey"
  FOREIGN KEY ("initiated_by_account_id") REFERENCES "accounts"("account_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_decided_by_account_id_fkey"
  FOREIGN KEY ("decided_by_account_id") REFERENCES "accounts"("account_id") ON DELETE SET NULL ON UPDATE CASCADE;
-- A completed decision can outlive its reviewer; date/reason stay mandatory.
-- New review actions still require an active administrator in application controls.
ALTER TABLE "centre_registrations" DROP CONSTRAINT "centre_registrations_decision_check";
ALTER TABLE "centre_registrations" ADD CONSTRAINT "centre_registrations_decision_check" CHECK (
  ("status"='PENDING' AND "decided_by_account_id" IS NULL AND "decided_at" IS NULL AND "decision_reason" IS NULL)
  OR ("status" IN ('APPROVED','DENIED') AND "decided_at" IS NOT NULL AND "decision_reason" IS NOT NULL AND char_length(trim("decision_reason"))>0)
);

ALTER TABLE "audit_logs" ALTER COLUMN "actor_account_id" DROP NOT NULL;
ALTER TABLE "audit_logs" ALTER COLUMN "target_id" DROP NOT NULL;
ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_actor_account_id_fkey";
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_account_id_fkey"
  FOREIGN KEY ("actor_account_id") REFERENCES "accounts"("account_id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;

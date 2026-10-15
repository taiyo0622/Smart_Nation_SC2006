-- Preserve old monthly amounts. No price or budget is silently converted to hourly.
BEGIN;
ALTER TABLE tuition_centres ADD COLUMN offerings JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE tuition_centres ADD CONSTRAINT tuition_centres_offerings_check
  CHECK (jsonb_typeof(offerings)='array' AND jsonb_array_length(offerings)<=286);
ALTER TABLE sessions ADD COLUMN tutoring_type VARCHAR(16);
ALTER TABLE sessions ADD CONSTRAINT sessions_tutoring_type_check
  CHECK (tutoring_type IS NULL OR tutoring_type IN ('GROUP','INDIVIDUAL'));
DROP INDEX sessions_offering_key;
CREATE UNIQUE INDEX sessions_offering_key ON sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type) NULLS NOT DISTINCT;
ALTER TABLE search_preferences ADD COLUMN budget_unit VARCHAR(16) NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE search_preferences ADD CONSTRAINT search_preferences_budget_unit_check
  CHECK (budget_unit IN ('MONTHLY','HOURLY'));
ALTER TABLE search_preferences DROP CONSTRAINT search_preferences_budget_check;
ALTER TABLE search_preferences ADD CONSTRAINT search_preferences_budget_check
  CHECK (budget BETWEEN CASE WHEN budget_unit='MONTHLY' THEN 50 ELSE 1 END AND 2000);
ALTER TABLE tuition_centres DROP CONSTRAINT tuition_centres_managed_publication_check;
ALTER TABLE tuition_centres ADD CONSTRAINT tuition_centres_managed_publication_check
  CHECK (NOT (is_public AND offering_source='CENTRE_MANAGED') OR (
    owner_account_id IS NOT NULL AND business_identifier IS NOT NULL
    AND contact_email IS NOT NULL AND phone_number IS NOT NULL
    AND char_length(trim(business_identifier))>0 AND char_length(trim(contact_email))>0
    AND char_length(trim(phone_number))>0 AND region IS NOT NULL
    AND cardinality(levels_offered)>0 AND cardinality(subjects_offered)>0
    AND (fee_per_month IS NOT NULL OR jsonb_array_length(offerings)>0)
    AND current_approved_registration_id IS NOT NULL
  ));
COMMIT;

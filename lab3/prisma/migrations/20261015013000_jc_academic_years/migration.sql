-- Add school years without changing historical prices or review snapshots.
BEGIN;
ALTER TYPE academic_level ADD VALUE IF NOT EXISTS 'JC1';
ALTER TYPE academic_level ADD VALUE IF NOT EXISTS 'JC2';
ALTER TABLE tuition_centres DROP CONSTRAINT tuition_centres_offerings_check;
ALTER TABLE tuition_centres ADD CONSTRAINT tuition_centres_offerings_check
  CHECK (jsonb_typeof(offerings)='array' AND jsonb_array_length(offerings)<=338);
COMMIT;

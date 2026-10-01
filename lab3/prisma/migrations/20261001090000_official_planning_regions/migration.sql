-- South and North-East are NOT equivalent. Refuse to silently relabel existing data.
BEGIN;
LOCK TABLE tuition_centres, search_preferences IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM tuition_centres WHERE region::text = 'SOUTH')
     OR EXISTS (SELECT 1 FROM search_preferences WHERE 'SOUTH' = ANY(preferred_regions::text[])) THEN
    RAISE EXCEPTION 'Review legacy SOUTH centre regions and saved preferences before applying official regions';
  END IF;
END $$;
ALTER TYPE region RENAME TO region_legacy;
CREATE TYPE region AS ENUM ('NORTH', 'NORTH_EAST', 'EAST', 'WEST', 'CENTRAL');
ALTER TABLE tuition_centres ALTER COLUMN region TYPE region USING region::text::region;
ALTER TABLE search_preferences ALTER COLUMN preferred_regions TYPE region[] USING preferred_regions::text[]::region[];
DROP TYPE region_legacy;
COMMIT;

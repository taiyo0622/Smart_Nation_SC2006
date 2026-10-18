BEGIN;
-- Preserve all current Sessions and every historical centre save.
ALTER TABLE sessions ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;
DROP INDEX sessions_offering_key;
CREATE UNIQUE INDEX sessions_active_offering_key
 ON sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type) NULLS NOT DISTINCT WHERE is_active;
ALTER TABLE sessions ADD CONSTRAINT sessions_id_centre_key UNIQUE(session_id,centre_id);
ALTER TABLE shortlist_entries ADD COLUMN entry_id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE shortlist_entries ADD COLUMN session_id UUID;
ALTER TABLE shortlist_entries ADD COLUMN lesson_snapshot JSONB;
ALTER TABLE shortlist_entries DROP CONSTRAINT shortlist_entries_pkey;
ALTER TABLE shortlist_entries ADD CONSTRAINT shortlist_entries_pkey PRIMARY KEY(entry_id);
ALTER TABLE shortlist_entries ADD CONSTRAINT shortlist_entries_lesson_key UNIQUE(shortlist_id,session_id);
CREATE UNIQUE INDEX shortlist_entries_legacy_centre_key ON shortlist_entries(shortlist_id,centre_id) WHERE session_id IS NULL;
CREATE INDEX shortlist_entries_session_centre_idx ON shortlist_entries(session_id,centre_id);
ALTER TABLE shortlist_entries ADD CONSTRAINT shortlist_entries_session_centre_fkey FOREIGN KEY(session_id,centre_id) REFERENCES sessions(session_id,centre_id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE shortlist_entries ADD CONSTRAINT shortlist_entries_lesson_snapshot_check CHECK
 ((session_id IS NULL AND lesson_snapshot IS NULL) OR (session_id IS NOT NULL AND lesson_snapshot IS NOT NULL AND jsonb_typeof(lesson_snapshot)='object'));
CREATE OR REPLACE FUNCTION enforce_shortlist_limit() RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN
 PERFORM 1 FROM shortlists WHERE shortlist_id=NEW.shortlist_id FOR UPDATE;
 IF (SELECT COUNT(*) FROM shortlist_entries WHERE shortlist_id=NEW.shortlist_id)>=20 THEN
  RAISE EXCEPTION 'a shortlist cannot contain more than 20 saved items' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
COMMIT;

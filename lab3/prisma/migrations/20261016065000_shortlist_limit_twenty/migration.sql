-- Retain the database safeguard and Parent-shortlist lock at the approved capacity.
CREATE OR REPLACE FUNCTION "enforce_shortlist_limit"()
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
    ) >= 20 THEN
        RAISE EXCEPTION 'a shortlist cannot contain more than 20 centres'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

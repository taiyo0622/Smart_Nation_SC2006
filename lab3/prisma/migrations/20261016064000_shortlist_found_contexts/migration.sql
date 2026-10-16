-- Historical search annotations are private to the Parent-owned saved entry.
-- Existing saves remain explicitly without recorded provenance; no context is inferred.
ALTER TABLE "shortlist_entries"
ADD COLUMN "found_contexts" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "shortlist_entries"
ADD CONSTRAINT "shortlist_entries_found_contexts_array"
CHECK (jsonb_typeof("found_contexts") = 'array');

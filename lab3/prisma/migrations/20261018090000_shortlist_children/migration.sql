BEGIN;
-- Existing saved entries remain unassigned. Deletion removes tag links only.
CREATE TABLE shortlist_entry_children (
 entry_id UUID NOT NULL REFERENCES shortlist_entries(entry_id) ON DELETE CASCADE ON UPDATE CASCADE,
 child_id UUID NOT NULL REFERENCES child_profiles(child_id) ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY(entry_id,child_id)
);
CREATE INDEX shortlist_entry_children_child_idx ON shortlist_entry_children(child_id);
ALTER TABLE shortlist_entry_children ENABLE ROW LEVEL SECURITY;
COMMIT;

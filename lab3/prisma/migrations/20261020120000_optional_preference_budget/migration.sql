-- Preserve every existing preference and budget. NULL explicitly means no fee filter.
ALTER TABLE search_preferences ALTER COLUMN budget DROP NOT NULL;

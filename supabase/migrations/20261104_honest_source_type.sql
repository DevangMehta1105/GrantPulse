-- Honest data provenance for schemes.
-- 'scraped' was written by the old fixture-based "harvester", which never crawled any
-- portal live: those rows are copies of hand-written fixtures, some of which described
-- programmes that do not exist. They are re-labelled 'legacy_fixture' and shown in the
-- app as "Synthetic demo" with a warning. Delete them once no application references them.
-- Run this once in the Supabase SQL editor.

ALTER TABLE schemes DROP CONSTRAINT IF EXISTS schemes_source_type_check;

UPDATE schemes SET source_type = 'legacy_fixture' WHERE source_type = 'scraped';

ALTER TABLE schemes
  ADD CONSTRAINT schemes_source_type_check
  CHECK (source_type IN ('curated', 'manual', 'csv', 'legacy_fixture'));

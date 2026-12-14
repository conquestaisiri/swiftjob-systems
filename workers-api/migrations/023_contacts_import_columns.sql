-- SwiftJob - contact import columns.
-- The admin contacts CSV importer detects city/country/source/notes and
-- referral/job/meeting context columns, but the contacts table had nowhere
-- to store them, so imported values were silently dropped. Additive only.

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS referred_by text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS job_title text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS meeting_url text;

-- Add application routing and URL verification provenance columns to jobs (Non-destructive)
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS application_url TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS original_url TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS verified_domain TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS verification_reason TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_jobs_verification_status ON jobs (verification_status);

-- Application Routing, ATS Integration & Audit Constraints (Non-destructive)
ALTER TABLE applications ADD COLUMN IF NOT EXISTS company_id TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS application_method TEXT NOT NULL DEFAULT 'careerhub_direct';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS external_application_url TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS ats_provider TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS ats_application_id TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS submission_reference TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS submission_confirmation_type TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS submission_timestamp TIMESTAMPTZ;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS cover_letter TEXT DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS last_status_updated TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_unique_active
  ON applications (user_id, job_id)
  WHERE status NOT IN ('Draft', 'Withdrawn');

CREATE INDEX IF NOT EXISTS idx_applications_user_status
  ON applications (user_id, status, updated_at DESC);

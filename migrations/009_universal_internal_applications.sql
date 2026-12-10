-- Universal Internal Application Engine: company authorization & application provenance (Non-destructive)
ALTER TABLE companies ADD COLUMN IF NOT EXISTS authorize_internal_applications BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS verified_domain TEXT DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS claimed_directory_id TEXT DEFAULT '';

ALTER TABLE applications ADD COLUMN IF NOT EXISTS employer_id TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS application_source TEXT NOT NULL DEFAULT 'careerhub';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS authorization_status TEXT NOT NULL DEFAULT 'verified';

CREATE INDEX IF NOT EXISTS idx_companies_verified_domain ON companies (verified_domain);
CREATE INDEX IF NOT EXISTS idx_applications_employer_id ON applications (employer_id);

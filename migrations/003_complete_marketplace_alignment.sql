-- CareerHub Phase 3 Migration: Complete Marketplace Schema Alignment & Company Directory

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Align users table
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('candidate', 'employer', 'recruiter', 'admin'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'local';
ALTER TABLE users ADD COLUMN IF NOT EXISTS picture TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id TEXT;

-- Align resumes table (files stored in private object/disk storage, never inside PostgreSQL)
ALTER TABLE resumes ALTER COLUMN file_url DROP NOT NULL;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS storage_key TEXT NOT NULL DEFAULT '';

-- Align jobs table for full employer/admin workflow
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_status_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_status_check CHECK (
  status IN ('active', 'Draft', 'Pending Approval', 'Approved', 'Published', 'Paused', 'Closed', 'Rejected', 'paused', 'closed')
);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS company TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS logo TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS department TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Technology';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_level TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS min_exp INTEGER DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS max_exp INTEGER DEFAULT 3;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS education TEXT DEFAULT 'Any Qualification';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'Full-Time';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS employment_type TEXT DEFAULT 'Full-time';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_mode TEXT DEFAULT 'Work from Office';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS vacancies INTEGER DEFAULT 1;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary TEXT DEFAULT 'Not Disclosed';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_min NUMERIC;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_max NUMERIC;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_period TEXT DEFAULT 'Annual';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS deadline DATE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS allow_freshers BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS allow_internships BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS accept_remote BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS resume_required BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS cover_letter_required BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS screening_questions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS is_remote BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS is_live BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_jobs_status_posted ON jobs(status, posted_at DESC);

-- Align applications & recruiters
ALTER TABLE applications ADD COLUMN IF NOT EXISTS job_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE recruiters ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '';
ALTER TABLE recruiters ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- Company Discovery Directory (independent from jobs table)
CREATE TABLE IF NOT EXISTS company_directory (
  company_id TEXT PRIMARY KEY,
  official_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
  website TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  industry TEXT DEFAULT 'Technology',
  headquarters TEXT DEFAULT 'India',
  operating_countries JSONB NOT NULL DEFAULT '["India"]'::jsonb,
  india_presence BOOLEAN NOT NULL DEFAULT TRUE,
  company_size TEXT DEFAULT '1000+',
  verification_status TEXT NOT NULL DEFAULT 'verified',
  data_source TEXT NOT NULL DEFAULT 'seed-catalog',
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_company_dir_display ON company_directory(LOWER(display_name));
CREATE INDEX IF NOT EXISTS idx_company_dir_official ON company_directory(LOWER(official_name));

-- Saved Jobs, Job Reports & Password Resets
CREATE TABLE IF NOT EXISTS saved_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  job_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_jobs_user_job ON saved_jobs(user_id, job_id);

CREATE TABLE IF NOT EXISTS job_reports (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


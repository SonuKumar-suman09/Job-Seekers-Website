-- Align applications_status_check with full CareerHub application status lifecycle (Non-destructive)
ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (
  status IN (
    'Saved',
    'Not Applied',
    'In Progress',
    'External Pending',
    'Applied',
    'Draft',
    'Submitted',
    'Pending',
    'Under Review',
    'Shortlisted',
    'Assessment',
    'Interview',
    'Interview Scheduled',
    'Interview Completed',
    'Selected',
    'Rejected',
    'Withdrawn',
    'Closed'
  )
);

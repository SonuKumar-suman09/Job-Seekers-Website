# Database Design

PostgreSQL DDL migrations live in:
- [001_application_platform.sql](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/migrations/001_application_platform.sql)
- [002_marketplace_expansion.sql](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/migrations/002_marketplace_expansion.sql)

## Core Tables & Constraints
- `users` (`role` in `candidate | employer | recruiter | admin`, `status` in `active | suspended`)
- `user_profiles` (1:1 with `users`, storing education, skills, experience, social links)
- `resumes` (`user_id` FK, private `storage_key`, `is_default`)
- `companies` (`slug` unique, `verification_status` in `pending | verified | rejected | suspended`)
- `company_members` (`unique(company_id, user_id)`)
- `jobs` (`company_id`, `application_type` in `internal | external`, `status`)
- `applications` (unique partial index `idx_unique_active_application` on `(user_id, job_id)` where `status NOT IN ('Draft', 'Withdrawn')`)
- `application_events` (append-only status history)
- `application_notes` (company-isolated private recruiter notes)
- `interviews`, `assessments`, `assessment_submissions`, `conversations`, `messages`, `notifications`, `subscriptions`, `audit_logs`, `login_history`.

# API Specification

## Authentication
- `GET /api/config` — Public runtime config (`googleEnabled`, `passwordAuthEnabled`)
- `GET /api/auth/me` — Current session user & role
- `POST /api/auth/google` — Google ID token verification
- `POST /api/auth/register-candidate | register-employer | register-recruiter` — Role-specific signup (`admin` blocked)
- `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`

## Discovery & Public Profiles
- `GET /api/companies?q=...` — Hybrid company search + Clearbit discovery
- `GET /api/jobs` — Internal + external jobs with multi-select filters & freshness metadata
- `GET /api/marketplace/companies/:slug` — Public company profile & active jobs

## Candidate & Applications
- `GET/PUT /api/profile` — Profile management
- `GET/POST/PATCH/DELETE /api/resumes` & `GET /api/resumes/:id/download` — Private resume vault + signed URLs
- `GET/POST /api/applications`, `GET /api/applications/:id`, `POST /api/applications/:id/confirm-external`, `POST /api/applications/:id/withdraw`
- `GET /api/events` — Real-time SSE stream
- `GET/POST /api/notifications*`, `GET /api/candidate/interviews`, `GET/POST /api/candidate/assessments*`

## Employer, Recruiter, Messaging & Admin
- `GET /api/employer/overview`, `GET/PUT /api/employer/company`, `GET /api/employer/team`
- `GET/POST /api/employer/jobs`, `POST /api/employer/jobs/:id/status`, `POST /api/employer/jobs/:id/duplicate`
- `GET /api/employer/candidates/search`, `GET/POST /api/employer/applications/:id/notes`
- `GET/POST/PATCH /api/employer/interviews*`, `GET/POST /api/employer/assessments*`
- `PATCH /api/recruiter/applications/:id/status`
- `GET/POST /api/messages/conversations*`
- `GET /api/admin/dashboard`, `PATCH /api/admin/users/:id/status`, `PATCH /api/admin/companies/:id/verify`, `PATCH /api/admin/jobs/:id/moderate`

## AI Intelligence
- `GET /api/jobs/:id/match`, `POST /api/ai/parse-resume`, `POST /api/ai/interview-prep`, `GET /api/ai/career-copilot`

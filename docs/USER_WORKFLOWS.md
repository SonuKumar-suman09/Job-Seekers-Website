# User Workflows

## 1. Candidate Workflow
1. Register via Google Sign-In or Candidate Signup (`create-account.html` -> `POST /api/auth/register-candidate`).
2. Complete profile & upload PDF/DOCX resume (`POST /api/resumes`).
3. Search jobs using the 9 multi-select filters (`home.html`).
4. **Internal Jobs**: Click **Apply Now** -> autofilled modal -> preview -> submit -> `APP-YYYYMMDD-XXXXXX` generated -> tracked in real time via SSE.
5. **External Jobs**: Click **Apply on Company Website** -> opens official portal -> return & click **Record as Applied** (`Application Recorded`).
6. Track timeline (`application.html?id=...`), withdraw if needed, and receive real-time status/interview/message notifications.

## 2. Employer & Recruiter Workflow
1. Register Employer (`POST /api/auth/register-employer`) or Recruiter (`POST /api/auth/register-recruiter`).
2. Manage Company Profile (`employer.html` -> `PUT /api/employer/company`) and preview `/companies/:slug`.
3. Create jobs (`Draft` -> `Pending Approval` -> `Published` / `Paused` / `Closed`).
4. Review applicants in the Kanban ATS, add private recruiter notes, download authorized resumes, schedule interviews, assign assessments, and message candidates.

## 3. Admin Workflow
1. Sign in with an `admin` account (public `admin` registration is blocked).
2. Verify/suspend companies, approve/reject/close jobs, suspend/restore users, and inspect `audit_logs` (`admin.html`).

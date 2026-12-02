# CareerHub — Full-Stack Job Marketplace & ATS Platform

A full-stack job discovery, Applicant Tracking System (ATS), and recruitment marketplace built with HTML/CSS/Tailwind/JavaScript, Node.js, Express, Neon PostgreSQL, Razorpay UPI/QR payments, and Docker.

## Live Demo

[Open the deployed website](https://job-seeker-website-black.vercel.app/)

---

## Key Features

- **Unified Multi-Role Portals:**
  - **Candidate Portal (`dashboard.html` & `home.html`):** Live job discovery, multi-select searchable filters, skill match scoring, application wizard, timeline tracking, resume manager, saved jobs, and real-time SSE notifications.
  - **Employer & Recruiter Portal (`employer.html`):** Company profile & verification requests, job posting, Kanban/table ATS, candidate search, interview scheduling, assessments, messaging, team management, and subscription billing.
  - **Admin Control Panel (`admin-login.html` & `admin.html`):** User management, company verification review, job moderation, application monitoring, audit logs, and analytics.
- **Unified Authentication & Security:**
  - Local email/password (`scrypt` salted hashes) + server-verified Google Sign-In (`HttpOnly`, `SameSite=Lax` signed session cookies).
  - Role-based access control (`candidate`, `employer`, `recruiter`, `admin`, `moderator`, `support`), auth rate limiting, CORS origin restrictions, security headers, and static protection blocking `/data`, `/services`, `/routes`, `/private_uploads`, and dotfiles.
- **Razorpay UPI & Dynamic QR Billing:**
  - Employer subscription plans with Google Pay, PhonePe, Paytm, BHIM/UPI checkout, dynamic UPI QR codes, HMAC signature verification, and raw-body webhook verification (`/api/webhooks/razorpay`).
- **Private Resume Storage:**
  - Magic-byte validation (`.pdf`, `.doc`, `.docx`, max 5 MB), path-traversal containment via `services/storageAdapter.js`, and HMAC-signed download URLs.

---

## Architecture

```text
Browser (Candidate / Employer / Admin Portals)
  |
  +--> Express Server (server.js, port 8000)
         |
         +--> /api/auth/*          (Google Sign-In + scrypt Local Auth + HttpOnly Cookies)
         +--> /api/jobs, /api/companies, /api/applications
         +--> /api/employer/*      (ATS, Jobs, Interviews, Razorpay Billing)
         +--> /api/admin/*         (Moderation, Verification, Audit Logs)
         +--> /api/webhooks/razorpay (Raw-body HMAC webhook verification)
         +--> /api/events          (Real-time SSE Notifications)
         +--> Neon PostgreSQL (DATABASE_URL with SSL) / JSON fallback
         +--> Private Resume Storage (/app/private_uploads/resumes or S3 adapter)
```

---

## Local Setup (Node.js)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from `.env.example` and configure your keys (`SESSION_SECRET`, `DATABASE_URL`, etc.):
   ```bash
   cp .env.example .env
   ```
3. *(Optional)* Back up and run PostgreSQL migrations:
   ```bash
   npm run db:backup
   npm run db:migrate
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:8000` in your browser.

---

## Docker & Production Deployment

- **Production container:**
  ```bash
  docker compose up --build -d
  ```
- **Development container (live reload + optional local PostgreSQL):**
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
  # Or with local PostgreSQL container:
  docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile local-db up --build
  ```
- **Health & Readiness Probes:**
  - Liveness: `GET /api/health`
  - Readiness: `GET /api/ready`

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete hosting comparison, Neon PostgreSQL migration guide, HTTPS/domain setup, and Razorpay webhook checklist.

---

## Environment Variables

See [`.env.example`](.env.example):

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Optional | Server port (defaults to `8000`) |
| `NODE_ENV` | Recommended | `development` or `production` |
| `APP_URL` | Production | Public base URL (e.g. `https://careerhub.example.com`) |
| `ALLOWED_ORIGINS` | Production | Comma-separated allowed CORS origins |
| `SESSION_SECRET` | Required | 32+ char secret for `HttpOnly` session cookies & signed resume tokens |
| `GOOGLE_CLIENT_ID` | For Google Sign-In | Google OAuth 2.0 Web Client ID |
| `DATABASE_URL` | For PostgreSQL | Neon PostgreSQL connection string (`sslmode=require`) |
| `PGSSL` | Optional | `true` for SSL connections |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | For Payments | Razorpay API keys (use `rzp_test_...` for Test Mode) |
| `RAZORPAY_WEBHOOK_SECRET` | For Webhooks | Razorpay webhook signing secret |
| `STORAGE_DRIVER` | Optional | `local` (default Docker volume) or `s3` |

---

## CI/CD

GitHub Actions workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs dependency installation, `.env` leak checks, JS syntax validation, module smoke tests, and `docker build`.

---

## Author

**Sonu Kumar Suman** · [GitHub](https://github.com/SonuKumar-suman09) · [Portfolio](https://sonu123.vercel.app/)

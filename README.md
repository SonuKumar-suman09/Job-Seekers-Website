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

## System Architecture Diagram

```mermaid
flowchart TD
    Browser["Browser Client (Candidate / Employer / Admin)"] --> Server["Express Server (server.js :8000)"]
    Server --> Auth["Unified Auth (Google OAuth + scrypt Local + HttpOnly Cookies)"]
    Server --> API["Marketplace & ATS APIs (/api/jobs, /api/applications, /api/employer, /api/admin)"]
    Server --> SSE["Real-Time SSE Hub (/api/events)"]
    Server --> Pay["Razorpay Checkout & Webhook (/api/webhooks/razorpay)"]
    API --> PG["Neon PostgreSQL (DATABASE_URL + SSL)"]
    API --> JSON["JSON Fallback (data/platform-db.json)"]
    API --> Storage["Private Resume Storage (services/storageAdapter.js)"]
```

## End-to-End Employment Workflow

```mermaid
flowchart LR
    E1["1. Employer Registers"] --> E2["2. Creates Company Profile"]
    E2 --> E3["3. Submits Verification"]
    E3 --> A1["4. Admin Verifies Company"]
    A1 --> E4["5. Employer Posts Job"]
    E4 --> A2["6. Admin Approves Job"]
    A2 --> C1["7. Job Live in Marketplace"]
    C1 --> C2["8. Candidate Uploads Resume & Applies"]
    C2 --> R1["9. Application in Employer ATS"]
    R1 --> R2["10. Shortlist / Schedule Interview"]
    R2 --> N1["11. Real-Time SSE Notification & Timeline"]
```

## Razorpay UPI & Dynamic QR Payment Flow

```mermaid
sequenceDiagram
    participant E as Employer Portal
    participant B as CareerHub Backend
    participant R as Razorpay API
    E->>B: Select Plan & Create Order
    B->>R: Create Order / Dynamic UPI QR
    R-->>B: Order ID & QR Data
    B-->>E: Show UPI Apps (GPay/PhonePe/Paytm) & QR
    E->>R: Complete Payment
    R->>B: Webhook (X-Razorpay-Signature over rawBody)
    B->>B: Verify HMAC Signature & Idempotency
    B-->>E: Activate Subscription Plan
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

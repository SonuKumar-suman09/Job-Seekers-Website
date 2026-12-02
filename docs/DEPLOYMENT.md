# CareerHub — Dockerization & Production Deployment Guide

## 1. Architecture Overview
CareerHub runs as a unified Node.js + Express application (`server.js`) serving:
- Static frontend pages (`index.html`, `home.html`, `dashboard.html`, `employer.html`, `admin.html`, etc.)
- REST + SSE APIs (`/api/*`)
- Neon PostgreSQL (`DATABASE_URL` with SSL) + JSON fallback (`data/platform-db.json`)
- Private candidate resume storage (`private_uploads/resumes` via `services/storageAdapter.js`)
- Razorpay Test/Live checkout & raw-body webhook verification (`/api/webhooks/razorpay`)

---

## 2. Hosting Platform Comparison

| Component | Docker Host (Render / Railway / Fly.io / VPS) | Serverless (Vercel — existing `vercel.json`) |
|---|---|---|
| **Frontend + Backend** | Single container (`Dockerfile`, port `8000`) | Static + Serverless function (`api/index.js`) |
| **Neon PostgreSQL** | Persistent connection pool (`PG_POOL_MAX=10`) | Short-lived connections per invocation |
| **Resume Storage** | Persistent Docker volume (`careerhub_uploads`) works out of the box | Ephemeral `/tmp` — requires `STORAGE_DRIVER=s3` (S3/R2) |
| **SSE Notifications** | Long-lived `/api/events` works natively | Subject to serverless function timeouts |
| **Razorpay Webhooks** | `https://your-domain.com/api/webhooks/razorpay` | `https://your-domain.com/api/webhooks/razorpay` |

**Recommendation:** Deploy the Docker image (`Dockerfile`) to **Render**, **Railway**, **Fly.io**, or a **Linux VPS behind Nginx/Caddy** with **Neon PostgreSQL** and a persistent volume mounted at `/app/private_uploads`.

---

## 3. Running Locally with Docker

### Production-like Run
```bash
cp .env.example .env
# Fill in SESSION_SECRET, DATABASE_URL, GOOGLE_CLIENT_ID, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
docker compose up --build -d
```
Check health & readiness:
```bash
curl http://localhost:8000/api/health
curl http://localhost:8000/api/ready
```

### Development Run (Live Reload + Optional Local Postgres)
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
# Or with local PostgreSQL container:
docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile local-db up --build
```

---

## 4. Database Backup & Safe Migration (Neon PostgreSQL)
Always back up existing data before running migrations:
```bash
npm run db:backup
npm run db:migrate
```
Never delete `backups/` or `data/platform-db.json` until PostgreSQL row counts and integrity are verified.

---

## 5. Production Checklist (HTTPS, Secrets & Webhooks)
1. **Generate strong `SESSION_SECRET`:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. **Set `NODE_ENV=production`**, `APP_URL=https://your-domain.com`, and `ALLOWED_ORIGINS=https://your-domain.com`.
3. **Configure HTTPS** via your platform's managed TLS (Render/Railway/Fly) or Caddy/Nginx reverse proxy (`X-Forwarded-Proto: https` is honored via `app.set('trust proxy', 1)`).
4. **Razorpay Webhook:** In Razorpay Dashboard → Webhooks, set URL to `https://your-domain.com/api/webhooks/razorpay`, select `payment.captured`, `payment.failed`, `qr_code.credited`, and copy the signing secret into `RAZORPAY_WEBHOOK_SECRET`.
5. **Switch from Test to Live:** Keep `rzp_test_...` keys until all E2E payment checks pass; only swap to `rzp_live_...` with explicit approval.

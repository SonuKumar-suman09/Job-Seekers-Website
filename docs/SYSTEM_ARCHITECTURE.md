# System Architecture

CareerHub runs as a modular monolith in Node.js (Express 5), deployable locally or via Vercel Serverless (`api/index.js`).

## Modules
- **API Gateway & Core Aggregator** ([server.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/server.js)): Google OAuth2 (JWKS verification + `HttpOnly` HMAC session cookie), static asset serving, rate limiting, live ATS job aggregation, freshness classification, and `/api/jobs` + `/api/companies`.
- **Multi-Role Marketplace Router** ([routes/marketplaceRoutes.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/routes/marketplaceRoutes.js)): Candidate/Employer/Recruiter registration, Employer/Recruiter ATS, Interview Scheduling, Assessments, Messaging, Admin Moderation, and AI endpoints.
- **Database & Storage Layer** ([services/platformDb.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/services/platformDb.js)): Persistent JSON store (`data/platform-db.json` locally, `/tmp/careerhub-data/platform-db.json` on Vercel) paired with PostgreSQL migrations (`migrations/001_application_platform.sql`, `migrations/002_marketplace_expansion.sql`).
- **Company Discovery Engine** ([services/companyStore.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/services/companyStore.js)): Indexed alias/fuzzy search + Clearbit external discovery + 5-minute TTL cache.
- **Real-Time Event Hub** ([services/realtimeHub.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/services/realtimeHub.js)): SSE stream (`GET /api/events`) with client-side polling fallback (`platform.js`).
- **AI Intelligence Engine** ([services/aiEngine.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/services/aiEngine.js)): Deterministic weighted matching, resume parsing, interview prep, and career copilot.

# CareerHub India — Project Overview

CareerHub is an India-focused job discovery, preparation, and application marketplace connecting **Candidates**, **Employers**, **Recruiters**, and **Platform Administrators** on a unified Node.js + Express backend.

## Core Pillars
1. **Discover**: Hybrid Company Discovery (`services/companyStore.js`) + Live Job Aggregation (`server.js`) combining internal employer listings (`CareerHub Direct`) with live external ATS/remote boards (Greenhouse, Lever, Jobicy India, Remotive).
2. **Prepare**: AI Career Intelligence (`services/aiEngine.js`) providing explainable job compatibility scoring, resume skill extraction with user confirmation, interview prep questions, and skill-gap guidance.
3. **Apply & Track**: In-platform application modal (`platform.js`), private resume vault with HMAC-signed URLs, unique `APP-YYYYMMDD-XXXXXX` IDs, 12-stage tracking tabs (`home.html` / `home.js`), and real-time Server-Sent Events (`services/realtimeHub.js`).
4. **Hire & Govern**: SaaS Employer & Recruiter Dashboard (`employer.html`), Kanban ATS, Interview Scheduling, Assessments, Candidate Messaging, Public Company Profiles (`company.html`), and Admin Control Panel (`admin.html`).

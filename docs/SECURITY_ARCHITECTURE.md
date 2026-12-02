# Security Architecture

- **Authentication**: Google ID token verification via Google JWKS + `scrypt` salted password hashing (`crypto.scryptSync` & `timingSafeEqual`) + `HttpOnly`, `SameSite=Lax`, HMAC-SHA256 signed session cookies (`careerhub_session`).
- **Authorization & Tenant Isolation**: `requireAuth` and `requireRole` middleware enforce RBAC on the server. Employers and recruiters are scoped strictly to their `companyId` (`assertCompanyAccess`).
- **Private Resume Vault**: Uploaded PDF/DOC/DOCX files (max 5 MB, PDF magic-byte verified) are stored outside the static web root (`private_uploads/resumes/`) and served only via short-lived HMAC-signed URLs or verified owner/company-recruiter session.
- **Rate Limiting & XSS/Injection Safety**: `apiRateLimit` protects `/api/*`; all dynamic UI rendering escapes HTML entities; parameterized SQL migrations prevent SQL injection.
- **Audit Logs**: Administrative actions and status transitions are recorded in `auditLogs` and `applicationEvents`.

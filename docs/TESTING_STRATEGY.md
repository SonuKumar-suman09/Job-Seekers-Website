# Testing Strategy

1. **Syntax & Static Verification**: `node --check` on all backend and frontend JavaScript modules.
2. **Company Discovery & Job Filter Suite**: Automated API suite verifying `/api/companies` (popular, trending, alias, fuzzy typo, Clearbit external discovery, unknown fallback) and `/api/jobs` (multi-select filters, zero-job company state).
3. **Application & Real-Time SSE Suite**: Verifies candidate registration, profile save, PDF upload + signed download, internal application submission (`APP-...` ID), duplicate prevention (`409`), external recording + withdrawal, and SSE delivery.
4. **Multi-Role & Security Suite**: Verifies Candidate, Employer, Recruiter, Admin workflows, public `admin` signup rejection (`400`), and cross-company tenant isolation (`403` on private notes, status updates, resume downloads, and admin/employer routes).

# CareerHub — Job Seeker Website

A job discovery and application-tracking web application built with vanilla HTML, CSS, JavaScript, and a lightweight Node.js / Express backend for server-verified Google Sign-In and HttpOnly session cookies.

## Live demo

[Open the deployed website](https://job-seeker-website-black.vercel.app/)

## Features

- Browse, search, and filter curated job listings by title, company, location, job type, salary range, and category.
- Clear static-listing snapshot dates (`Posted` / `Updated`) and external career-site links with safety attributes (`rel="noopener noreferrer"`).
- Loading, empty, and error states for job search and filtering.
- Server-verified Google Sign-In using Google Identity Services (GIS) with signed `HttpOnly`, `SameSite=Lax` session cookies.
- Saved jobs, application tracking, and profile customization stored locally in browser storage with malformed/unavailable storage protection.

## Architecture

```text
Browser (Vanilla HTML/CSS/JS)
  |
  +--> /api/config        (fetches public GOOGLE_CLIENT_ID if configured)
  +--> /api/auth/google   (verifies Google ID token against Google JWKS, sets HttpOnly cookie)
  +--> /api/auth/me       (returns verified session user)
  +--> /api/auth/logout   (clears session cookie)
  +--> localStorage       (saved jobs, application tracking, profile preferences)
```

## Local setup

1. Enter the application directory:

```bash
cd "Desktop/Project/job seeker website"
```

2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file from `.env.example`:

```bash
cp .env.example .env
```

4. Start the Express server:

```bash
npm start
```

5. Open `http://localhost:8000` in your browser.

> **Note:** Opening HTML files via `file://` or `python -m http.server` will not start the `/api/*` endpoints, so Google Sign-In will display a setup notice while the rest of the app remains usable.

## Environment variables

See [`.env.example`](.env.example):

| Variable | Required | Description |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | For Google Sign-In | Google OAuth 2.0 Web Client ID (`.apps.googleusercontent.com`) |
| `SESSION_SECRET` | Recommended in production | Random 32+ character secret used to sign `HttpOnly` session cookies |
| `PORT` | Optional | Server port (defaults to `8000`) |
| `NODE_ENV` | Optional | Set to `production` when deployed behind HTTPS so `Secure` cookies are enforced |

## Google OAuth configuration (Google Cloud Console)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. Configure the **OAuth consent screen** (External or Internal) and add your app name and support email.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
4. Choose **Web application**.
5. Add **Authorized JavaScript origins**:
   - Local development: `http://localhost:8000`
   - Production (Vercel): `https://your-vercel-domain.vercel.app`
6. Add **Authorized redirect URIs** (if using redirect-based flows alongside GIS):
   - `http://localhost:8000`
   - `https://your-vercel-domain.vercel.app`
7. Copy the generated **Client ID** into `GOOGLE_CLIENT_ID` in `.env` (locally) and in your Vercel Project Settings → Environment Variables (for deployment).

## Current limitations

- **Static sample job catalog**: Job listings are curated static entries with snapshot dates (last reviewed Feb 1, 2026), not a live employer feed. Always verify active openings on the company's official career page.
- **Password login disabled**: Email/password login and registration are intentionally disabled because no server-side user database is configured. Plaintext passwords are never stored in `localStorage`.
- **Browser-side persistence**: Saved jobs, application history, and profile edits are stored in the user's browser `localStorage` and do not sync across devices.

## Author

**Sonu Kumar Suman** · [GitHub](https://github.com/SonuKumar-suman09) · [Portfolio](https://sonu123.vercel.app/)

# Deployment Guide

## Local Development
1. Copy `.env.example` to `.env` and set `GOOGLE_CLIENT_ID` and `SESSION_SECRET`.
2. Run `npm install` and `npm start` (serves on `http://localhost:8000`).

## Vercel Deployment
1. Connect the GitHub repository to Vercel (`vercel.json` bundles root static files and routes `/api/*` via `api/index.js`).
2. In **Vercel Project Settings -> Environment Variables**, add:
   - `GOOGLE_CLIENT_ID`
   - `SESSION_SECRET` (random 64-hex secret)
3. Add your Vercel domain (e.g. `https://job-seekers-website.vercel.app`) to **Authorized JavaScript origins** in Google Cloud Console.
4. For multi-instance production durability, provision PostgreSQL (apply `migrations/001_application_platform.sql` and `migrations/002_marketplace_expansion.sql`) and S3/Supabase Storage for resumes.

const fs = require('fs');
const path = require('path');
const pgPool = require('../services/pgPool');

const ROOT = path.join(__dirname, '..');
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {}
}

const MIGRATIONS = [
  '001_application_platform.sql',
  '002_marketplace_expansion.sql',
  '003_complete_marketplace_alignment.sql',
  '003_payments_billing.sql',
  '004_admin_portal.sql',
  '005_welcome_email_feedback.sql',
  '006_application_routing_ats.sql',
  '007_fix_applications_status_check.sql',
  '008_jobs_application_verification.sql',
  '009_universal_internal_applications.sql'
];

async function applySqlMigrations(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const applied = [];
  for (const file of MIGRATIONS) {
    const res = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
    if (res.rowCount > 0) continue;
    const sql = fs.readFileSync(path.join(ROOT, 'migrations', file), 'utf8');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
    applied.push(file);
  }
  return applied;
}

async function backfillJsonToPostgres(client) {
  const counts = {};
  const dbPath = path.join(ROOT, 'data', 'platform-db.json');
  const companiesPath = path.join(ROOT, 'data', 'companies.json');

  if (fs.existsSync(dbPath)) {
    const d = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

    for (const u of d.users || []) {
      await client.query(
        `INSERT INTO users (id, name, email, phone, role, status, email_verified, password_hash, company_id, provider, picture, profile_data, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [u.id, u.name, u.email, u.phone || '', u.role || 'candidate', u.status || 'active', Boolean(u.emailVerified), u.passwordHash || null, u.companyId || null, u.provider || 'local', u.picture || '', JSON.stringify(u.profile_data || {}), u.createdAt || new Date().toISOString(), u.updatedAt || new Date().toISOString()]
      );
    }
    counts.users = (d.users || []).length;

    for (const p of d.userProfiles || []) {
      await client.query(
        `INSERT INTO user_profiles (id, user_id, education, skills, experience, social_links, default_cover_letter, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [p.id, p.user_id, JSON.stringify(p.education || {}), JSON.stringify(p.skills || []), JSON.stringify(p.experience || {}), JSON.stringify(p.social_links || {}), p.defaultCoverLetter || '', p.updated_at || new Date().toISOString()]
      );
    }
    counts.userProfiles = (d.userProfiles || []).length;

    for (const r of d.resumes || []) {
      await client.query(
        `INSERT INTO resumes (id, user_id, file_url, storage_key, file_name, file_type, file_size, is_default, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO NOTHING`,
        [r.id, r.user_id, '', r.storage_key || '', r.file_name, r.file_type, r.file_size || 0, Boolean(r.is_default), r.created_at || new Date().toISOString()]
      );
    }
    counts.resumes = (d.resumes || []).length;

    for (const c of d.employerCompanies || []) {
      await client.query(
        `INSERT INTO companies (id, slug, official_name, logo_url, cover_url, website, industry, company_size, headquarters, founded_year, about, description, technologies, benefits, social_links, office_locations, contact_email, contact_phone, verification_status, owner_user_id, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
         ON CONFLICT (id) DO NOTHING`,
        [c.id, c.slug, c.officialName, c.logoUrl || '', c.coverUrl || '', c.website || '', c.industry || '', c.size || '', c.headquarters || '', c.foundedYear || '', c.about || '', c.description || '', JSON.stringify(c.technologies || []), JSON.stringify(c.benefits || []), JSON.stringify(c.socialLinks || {}), JSON.stringify(c.officeLocations || []), c.contactEmail || '', c.contactPhone || '', c.verificationStatus || 'pending', c.ownerUserId || null, c.createdAt || new Date().toISOString(), c.updatedAt || new Date().toISOString()]
      );
    }
    counts.companies = (d.employerCompanies || []).length;

    for (const m of d.companyMembers || []) {
      await client.query(
        `INSERT INTO company_members (id, company_id, user_id, role, designation, status, permissions, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [m.id, m.companyId, m.userId, m.role || 'recruiter', m.designation || '', m.status || 'active', JSON.stringify(m.permissions || []), m.createdAt || new Date().toISOString()]
      );
    }
    counts.companyMembers = (d.companyMembers || []).length;

    for (const rec of d.recruiters || []) {
      await client.query(
        `INSERT INTO recruiters (id, user_id, company_id, company_name, status, permissions, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [rec.id, rec.user_id, rec.company_id, rec.company_name || '', rec.status || 'active', JSON.stringify(rec.permissions || []), rec.created_at || new Date().toISOString()]
      );
    }
    counts.recruiters = (d.recruiters || []).length;

    for (const j of d.internalJobs || []) {
      await client.query(
        `INSERT INTO jobs (id, title, company_id, company, logo, department, category, description, location, source, application_type, external_apply_url, status, tags, experience_level, work_mode, employment_type, salary, views, created_by, posted_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         ON CONFLICT (id) DO NOTHING`,
        [j.id, j.title, j.company_id || 'cmp-careerhub-labs', j.company || '', j.logo || '', j.department || '', j.category || 'Technology', j.fullDescription || j.description || '', j.location || 'India', j.source || 'CareerHub Direct', j.application_type || 'internal', j.applyLink || null, j.status || 'Published', JSON.stringify(j.tags || []), j.experienceLevel || '', j.workMode || '', j.employmentType || j.type || '', j.salary || 'Not Disclosed', j.views || 0, j.created_by || null, j.postedAt || new Date().toISOString()]
      );
    }
    counts.jobs = (d.internalJobs || []).length;

    for (const a of d.applications || []) {
      await client.query(
        `INSERT INTO applications (id, user_id, job_id, application_type, status, resume_id, job_snapshot, submitted_data, applied_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT DO NOTHING`,
        [a.id, a.user_id, a.job_id, a.application_type || 'internal', a.status, a.resume_id || null, JSON.stringify(a.job_snapshot || {}), JSON.stringify(a.submitted_data || {}), a.applied_at || new Date().toISOString(), a.updated_at || new Date().toISOString()]
      );
    }
    counts.applications = (d.applications || []).length;

    for (const ev of d.applicationEvents || []) {
      await client.query(
        `INSERT INTO application_events (id, application_id, previous_status, new_status, description, update_source, notes, created_at)
         SELECT $1,$2,$3,$4,$5,$6,$7,$8
         WHERE EXISTS (SELECT 1 FROM applications WHERE id = $2)
         ON CONFLICT (id) DO NOTHING`,
        [ev.id, ev.application_id, ev.previous_status || null, ev.new_status, ev.description, ev.update_source, ev.notes || '', ev.created_at || new Date().toISOString()]
      );
    }
    counts.applicationEvents = (d.applicationEvents || []).length;

    for (const n of d.applicationNotes || []) {
      await client.query(
        `INSERT INTO application_notes (id, application_id, company_id, author_id, note, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO NOTHING`,
        [n.id, n.applicationId, n.companyId, n.authorId, n.note, n.createdAt || new Date().toISOString()]
      );
    }
    counts.applicationNotes = (d.applicationNotes || []).length;

    for (const iv of d.interviews || []) {
      await client.query(
        `INSERT INTO interviews (id, application_id, job_id, company_id, candidate_id, interviewer_name, interview_type, interview_date, start_time, end_time, meeting_link, instructions, notes, status, feedback, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (id) DO NOTHING`,
        [iv.id, iv.applicationId, iv.jobId, iv.companyId, iv.candidateId, iv.interviewerName || 'Interviewer', iv.interviewType, iv.date, iv.startTime, iv.endTime || '', iv.meetingLink || '', iv.instructions || '', iv.notes || '', iv.status || 'Scheduled', iv.feedback || '', iv.createdBy || iv.candidateId, iv.createdAt || new Date().toISOString(), iv.updatedAt || new Date().toISOString()]
      );
    }
    counts.interviews = (d.interviews || []).length;

    for (const nt of d.notifications || []) {
      await client.query(
        `INSERT INTO notifications (id, user_id, application_id, title, message, is_read, created_at)
         VALUES ($1,$2,(SELECT id FROM applications WHERE id = $3),$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [nt.id, nt.user_id, nt.application_id || null, nt.title, nt.message, Boolean(nt.is_read), nt.created_at || new Date().toISOString()]
      );
    }
    counts.notifications = (d.notifications || []).length;

    for (const sub of d.subscriptions || []) {
      await client.query(
        `INSERT INTO subscriptions (id, company_id, plan, status, max_active_jobs, billing_active, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [sub.id, sub.companyId, sub.plan || 'Free Employer', sub.status || 'active', sub.maxActiveJobs || 5, Boolean(sub.billingActive), sub.createdAt || new Date().toISOString()]
      );
    }
    counts.subscriptions = (d.subscriptions || []).length;

    for (const al of d.auditLogs || []) {
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, details, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [al.id, al.actor_id, al.action, al.target_type, al.target_id, JSON.stringify(al.details || {}), al.created_at || new Date().toISOString()]
      );
    }
    counts.auditLogs = (d.auditLogs || []).length;
  }

  if (fs.existsSync(companiesPath)) {
    const list = JSON.parse(fs.readFileSync(companiesPath, 'utf8'));
    if (Array.isArray(list)) {
      for (const c of list) {
        await client.query(
          `INSERT INTO company_directory (company_id, official_name, display_name, aliases, website, logo_url, industry, headquarters, operating_countries, india_presence, company_size, verification_status, data_source, is_popular, is_trending, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           ON CONFLICT (company_id) DO NOTHING`,
          [c.company_id, c.official_name, c.display_name, JSON.stringify(c.aliases || []), c.website || '', c.logo_url || '', c.industry || 'Technology', c.headquarters || 'India', JSON.stringify(c.operating_countries || ['India']), Boolean(c.india_presence), c.company_size || '1000+', c.verification_status || 'verified', c.data_source || 'seed-catalog', Boolean(c.is_popular), Boolean(c.is_trending), c.created_at || new Date().toISOString(), c.updated_at || new Date().toISOString()]
        );
      }
      counts.companyDirectory = list.length;
    }
  }

  return counts;
}

async function runMigration() {
  if (!pgPool.isConfigured()) {
    console.error('[Migrate] DATABASE_URL is not configured. Set DATABASE_URL in .env before running PostgreSQL migration.');
    process.exitCode = 1;
    return null;
  }

  return pgPool.withTransaction(async (client) => {
    const applied = await applySqlMigrations(client);
    const backfilled = await backfillJsonToPostgres(client);
    return { applied, backfilled };
  });
}

if (require.main === module) {
  runMigration()
    .then((res) => {
      if (res) {
        console.log('[Migrate] Completed successfully:', JSON.stringify(res, null, 2));
      }
      return pgPool.closePool();
    })
    .catch(async (err) => {
      console.error('[Migrate] Failed (rolled back):', err.message);
      await pgPool.closePool();
      process.exit(1);
    });
}

module.exports = { applySqlMigrations, backfillJsonToPostgres, runMigration };


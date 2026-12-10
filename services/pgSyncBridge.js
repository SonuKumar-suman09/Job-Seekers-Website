const pgPool = require('./pgPool');
const { applySqlMigrations, backfillJsonToPostgres } = require('../scripts/migrateToPostgres');

let initialized = false;

async function bootstrapPostgres(platformDbRef, companyStoreRef) {
  if (!pgPool.isConfigured() || initialized) return false;
  try {
    await pgPool.withTransaction(async (client) => {
      await applySqlMigrations(client);
      const countRes = await client.query('SELECT COUNT(*)::int AS cnt FROM users');
      if ((countRes.rows[0]?.cnt || 0) === 0) {
        await backfillJsonToPostgres(client);
      }
    });

    await loadAllFromPostgres(platformDbRef, companyStoreRef);
    initialized = true;
    console.log('[Postgres] Connected and synchronized with PostgreSQL pool.');
    return true;
  } catch (err) {
    console.error('[Postgres] Initialization failed, using JSON fallback:', err.message);
    return false;
  }
}

async function loadAllFromPostgres(platformDbRef, companyStoreRef) {
  if (!pgPool.isConfigured()) return;
  const db = platformDbRef.getDb();

  const [
    usersRes, profRes, resRes, cmpRes, memRes, recRes, jobsRes,
    appsRes, evRes, notesRes, intvRes, ntfRes, savRes, subRes, audRes, dirRes
  ] = await Promise.all([
    pgPool.query('SELECT * FROM users'),
    pgPool.query('SELECT * FROM user_profiles'),
    pgPool.query('SELECT * FROM resumes ORDER BY created_at DESC'),
    pgPool.query('SELECT * FROM companies'),
    pgPool.query('SELECT * FROM company_members'),
    pgPool.query('SELECT * FROM recruiters'),
    pgPool.query('SELECT * FROM jobs ORDER BY posted_at DESC'),
    pgPool.query('SELECT * FROM applications ORDER BY updated_at DESC'),
    pgPool.query('SELECT * FROM application_events ORDER BY created_at ASC'),
    pgPool.query('SELECT * FROM application_notes ORDER BY created_at DESC'),
    pgPool.query('SELECT * FROM interviews ORDER BY created_at DESC'),
    pgPool.query('SELECT * FROM notifications ORDER BY created_at DESC'),
    pgPool.query('SELECT * FROM saved_jobs ORDER BY created_at DESC'),
    pgPool.query('SELECT * FROM subscriptions'),
    pgPool.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200'),
    pgPool.query('SELECT * FROM company_directory')
  ]);

  if (usersRes.rows.length) {
    db.users = usersRes.rows.map((u) => ({
      id: u.id, name: u.name, email: u.email, phone: u.phone || '', role: u.role,
      status: u.status || 'active', emailVerified: u.email_verified, passwordHash: u.password_hash,
      companyId: u.company_id, provider: u.provider || 'local', picture: u.picture || '',
      profile_data: u.profile_data || {}, createdAt: u.created_at, updatedAt: u.updated_at
    }));
  }
  if (profRes.rows.length) {
    db.userProfiles = profRes.rows.map((p) => {
      const u = db.users.find((x) => x.id === p.user_id);
      return {
        id: p.id, user_id: p.user_id, fullName: u?.name || '', email: u?.email || '', phone: u?.phone || '',
        location: '', linkedin: p.social_links?.linkedin || '', github: p.social_links?.github || '',
        portfolio: p.social_links?.portfolio || '', education: p.education || {}, skills: p.skills || [],
        experience: p.experience || {}, social_links: p.social_links || {},
        defaultCoverLetter: p.default_cover_letter || '', updated_at: p.updated_at
      };
    });
  }
  if (resRes.rows.length) {
    db.resumes = resRes.rows.map((r) => ({
      id: r.id, user_id: r.user_id, file_name: r.file_name, file_type: r.file_type,
      file_size: r.file_size, storage_key: r.storage_key, is_default: r.is_default, created_at: r.created_at
    }));
  }
  if (cmpRes.rows.length) {
    db.employerCompanies = cmpRes.rows.map((c) => ({
      id: c.id, slug: c.slug, officialName: c.official_name, logoUrl: c.logo_url, coverUrl: c.cover_url,
      website: c.website, industry: c.industry, size: c.company_size, headquarters: c.headquarters,
      foundedYear: c.founded_year, about: c.about, description: c.description, technologies: c.technologies || [],
      benefits: c.benefits || [], socialLinks: c.social_links || {}, officeLocations: c.office_locations || [],
      contactEmail: c.contact_email, contactPhone: c.contact_phone, verificationStatus: c.verification_status,
      authorizeInternalApplications: Boolean(c.authorize_internal_applications),
      verifiedDomain: c.verified_domain || '',
      claimedDirectoryId: c.claimed_directory_id || '',
      ownerUserId: c.owner_user_id, createdAt: c.created_at, updatedAt: c.updated_at
    }));
  }
  if (memRes.rows.length) {
    db.companyMembers = memRes.rows.map((m) => ({
      id: m.id, companyId: m.company_id, userId: m.user_id, role: m.role,
      designation: m.designation, status: m.status, permissions: m.permissions || [], createdAt: m.created_at
    }));
  }
  if (recRes.rows.length) {
    db.recruiters = recRes.rows;
  }
  if (jobsRes.rows.length) {
    db.internalJobs = jobsRes.rows.map((j) => ({
      id: j.id, title: j.title, company_id: j.company_id, company: j.company, logo: j.logo,
      department: j.department, category: j.category, description: String(j.description || '').slice(0, 260),
      fullDescription: j.description, location: j.location, source: j.source, application_type: j.application_type,
      applyLink: j.external_apply_url || '', status: j.status, tags: j.tags || [],
      experienceLevel: j.experience_level, workMode: j.work_mode, employmentType: j.employment_type,
      type: j.employment_type || 'Full-Time', salary: j.salary, views: j.views || 0,
      created_by: j.created_by, postedAt: j.posted_at, isLive: true
    }));
  }
  if (appsRes.rows.length) db.applications = appsRes.rows;
  if (evRes.rows.length) db.applicationEvents = evRes.rows;
  if (notesRes.rows.length) {
    db.applicationNotes = notesRes.rows.map((n) => ({
      id: n.id, applicationId: n.application_id, companyId: n.company_id,
      authorId: n.author_id, note: n.note, createdAt: n.created_at
    }));
  }
  if (intvRes.rows.length) {
    db.interviews = intvRes.rows.map((iv) => ({
      id: iv.id, applicationId: iv.application_id, jobId: iv.job_id, companyId: iv.company_id,
      candidateId: iv.candidate_id, interviewerName: iv.interviewer_name, interviewType: iv.interview_type,
      date: iv.interview_date, startTime: iv.start_time, endTime: iv.end_time, meetingLink: iv.meeting_link,
      instructions: iv.instructions, notes: iv.notes, status: iv.status, feedback: iv.feedback,
      createdBy: iv.created_by, createdAt: iv.created_at, updatedAt: iv.updated_at
    }));
  }
  if (ntfRes.rows.length) db.notifications = ntfRes.rows;
  if (savRes.rows.length) db.savedJobs = savRes.rows;
  if (subRes.rows.length) {
    db.subscriptions = subRes.rows.map((s) => ({
      id: s.id, companyId: s.company_id, plan: s.plan, status: s.status,
      maxActiveJobs: s.max_active_jobs, billingActive: s.billing_active, createdAt: s.created_at
    }));
  }
  if (audRes.rows.length) db.auditLogs = audRes.rows;
  if (companyStoreRef && dirRes.rows.length && typeof companyStoreRef.replaceCompaniesInMemory === 'function') {
    companyStoreRef.replaceCompaniesInMemory(dirRes.rows);
  }
}

let syncInFlight = false;
let pendingSyncDb = null;

async function runSingleSync(db) {
  await pgPool.withTransaction(async (client) => {
    // 1. Insert companies with owner_user_id = NULL first to satisfy circular FK with users.company_id
    for (const c of db.employerCompanies || []) {
      await client.query(
        `INSERT INTO companies (id, slug, official_name, logo_url, cover_url, website, industry, company_size, headquarters, founded_year, about, description, technologies, benefits, social_links, office_locations, contact_email, contact_phone, verification_status, authorize_internal_applications, verified_domain, claimed_directory_id, owner_user_id, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,NULL,$23,$24)
         ON CONFLICT (id) DO UPDATE SET official_name=EXCLUDED.official_name, verification_status=EXCLUDED.verification_status, authorize_internal_applications=EXCLUDED.authorize_internal_applications, verified_domain=EXCLUDED.verified_domain, claimed_directory_id=EXCLUDED.claimed_directory_id, updated_at=EXCLUDED.updated_at`,
        [c.id, c.slug, c.officialName, c.logoUrl || '', c.coverUrl || '', c.website || '', c.industry || 'Technology', c.size || '11-50', c.headquarters || 'India', c.foundedYear || '', c.about || '', c.description || '', JSON.stringify(c.technologies || []), JSON.stringify(c.benefits || []), JSON.stringify(c.socialLinks || {}), JSON.stringify(c.officeLocations || []), c.contactEmail || '', c.contactPhone || '', c.verificationStatus || 'pending', Boolean(c.authorizeInternalApplications), c.verifiedDomain || '', c.claimedDirectoryId || '', c.createdAt || new Date().toISOString(), c.updatedAt || new Date().toISOString()]
      );
    }
    // 2. Insert/update users
    for (const u of db.users || []) {
      await client.query(
        `INSERT INTO users (id, name, email, phone, role, status, email_verified, password_hash, company_id, provider, picture, profile_data, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, phone=EXCLUDED.phone, role=EXCLUDED.role, status=EXCLUDED.status, company_id=EXCLUDED.company_id, password_hash=EXCLUDED.password_hash, updated_at=EXCLUDED.updated_at`,
        [u.id, u.name, u.email, u.phone || '', u.role || 'candidate', u.status || 'active', Boolean(u.emailVerified), u.passwordHash || null, u.companyId || null, u.provider || 'local', u.picture || '', JSON.stringify(u.profile_data || {}), u.createdAt || new Date().toISOString(), u.updatedAt || new Date().toISOString()]
      );
    }
    // 3. Link companies.owner_user_id now that users exist
    for (const c of db.employerCompanies || []) {
      if (c.ownerUserId) {
        await client.query('UPDATE companies SET owner_user_id = $2 WHERE id = $1 AND owner_user_id IS DISTINCT FROM $2', [c.id, c.ownerUserId]);
      }
    }
    for (const r of db.resumes || []) {
      await client.query(
        `INSERT INTO resumes (id, user_id, file_name, file_type, file_size, storage_key, is_default, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [r.id, r.user_id, r.file_name, r.file_type || 'application/pdf', r.file_size || 0, r.storage_key || '', Boolean(r.is_default), r.created_at || new Date().toISOString()]
      );
    }
    for (const a of db.applications || []) {
      await client.query(
        `INSERT INTO applications (id, user_id, job_id, company_id, employer_id, application_type, application_method, application_source, authorization_status, status, resume_id, job_snapshot, submitted_data, applied_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status, company_id=EXCLUDED.company_id, employer_id=EXCLUDED.employer_id, application_method=EXCLUDED.application_method, application_source=EXCLUDED.application_source, authorization_status=EXCLUDED.authorization_status, resume_id=EXCLUDED.resume_id, submitted_data=EXCLUDED.submitted_data, applied_at=EXCLUDED.applied_at, updated_at=EXCLUDED.updated_at`,
        [a.id, a.user_id, a.job_id, a.company_id || null, a.employer_id || a.company_id || null, a.application_type || 'internal', a.application_method || 'careerhub_direct', a.application_source || 'careerhub', a.authorization_status || 'verified', a.status, a.resume_id || null, JSON.stringify(a.job_snapshot || {}), JSON.stringify(a.submitted_data || {}), a.applied_at || new Date().toISOString(), a.updated_at || new Date().toISOString()]
      );
    }
  });
}

function syncPlatformDbAsync(db) {
  if (!pgPool.isConfigured()) return;
  pendingSyncDb = db;
  if (syncInFlight) return;
  syncInFlight = true;
  (async () => {
    try {
      while (pendingSyncDb) {
        const snapshot = pendingSyncDb;
        pendingSyncDb = null;
        await runSingleSync(snapshot);
      }
    } catch (err) {
      console.error('[Postgres] Background sync error:', err.message);
    } finally {
      syncInFlight = false;
      if (pendingSyncDb) syncPlatformDbAsync(pendingSyncDb);
    }
  })();
}

module.exports = {
  bootstrapPostgres,
  loadAllFromPostgres,
  syncPlatformDbAsync
};


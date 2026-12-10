const crypto = require('crypto');
const path = require('path');
const express = require('express');
const platformDb = require('../services/platformDb');
const realtimeHub = require('../services/realtimeHub');
const aiEngine = require('../services/aiEngine');
const companyStore = require('../services/companyStore');
const razorpayService = require('../services/razorpayService');
const emailScheduler = require('../services/emailScheduler');
const atsRouter = require('../services/atsRouter');

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `company-${Date.now()}`;
}

function createMarketplaceRouter({ requireAuth, requireRole, issueSessionForUser, getLiveJobsSnapshot }) {
  const router = express.Router();

  // ====== MULTI-ROLE REGISTRATION & PASSWORD RECOVERY ======
  router.post('/api/auth/register-candidate', (req, res) => {
    try {
      const { name, email, phone, password, college, graduationYear, skills } = req.body || {};
      const user = platformDb.registerLocalUser({ name, email, password, phone, role: 'candidate' });
      emailScheduler.scheduleWelcomeEmail(user).catch(() => {});
      const skillsList = Array.isArray(skills)
        ? skills
        : String(skills || '').split(',').map((s) => s.trim()).filter(Boolean);
      platformDb.updateProfile(user.id, {
        fullName: user.name,
        phone: phone || '',
        skills: skillsList,
        education: {
          university: String(college || '').trim(),
          graduationYear: String(graduationYear || '').trim()
        }
      });
      const db = platformDb.getDb();
      db.loginHistory.unshift({ id: platformDb.uid('log'), user_id: user.id, ip: req.ip, createdAt: new Date().toISOString() });
      platformDb.saveDb();
      const sessionUser = issueSessionForUser(req, res, user, 'local');
      return res.status(201).json({ authenticated: true, user: sessionUser });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Candidate registration failed.' });
    }
  });

  router.post('/api/auth/register-employer', (req, res) => {
    try {
      const {
        companyName, email, contactPerson, designation, phone, website,
        industry, companySize, headquarters, password
      } = req.body || {};
      if (!companyName || !email || !password) {
        return res.status(400).json({ error: 'Company name, official email, and password are required.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ error: 'Please enter a valid official work email address.' });
      }
      const db = platformDb.getDb();
      const companyId = platformDb.uid('cmp');
      const baseSlug = slugify(companyName);
      const uniqueSlug = db.employerCompanies.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`
        : baseSlug;

      const user = platformDb.registerLocalUser({
        name: contactPerson || companyName,
        email,
        password,
        phone,
        role: 'employer',
        companyId,
        companyName
      });
      emailScheduler.scheduleWelcomeEmail(user).catch(() => {});
      user.designation = String(designation || 'Employer Owner').trim();

      const now = new Date().toISOString();
      const company = {
        id: companyId,
        slug: uniqueSlug,
        officialName: String(companyName).trim(),
        logoUrl: website ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(website)}&sz=128` : '',
        coverUrl: '',
        website: String(website || '').trim(),
        industry: String(industry || 'Technology').trim(),
        size: String(companySize || '11-50').trim(),
        headquarters: String(headquarters || 'India').trim(),
        foundedYear: '',
        about: `${companyName} is hiring on CareerHub India.`,
        description: '',
        technologies: [],
        benefits: [],
        socialLinks: {},
        officeLocations: [String(headquarters || 'India').trim()],
        contactEmail: String(email).trim().toLowerCase(),
        contactPhone: String(phone || '').trim(),
        verificationStatus: 'pending',
        ownerUserId: user.id,
        createdAt: now,
        updatedAt: now
      };
      db.employerCompanies.unshift(company);
      db.companyMembers.push({
        id: platformDb.uid('mem'),
        companyId,
        userId: user.id,
        role: 'owner',
        designation: String(designation || 'Employer Owner').trim(),
        status: 'active',
        permissions: ['manage_company', 'create_job', 'review_applications', 'update_status', 'schedule_interview', 'manage_team'],
        createdAt: now
      });
      db.subscriptions.push({
        id: platformDb.uid('sub'),
        companyId,
        plan: 'Free Employer',
        status: 'active',
        maxActiveJobs: 5,
        billingActive: false,
        createdAt: now
      });
      platformDb.saveDb();
      const sessionUser = issueSessionForUser(req, res, user, 'local');
      return res.status(201).json({ authenticated: true, user: sessionUser, company });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Employer registration failed.' });
    }
  });

  router.post('/api/auth/register-recruiter', (req, res) => {
    try {
      const { fullName, email, companyName, designation, phone, password } = req.body || {};
      if (!fullName || !email || !companyName || !password) {
        return res.status(400).json({ error: 'Full name, official email, company name, and password are required.' });
      }
      const db = platformDb.getDb();
      const existingCompany = db.employerCompanies.find(
        (c) => c.officialName.toLowerCase() === String(companyName).trim().toLowerCase()
      );
      const companyId = existingCompany ? existingCompany.id : platformDb.uid('cmp');
      const user = platformDb.registerLocalUser({
        name: fullName,
        email,
        password,
        phone,
        role: 'recruiter',
        companyId,
        companyName
      });
      emailScheduler.scheduleWelcomeEmail(user).catch(() => {});
      const now = new Date().toISOString();
      if (!existingCompany) {
        db.employerCompanies.unshift({
          id: companyId,
          slug: `${slugify(companyName)}-${crypto.randomBytes(2).toString('hex')}`,
          officialName: String(companyName).trim(),
          logoUrl: '',
          coverUrl: '',
          website: '',
          industry: 'Technology',
          size: '11-50',
          headquarters: 'India',
          foundedYear: '',
          about: `${companyName} recruiting team on CareerHub.`,
          description: '',
          technologies: [],
          benefits: [],
          socialLinks: {},
          officeLocations: ['India'],
          contactEmail: String(email).trim().toLowerCase(),
          contactPhone: String(phone || '').trim(),
          verificationStatus: 'pending',
          ownerUserId: user.id,
          createdAt: now,
          updatedAt: now
        });
        db.subscriptions.push({
          id: platformDb.uid('sub'),
          companyId,
          plan: 'Free Employer',
          status: 'active',
          maxActiveJobs: 5,
          billingActive: false,
          createdAt: now
        });
      }
      db.companyMembers.push({
        id: platformDb.uid('mem'),
        companyId,
        userId: user.id,
        role: 'recruiter',
        designation: String(designation || 'Talent Acquisition').trim(),
        status: 'active',
        permissions: ['create_job', 'review_applications', 'update_status', 'schedule_interview'],
        createdAt: now
      });
      platformDb.saveDb();
      const sessionUser = issueSessionForUser(req, res, user, 'local');
      return res.status(201).json({ authenticated: true, user: sessionUser });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Recruiter registration failed.' });
    }
  });

  router.post('/api/auth/forgot-password', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const genericMsg = 'If an account exists for that email address, a password reset link has been sent.';
    if (!email || !email.includes('@')) {
      return res.json({ ok: true, message: genericMsg });
    }
    const user = platformDb.findUserByEmail(email);
    if (!user) {
      return res.json({ ok: true, message: genericMsg });
    }
    const db = platformDb.getDb();
    const token = crypto.randomBytes(24).toString('hex');
    db.passwordResets = (db.passwordResets || []).filter((r) => r.userId !== user.id);
    db.passwordResets.unshift({
      token,
      userId: user.id,
      expiresAt: Date.now() + 30 * 60 * 1000
    });
    platformDb.saveDb();

    const baseUrl = String(process.env.APP_URL || `http://localhost:${process.env.PORT || 8000}`).replace(/\/$/, '');
    const resetUrl = `${baseUrl}/reset-password.html?token=${encodeURIComponent(token)}`;
    const smtpHost = String(process.env.SMTP_HOST || '').trim();
    const smtpUser = String(process.env.SMTP_USER || '').trim();
    const smtpPass = String(process.env.SMTP_PASS || '').trim();
    if (smtpHost && smtpUser && smtpPass) {
      try {
        const nodemailer = require('nodemailer');
        const port = Number(process.env.SMTP_PORT || 587);
        const tx = nodemailer.createTransport({ host: smtpHost, port, secure: port === 465, auth: { user: smtpUser, pass: smtpPass } });
        await tx.sendMail({
          from: `"CareerHub Security" <${String(process.env.SMTP_FROM || smtpUser).trim()}>`,
          to: user.email,
          subject: 'Reset your CareerHub password',
          text: `Hi ${user.name || 'there'},\n\nUse this link within 30 minutes to reset your CareerHub password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`
        });
      } catch (err) {
        console.warn('[PasswordReset] SMTP delivery warning:', err.message);
      }
    }
    return res.json({ ok: true, message: genericMsg });
  });

  router.post('/api/auth/reset-password', (req, res) => {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Valid reset token and password (min 6 chars) required.' });
    }
    const db = platformDb.getDb();
    const rec = db.passwordResets.find((r) => r.token === token && r.expiresAt > Date.now());
    if (!rec) return res.status(400).json({ error: 'Reset token is invalid or expired.' });
    const user = platformDb.findUserById(rec.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    user.passwordHash = platformDb.hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    db.passwordResets = db.passwordResets.filter((r) => r.token !== token);
    platformDb.saveDb();
    return res.json({ ok: true, message: 'Password updated successfully.' });
  });

  router.get('/api/auth/login-history', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const history = db.loginHistory.filter((h) => h.user_id === req.user.id).slice(0, 20);
    return res.json({ history });
  });

  // ====== PUBLIC COMPANY PROFILES & JOB VIEW TRACKING ======
  function cleanCompanyTitle(name) {
    return String(name || '').replace(/\s+\d{10,}$/, '').trim();
  }

  function isSyntheticCompany(c) {
    const clean = cleanCompanyTitle(c.officialName || c.display_name || c.official_name);
    if (!clean || /^cmp[-_]|^usr[-_]/i.test(clean)) return true;
    return /^(other|othercorp|test|qa\s*corp|e2e\s*tech)$/i.test(clean) && !c.website;
  }

  function extractRootDomain(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl || '').startsWith('http') ? rawUrl : `https://${rawUrl}`);
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function getActiveCanonicalJobs(db) {
    const nowMs = Date.now();
    const isLiveAndNotExpired = (j) => {
      if (!j) return false;
      if (j.status && !['active', 'Published', 'published'].includes(j.status)) return false;
      if (j.expiresAt && !Number.isNaN(Date.parse(j.expiresAt)) && Date.parse(j.expiresAt) <= nowMs) return false;
      return true;
    };

    const internal = (db.internalJobs || [])
      .filter(isLiveAndNotExpired)
      .map((j) => ({ ...j, application_type: 'internal', source: j.source || 'CareerHub Direct' }));
    const externalRaw = typeof getLiveJobsSnapshot === 'function' ? (getLiveJobsSnapshot() || []) : [];
    const external = externalRaw
      .filter(isLiveAndNotExpired)
      .map((j) => ({ ...j, application_type: j.application_type || 'external' }));

    const seen = new Set();
    const combined = [];
    for (const j of [...internal, ...external]) {
      const key = `${String(j.title || '').trim().toLowerCase()}|${String(j.company || '').trim().toLowerCase()}`;
      if (!j.title || seen.has(key)) continue;
      seen.add(key);
      combined.push(j);
    }
    return combined;
  }

  function matchJobsToCompany(company, jobsList) {
    const cId = String(company.id || '').toLowerCase();
    const cDom = extractRootDomain(company.website);
    const names = new Set(
      [company.officialName, company.legalName, ...(Array.isArray(company.aliases) ? company.aliases : [])]
        .map((n) => String(n || '').trim().toLowerCase())
        .filter(Boolean)
    );
    return jobsList.filter((j) => {
      if (cId && j.company_id && String(j.company_id).toLowerCase() === cId) return true;
      const jComp = String(j.company || '').trim().toLowerCase();
      if (jComp && names.has(jComp)) return true;
      const jDom = extractRootDomain(j.companyWebsite);
      if (cDom && jDom && !cDom.includes('vercel.app') && cDom === jDom) return true;
      return false;
    });
  }

  function matchesExplorerCategory(company, cat) {
    if (!cat || cat === 'all') return true;
    const hay = `${company.industry || ''} ${company.about || ''} ${company.description || ''} ${(company.technologies || []).join(' ')}`.toLowerCase();
    if (cat === 'it') return /\b(it|software|saas|cloud|tech|technology|ai|data|engineering|developer)\b/.test(hay);
    if (cat === 'fintech') return /\b(fintech|finance|payments|banking|upi|lending|wealth|insurtech|wealthtech|broking)\b/.test(hay);
    if (cat === 'product') return /\b(product|saas|platform|app|consumer|enterprise)\b/.test(hay);
    if (cat === 'startups') return /\b(startup|1-10|11-50|51-200|seed|series)\b/.test(`${hay} ${String(company.size || '').toLowerCase()}`);
    if (cat === 'consulting') return /\b(consulting|consultancy|advisory|services|outsourcing)\b/.test(hay);
    if (cat === 'ecommerce') return /\b(e-commerce|ecommerce|retail|marketplace|commerce|delivery|d2c|foodtech)\b/.test(hay);
    return true;
  }

  function buildUnifiedCompaniesList(db) {
    const seenKeys = new Set();
    const result = [];
    const activeJobs = getActiveCanonicalJobs(db);

    const addIfUnique = (entry) => {
      const name = cleanCompanyTitle(entry.officialName);
      if (!name || isSyntheticCompany({ ...entry, officialName: name })) return;
      const dom = extractRootDomain(entry.website);
      const normName = name.toLowerCase().replace(/\s+(pvt\.?\s*ltd\.?|inc\.?|llc|india|corporation)$/gi, '').trim();
      const dedupeKey = (dom && !dom.includes('vercel.app')) ? `dom:${dom}` : `name:${normName}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);
      const normalized = { ...entry, officialName: name };
      normalized.activeJobsCount = matchJobsToCompany(normalized, activeJobs).length;
      result.push(normalized);
    };

    for (const c of db.employerCompanies || []) {
      if (String(c.verificationStatus || '').toLowerCase() !== 'verified') continue;
      addIfUnique({
        ...c,
        legalName: c.legalName || c.officialName,
        aliases: Array.isArray(c.aliases) ? c.aliases : [],
        dataSource: c.dataSource || 'Verified Employer',
        careerPage: c.careerPage || c.careersUrl || c.website || ''
      });
    }

    for (const dc of companyStore.getAllCompanies() || []) {
      const displayName = dc.display_name || dc.official_name;
      // Only include verified organizations in Company Explorer
      if (String(dc.verification_status || '').toLowerCase() !== 'verified') continue;
      const slug = slugify(displayName);
      addIfUnique({
        id: dc.company_id,
        slug,
        officialName: displayName,
        legalName: dc.official_name || displayName,
        aliases: Array.isArray(dc.aliases) ? dc.aliases : [],
        logoUrl: dc.logo_url || '',
        website: dc.website || '',
        careerPage: dc.career_page || dc.website || '',
        industry: dc.industry || 'Technology',
        size: dc.company_size || '',
        headquarters: dc.headquarters || 'India',
        about: dc.about || '',
        description: dc.description || '',
        technologies: Array.isArray(dc.technologies) ? dc.technologies : [],
        benefits: [],
        socialLinks: dc.socialLinks || {},
        officeLocations: Array.isArray(dc.operating_countries) && dc.operating_countries.length
          ? [dc.headquarters, ...dc.operating_countries].filter(Boolean)
          : (dc.headquarters ? [dc.headquarters] : []),
        verificationStatus: dc.verification_status || 'verified',
        dataSource: dc.data_source || 'Verified Directory'
      });
    }

    return result;
  }

  router.get('/api/marketplace/companies', (req, res) => {
    const db = platformDb.getDb();
    const all = buildUnifiedCompaniesList(db);

    const industries = [...new Set(all.map((c) => String(c.industry || '').trim()).filter(Boolean))].sort();
    const locations = [...new Set(all.map((c) => String(c.headquarters || '').trim()).filter(Boolean))].sort();

    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || 'all').trim().toLowerCase();
    const industry = String(req.query.industry || '').trim().toLowerCase();
    const location = String(req.query.location || '').trim().toLowerCase();

    const filtered = all.filter((c) => {
      if (!matchesExplorerCategory(c, category)) return false;
      if (industry && String(c.industry || '').toLowerCase() !== industry) return false;
      if (location) {
        const locHay = `${c.headquarters || ''} ${(c.officeLocations || []).join(' ')}`.toLowerCase();
        if (!locHay.includes(location)) return false;
      }
      if (!q) return true;
      const domain = extractRootDomain(c.website);
      const hay = [
        c.officialName,
        c.legalName,
        c.website,
        domain,
        c.industry,
        c.headquarters,
        ...(Array.isArray(c.aliases) ? c.aliases : [])
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = hasPagination ? Math.min(100, Math.max(1, Number(req.query.limit) || 12)) : filtered.length || 100;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = hasPagination ? (page - 1) * limit : 0;
    const paged = hasPagination ? filtered.slice(offset, offset + limit) : filtered;

    return res.json({
      companies: paged,
      total,
      page,
      limit,
      totalPages,
      hasMore: offset + paged.length < total,
      facets: { industries, locations }
    });
  });

  router.get('/api/marketplace/companies/:slug', (req, res) => {
    const db = platformDb.getDb();
    const slug = String(req.params.slug || '').toLowerCase();
    const all = buildUnifiedCompaniesList(db);
    const company = all.find(
      (c) => String(c.slug || '').toLowerCase() === slug ||
             String(c.id || '').toLowerCase() === slug
    );
    if (!company) return res.status(404).json({ error: 'Company profile not found.' });
    const activeJobs = getActiveCanonicalJobs(db);
    const jobs = matchJobsToCompany(company, activeJobs).map((j) => atsRouter.annotateJobRouting(j));
    return res.json({ company, jobs });
  });

  router.post('/api/jobs/:id/view', (req, res) => {
    const db = platformDb.getDb();
    const job = db.internalJobs.find((j) => j.id === req.params.id);
    if (job) {
      job.views = (job.views || 0) + 1;
      platformDb.saveDb();
    }
    return res.json({ ok: true });
  });

  function notifyAdmins(db, title, message) {
    const admins = (db.users || []).filter((u) => ['super_admin', 'admin', 'moderator'].includes(u.role) && u.status !== 'suspended');
    for (const adm of admins) {
      const notif = platformDb.createNotification({ userId: adm.id, title, message, type: 'info' });
      realtimeHub.emitToUser(adm.id, 'notification:new', { notification: notif });
    }
  }

  router.post('/api/jobs/:id/report', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const report = {
      id: platformDb.uid('rep'),
      jobId: req.params.id,
      reporterId: req.user.id,
      reason: String(req.body?.reason || 'Suspicious or inaccurate listing').slice(0, 500),
      status: 'open',
      createdAt: new Date().toISOString()
    };
    db.jobReports.unshift(report);
    notifyAdmins(db, 'New Job Report', `Job ${req.params.id} was reported: ${report.reason}`);
    platformDb.saveDb();
    return res.status(201).json({ report });
  });

  // ====== TENANT ISOLATION HELPER ======
  function getAuthorizedCompanyId(user) {
    if (!user) return null;
    if (user.role === 'admin') return user.companyId || 'cmp-careerhub-labs';
    return user.companyId || null;
  }

  function assertCompanyAccess(user, targetCompanyId) {
    if (user.role === 'admin') return true;
    const myCompany = getAuthorizedCompanyId(user);
    return Boolean(myCompany && targetCompanyId && myCompany === targetCompanyId);
  }

  // ====== EMPLOYER & RECRUITER PORTAL ======
  const empAuth = [requireAuth, requireRole('employer', 'recruiter', 'admin')];

  router.get('/api/employer/overview', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId) || null;
    const jobs = db.internalJobs.filter((j) => j.company_id === companyId);
    const activeJobs = jobs.filter((j) => j.status === 'active' || j.status === 'Published');
    const draftJobs = jobs.filter((j) => j.status === 'Draft');
    const pendingApprovalJobs = jobs.filter((j) => j.status === 'Pending Approval');
    const apps = db.applications.filter(
      (a) => a.application_type === 'internal' &&
             (a.company_id === companyId || a.employer_id === companyId || a.job_snapshot?.company_id === companyId)
    );
    const interviews = db.interviews.filter((i) => i.companyId === companyId);
    const totalViews = jobs.reduce((sum, j) => sum + (j.views || 0), 0);
    const subscription = db.subscriptions.find((s) => s.companyId === companyId) || { plan: 'Free Employer', maxActiveJobs: 5, billingActive: false };

    const pipeline = {};
    for (const st of platformDb.APPLICATION_STATUSES) pipeline[st] = 0;
    for (const a of apps) pipeline[a.status] = (pipeline[a.status] || 0) + 1;

    const completionChecks = company ? [
      Boolean(company.officialName),
      Boolean(company.logoUrl),
      Boolean(company.website),
      Boolean(company.industry),
      Boolean(company.size),
      Boolean(company.headquarters),
      Boolean(company.about && company.about.length > 20),
      Boolean(Array.isArray(company.officeLocations) && company.officeLocations.length),
      Boolean(Array.isArray(company.benefits) && company.benefits.length),
      Boolean(company.contactEmail)
    ] : [];
    const profileCompletion = completionChecks.length
      ? Math.round((completionChecks.filter(Boolean).length / completionChecks.length) * 100)
      : 0;

    const recentJobs = jobs
      .slice()
      .sort((a, b) => new Date(b.postedAt || 0) - new Date(a.postedAt || 0))
      .slice(0, 5)
      .map((j) => ({ id: j.id, title: j.title, location: j.location, status: j.status, postedAt: j.postedAt, views: j.views || 0 }));

    const recentApplications = apps
      .slice()
      .sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0))
      .slice(0, 5)
      .map((a) => ({
        id: a.id,
        candidateName: a.submitted_data?.personal?.fullName || 'Candidate',
        candidateEmail: a.submitted_data?.personal?.email || '',
        jobTitle: a.job_snapshot?.title || 'Role',
        status: a.status,
        createdAt: a.created_at
      }));

    const activityTimeline = (db.auditLogs || [])
      .filter((log) => log.details?.companyId === companyId || log.actorId === req.user.id)
      .slice(0, 8);

    const dbUser = platformDb.findUserById(req.user.id);
    return res.json({
      company,
      subscription,
      currentUser: {
        id: req.user.id,
        name: dbUser?.name || req.user.name,
        email: dbUser?.email || req.user.email,
        phone: dbUser?.phone || '',
        designation: dbUser?.designation || '',
        role: req.user.role
      },
      profileCompletion,
      recentJobs,
      recentApplications,
      activityTimeline,
      metrics: {
        totalJobsPosted: jobs.length,
        activeJobs: activeJobs.length,
        draftJobs: draftJobs.length,
        pendingApprovalJobs: pendingApprovalJobs.length,
        totalApplications: apps.length,
        newApplications: (pipeline.Submitted || 0) + (pipeline['Under Review'] || 0),
        shortlistedCandidates: pipeline.Shortlisted || 0,
        interviewsScheduled: interviews.filter((i) => i.status === 'Scheduled' || i.status === 'Rescheduled').length,
        hiredCandidates: pipeline.Selected || 0,
        jobViews: totalViews,
        conversionRate: totalViews > 0 ? Number(((apps.length / totalViews) * 100).toFixed(1)) : 0
      },
      pipeline
    });
  });

  // ====== EMPLOYER PAYMENT METHODS & BILLING (RAZORPAY + UPI QR + WEBHOOKS) ======
  const DEFAULT_SUBSCRIPTION_PLANS = [
    { id: 'free', name: 'Free Employer', priceInr: 0, maxActiveJobs: 5, description: 'Up to 5 active jobs & basic ATS.' },
    { id: 'pro', name: 'Professional Employer', priceInr: 2999, maxActiveJobs: 999, description: 'Unlimited jobs, analytics & interview scheduler.' },
    { id: 'enterprise', name: 'Enterprise', priceInr: 9999, maxActiveJobs: 9999, description: 'Multi-recruiter RBAC & bulk hiring reports.' }
  ];

  function getConfiguredPlans(db) {
    const custom = Array.isArray(db.platformSettings?.subscriptionPlans) && db.platformSettings.subscriptionPlans.length
      ? db.platformSettings.subscriptionPlans
      : DEFAULT_SUBSCRIPTION_PLANS;
    return custom.map((p) => ({
      ...p,
      priceInr: Math.max(0, Number(p.priceInr || 0)),
      amountPaise: Math.max(0, Math.round(Number(p.priceInr || 0) * 100))
    }));
  }

  function getFeaturedJobPriceInr(db) {
    return Math.max(99, Number(db.platformSettings?.featuredJobPriceInr || 499));
  }

  function getGatewayConfig() {
    return razorpayService.getRazorpayConfig();
  }

  function finalizeVerifiedPayment(db, payment, { paymentId, methodSummary, actorId, actorRole }) {
    if (payment.status === 'paid') {
      const subscription = db.subscriptions.find((s) => s.companyId === payment.companyId) || null;
      return { alreadyPaid: true, payment, subscription };
    }
    const plans = getConfiguredPlans(db);
    payment.status = 'paid';
    payment.paymentId = paymentId || payment.paymentId;
    payment.methodSummary = methodSummary || payment.methodSummary || 'Razorpay UPI';
    payment.paidAt = new Date().toISOString();
    payment.invoiceId = payment.invoiceId || `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    if (payment.qr) payment.qr.status = 'closed';

    let subscription = db.subscriptions.find((s) => s.companyId === payment.companyId) || null;
    if (payment.purchaseType === 'featured_job' && payment.featuredJobId) {
      const job = (db.internalJobs || []).find((j) => j.id === payment.featuredJobId && j.company_id === payment.companyId);
      if (job) {
        job.featured = true;
        job.featuredAt = new Date().toISOString();
      }
      platformDb.recordAuditLog({
        actorId: actorId || payment.userId,
        actorRole: actorRole || 'employer',
        action: 'job.featured_paid',
        targetType: 'job',
        targetId: payment.featuredJobId,
        details: { companyId: payment.companyId, amountPaise: payment.amountPaise, invoiceId: payment.invoiceId, mode: payment.mode }
      });
    } else {
      const planObj = plans.find((p) => p.id === payment.planId) || plans[1];
      subscription = upsertCompanySubscription(db, payment.companyId, planObj, true);
      platformDb.recordAuditLog({
        actorId: actorId || payment.userId,
        actorRole: actorRole || 'employer',
        action: 'subscription.upgraded',
        targetType: 'subscription',
        targetId: subscription.id,
        details: { companyId: payment.companyId, plan: planObj.name, amountPaise: payment.amountPaise, invoiceId: payment.invoiceId, mode: payment.mode }
      });
    }

    const notifyUserId = actorId || payment.userId;
    if (notifyUserId) {
      const notif = platformDb.createNotification({
        userId: notifyUserId,
        type: 'billing_paid',
        title: payment.purchaseType === 'featured_job' ? 'Job Boost Activated' : 'Subscription Activated',
        message: `${payment.planName} confirmed (${payment.invoiceId}).`
      });
      realtimeHub.emitToUser(notifyUserId, 'notification:new', { notification: notif });
      realtimeHub.emitToUser(notifyUserId, 'billing:updated', { payment, subscription });
    }
    return { alreadyPaid: false, payment, subscription };
  }

  function upsertCompanySubscription(db, companyId, planObj, billingActive) {
    let sub = db.subscriptions.find((s) => s.companyId === companyId);
    if (!sub) {
      sub = {
        id: platformDb.uid('sub'),
        companyId,
        plan: planObj.name,
        planId: planObj.id,
        status: 'active',
        maxActiveJobs: planObj.maxActiveJobs,
        billingActive,
        createdAt: new Date().toISOString()
      };
      db.subscriptions.push(sub);
    } else {
      sub.plan = planObj.name;
      sub.planId = planObj.id;
      sub.status = 'active';
      sub.maxActiveJobs = planObj.maxActiveJobs;
      sub.billingActive = billingActive;
      sub.updatedAt = new Date().toISOString();
    }
    return sub;
  }

  router.get('/api/employer/billing', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    if (!companyId) return res.status(403).json({ error: 'Company context required.' });

    const subscription = db.subscriptions.find((s) => s.companyId === companyId) || {
      plan: 'Free Employer',
      planId: 'free',
      status: 'active',
      maxActiveJobs: 5,
      billingActive: false
    };
    const paymentMethods = (db.paymentMethods || []).filter((m) => m.companyId === companyId);
    const payments = (db.payments || [])
      .filter((p) => p.companyId === companyId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const gw = getGatewayConfig();

    return res.json({
      plans: getConfiguredPlans(db),
      featuredJobPriceInr: getFeaturedJobPriceInr(db),
      subscription,
      paymentMethods,
      payments,
      gateway: { provider: gw.provider, mode: gw.mode, keyId: gw.keyId, upiAppsEnabled: true, qrSupported: true }
    });
  });

  router.post('/api/employer/payment-methods', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    if (!companyId) return res.status(403).json({ error: 'Company context required.' });

    const body = req.body || {};
    const type = String(body.type || '').toLowerCase();
    if (!['upi', 'card', 'netbanking', 'wallet'].includes(type)) {
      return res.status(400).json({ error: 'Payment method type must be upi, card, netbanking, or wallet.' });
    }

    const record = {
      id: platformDb.uid('pm'),
      companyId,
      userId: req.user.id,
      type,
      label: '',
      brand: '',
      last4: '',
      expiryMonth: '',
      expiryYear: '',
      upiId: '',
      provider: '',
      isDefault: false,
      createdAt: new Date().toISOString()
    };

    if (type === 'upi') {
      const upiId = String(body.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId)) {
        return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. company@okaxis).' });
      }
      record.upiId = upiId;
      record.provider = 'UPI';
      record.label = `UPI • ${upiId}`;
    } else if (type === 'card') {
      const last4 = String(body.last4 || '').replace(/\D/g, '');
      const expMonth = String(body.expiryMonth || '').trim().padStart(2, '0');
      const expYear = String(body.expiryYear || '').trim();
      const brand = String(body.brand || 'Visa').trim();
      if (last4.length !== 4) return res.status(400).json({ error: 'Provide only the last 4 digits of the card.' });
      if (!/^(0[1-9]|1[0-2])$/.test(expMonth) || !/^\d{2,4}$/.test(expYear)) {
        return res.status(400).json({ error: 'Provide a valid expiry month (01-12) and year.' });
      }
      record.brand = brand;
      record.last4 = last4;
      record.expiryMonth = expMonth;
      record.expiryYear = expYear.slice(-2);
      record.provider = brand;
      record.label = `${brand} •••• ${last4} (${record.expiryMonth}/${record.expiryYear})`;
    } else {
      const provider = String(body.provider || '').trim();
      if (!provider) return res.status(400).json({ error: 'Select or enter a bank / wallet provider.' });
      record.provider = provider;
      record.label = `${type === 'netbanking' ? 'NetBanking' : 'Wallet'} • ${provider}`;
    }

    db.paymentMethods = db.paymentMethods || [];
    const companyMethods = db.paymentMethods.filter((m) => m.companyId === companyId);
    const makeDefault = body.isDefault === true || companyMethods.length === 0;
    if (makeDefault) {
      companyMethods.forEach((m) => { m.isDefault = false; });
      record.isDefault = true;
    }

    db.paymentMethods.push(record);
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'payment_method.added',
      targetType: 'payment_method',
      targetId: record.id,
      details: { companyId, type, label: record.label }
    });
    platformDb.saveDb();
    return res.status(201).json({ paymentMethod: record });
  });

  router.patch('/api/employer/payment-methods/:id/default', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const methods = (db.paymentMethods || []).filter((m) => m.companyId === companyId);
    const target = methods.find((m) => m.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Payment method not found.' });
    methods.forEach((m) => { m.isDefault = m.id === target.id; });
    platformDb.saveDb();
    return res.json({ paymentMethod: target });
  });

  router.delete('/api/employer/payment-methods/:id', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    db.paymentMethods = db.paymentMethods || [];
    const idx = db.paymentMethods.findIndex((m) => m.id === req.params.id && m.companyId === companyId);
    if (idx === -1) return res.status(404).json({ error: 'Payment method not found.' });
    const [removed] = db.paymentMethods.splice(idx, 1);
    if (removed.isDefault) {
      const next = db.paymentMethods.find((m) => m.companyId === companyId);
      if (next) next.isDefault = true;
    }
    platformDb.saveDb();
    return res.json({ deleted: true });
  });

  const billingRateMap = new Map();
  const billingRateLimit = (req, res, next) => {
    const key = `${req.ip || 'local'}:${req.user?.id || 'anon'}`;
    const now = Date.now();
    const entry = billingRateMap.get(key) || { count: 0, resetAt: now + 60000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 60000;
    }
    entry.count += 1;
    billingRateMap.set(key, entry);
    if (entry.count > 25) {
      return res.status(429).json({ error: 'Too many billing requests. Please wait a minute and try again.' });
    }
    return next();
  };
  router.use('/api/employer/billing', billingRateLimit);

  router.post('/api/employer/billing/create-order', ...empAuth, async (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    if (!companyId) return res.status(403).json({ error: 'Company context required.' });

    const plans = getConfiguredPlans(db);
    const featuredJobId = String(req.body?.featuredJobId || '').trim();
    let purchaseType = 'subscription';
    let itemId = '';
    let itemName = '';
    let amountPaise = 0;

    if (featuredJobId) {
      const job = (db.internalJobs || []).find((j) => j.id === featuredJobId && j.company_id === companyId);
      if (!job) return res.status(404).json({ error: 'Job not found for Featured Boost.' });
      purchaseType = 'featured_job';
      itemId = 'featured_job';
      itemName = `Featured Boost: ${job.title}`;
      amountPaise = getFeaturedJobPriceInr(db) * 100;
    } else {
      const planId = String(req.body?.planId || '').trim();
      const planObj = plans.find((p) => p.id === planId);
      if (!planObj) return res.status(400).json({ error: 'Invalid subscription plan.' });
      if (planObj.amountPaise === 0) {
        const subscription = upsertCompanySubscription(db, companyId, planObj, false);
        platformDb.saveDb();
        return res.json({ freeSwitch: true, subscription });
      }
      itemId = planObj.id;
      itemName = planObj.name;
      amountPaise = planObj.amountPaise;
    }

    let orderResult;
    try {
      orderResult = await razorpayService.createOrder({
        amountPaise,
        currency: 'INR',
        receipt: `rcpt_${companyId.slice(0, 10)}_${Date.now()}`,
        notes: { companyId, purchaseType, itemId, featuredJobId, userId: req.user.id }
      });
    } catch (err) {
      return res.status(502).json({ error: `Razorpay order creation failed: ${err.message}` });
    }

    db.payments = db.payments || [];
    const payment = {
      id: platformDb.uid('pay'),
      companyId,
      userId: req.user.id,
      purchaseType,
      featuredJobId: featuredJobId || null,
      planId: itemId,
      planName: itemName,
      amountPaise,
      currency: 'INR',
      gateway: 'razorpay',
      mode: orderResult.mode,
      orderId: orderResult.order.id,
      paymentId: '',
      invoiceId: '',
      paymentMethodId: '',
      methodSummary: '',
      qr: null,
      status: 'created',
      createdAt: new Date().toISOString(),
      paidAt: null
    };
    db.payments.push(payment);
    platformDb.saveDb();

    return res.status(201).json({
      order: { id: orderResult.order.id, amount: amountPaise, currency: 'INR', planId: itemId, planName: itemName, purchaseType },
      gateway: { provider: 'razorpay', mode: orderResult.mode, keyId: orderResult.keyId }
    });
  });

  router.post('/api/employer/billing/create-qr', ...empAuth, async (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const orderId = String(req.body?.orderId || '').trim();
    const payment = (db.payments || []).find((p) => p.orderId === orderId && p.companyId === companyId);
    if (!payment) return res.status(404).json({ error: 'Order not found.' });
    if (payment.status === 'paid') return res.status(400).json({ error: 'Order is already paid.' });

    try {
      const qr = await razorpayService.createDynamicUpiQr({
        amountPaise: payment.amountPaise,
        orderId: payment.orderId,
        name: 'CareerHub India',
        description: payment.planName,
        notes: { companyId, paymentRecordId: payment.id }
      });
      payment.qr = qr;
      payment.status = 'pending';
      platformDb.saveDb();
      return res.status(201).json({ qr, orderId: payment.orderId, amountPaise: payment.amountPaise, status: payment.status });
    } catch (err) {
      return res.status(502).json({ error: `QR generation failed: ${err.message}` });
    }
  });

  router.get('/api/employer/billing/status/:orderId', ...empAuth, async (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const payment = (db.payments || []).find((p) => p.orderId === req.params.orderId && p.companyId === companyId);
    if (!payment) return res.status(404).json({ error: 'Payment order not found.' });

    if (payment.status !== 'paid' && payment.qr?.expiresAt && Date.now() > new Date(payment.qr.expiresAt).getTime()) {
      payment.status = 'expired';
      payment.qr.status = 'expired';
      platformDb.saveDb();
    }

    const client = razorpayService.getClient();
    if (client && payment.status !== 'paid' && payment.status !== 'expired') {
      try {
        const rpOrder = await client.orders.fetch(payment.orderId);
        if (rpOrder && rpOrder.status === 'paid') {
          const rpPayments = await client.orders.fetchPayments(payment.orderId);
          const captured = (rpPayments?.items || []).find((x) => x.status === 'captured');
          if (captured) {
            finalizeVerifiedPayment(db, payment, {
              paymentId: captured.id,
              methodSummary: `Razorpay ${String(captured.method || 'upi').toUpperCase()}${captured.vpa ? ` (${captured.vpa})` : ''}`,
              actorId: req.user.id,
              actorRole: req.user.role
            });
            platformDb.saveDb();
          }
        }
      } catch {}
    }

    const subscription = db.subscriptions.find((s) => s.companyId === companyId) || null;
    return res.json({ orderId: payment.orderId, status: payment.status, payment, subscription, qr: payment.qr });
  });

  router.post('/api/employer/billing/verify-payment', ...empAuth, async (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    if (!companyId) return res.status(403).json({ error: 'Company context required.' });

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentMethodId, methodSummary } = req.body || {};
    const targetOrderId = String(razorpay_order_id || orderId || '').trim();
    const targetPaymentId = String(razorpay_payment_id || '').trim();
    if (!targetOrderId) return res.status(400).json({ error: 'orderId is required.' });

    const payment = (db.payments || []).find((p) => p.orderId === targetOrderId && p.companyId === companyId);
    if (!payment) return res.status(404).json({ error: 'Payment order not found.' });
    if (payment.status === 'paid') {
      const subscription = db.subscriptions.find((s) => s.companyId === companyId);
      return res.json({ verified: true, alreadyPaid: true, payment, subscription });
    }
    if (payment.qr?.expiresAt && Date.now() > new Date(payment.qr.expiresAt).getTime()) {
      payment.status = 'expired';
      payment.qr.status = 'expired';
      platformDb.saveDb();
      return res.status(400).json({ error: 'Payment order/QR expired. Please generate a new order.' });
    }
    if (payment.status === 'expired') {
      return res.status(400).json({ error: 'Payment order/QR expired. Please generate a new order.' });
    }

    const rpConfig = razorpayService.getRazorpayConfig();
    if (payment.mode === 'sandbox' && (rpConfig.configured || process.env.NODE_ENV === 'production')) {
      return res.status(403).json({ error: 'Sandbox payment verification is disabled when Razorpay or production mode is active.' });
    }

    if (payment.mode !== 'sandbox') {
      if (!targetPaymentId || !razorpay_signature) {
        return res.status(400).json({ error: 'razorpay_payment_id and razorpay_signature are required.' });
      }
      const replayed = (db.payments || []).some((p) => p.paymentId === targetPaymentId && p.orderId !== targetOrderId);
      if (replayed) {
        return res.status(409).json({ error: 'Duplicate or replayed payment ID rejected.' });
      }
      const valid = razorpayService.verifyPaymentSignature({
        orderId: targetOrderId,
        paymentId: targetPaymentId,
        signature: razorpay_signature
      });
      if (!valid) {
        payment.status = 'failed';
        platformDb.saveDb();
        return res.status(400).json({ error: 'Payment signature verification failed.' });
      }

      // Cross-verify order, amount, currency, and capture status directly with Razorpay API
      const client = razorpayService.getClient();
      if (client) {
        try {
          const rpPay = await client.payments.fetch(targetPaymentId);
          if (
            !rpPay ||
            rpPay.order_id !== targetOrderId ||
            Number(rpPay.amount) !== payment.amountPaise ||
            String(rpPay.currency || '').toUpperCase() !== 'INR' ||
            !['captured', 'authorized'].includes(rpPay.status)
          ) {
            payment.status = 'failed';
            platformDb.saveDb();
            return res.status(400).json({ error: 'Gateway payment details do not match order amount or currency.' });
          }
          payment.methodSummary = `Razorpay ${String(rpPay.method || 'upi').toUpperCase()}${rpPay.vpa ? ` (${rpPay.vpa})` : ''}`;
        } catch (err) {
          return res.status(502).json({ error: `Could not verify payment with Razorpay: ${err.message}` });
        }
      }
    } else {
      const savedMethod = (db.paymentMethods || []).find((m) => m.id === paymentMethodId && m.companyId === companyId);
      payment.paymentMethodId = savedMethod ? savedMethod.id : '';
      payment.methodSummary = savedMethod ? savedMethod.label : String(methodSummary || 'Sandbox UPI Checkout');
    }

    const result = finalizeVerifiedPayment(db, payment, {
      paymentId: payment.mode === 'sandbox' ? `pay_sandbox_${crypto.randomBytes(6).toString('hex')}` : targetPaymentId,
      methodSummary: payment.methodSummary || String(methodSummary || 'Razorpay UPI'),
      actorId: req.user.id,
      actorRole: req.user.role
    });
    platformDb.saveDb();

    return res.json({ verified: true, ...result });
  });

  // Public Razorpay Webhook endpoint (authenticated via X-Razorpay-Signature over rawBody)
  router.post('/api/webhooks/razorpay', (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    if (!Buffer.isBuffer(req.rawBody) || !signature) {
      return res.status(400).json({ error: 'Missing raw webhook payload or signature.' });
    }
    const valid = razorpayService.verifyWebhookSignature({ rawBody: req.rawBody, signature });
    if (!valid) {
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }

    let eventPayload = req.body;
    try {
      eventPayload = JSON.parse(req.rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Malformed webhook JSON payload.' });
    }
    const eventName = String(eventPayload?.event || '');
    const eventId = req.headers['x-razorpay-event-id'] || `${eventName}_${eventPayload?.created_at || ''}_${eventPayload?.payload?.payment?.entity?.id || ''}`;

    const db = platformDb.getDb();
    db.processedWebhookEvents = db.processedWebhookEvents || [];
    if (eventId && db.processedWebhookEvents.includes(eventId)) {
      return res.json({ status: 'ok', duplicate: true });
    }

    const payEntity = eventPayload?.payload?.payment?.entity;
    const orderEntity = eventPayload?.payload?.order?.entity;
    const qrEntity = eventPayload?.payload?.qr_code?.entity;

    const orderId = payEntity?.order_id || orderEntity?.id || qrEntity?.notes?.orderId;
    const qrId = qrEntity?.id;
    const payment = (db.payments || []).find((p) => (orderId && p.orderId === orderId) || (qrId && p.qr?.qrId === qrId));

    if (payment) {
      if (['payment.captured', 'order.paid', 'qr_code.credited'].includes(eventName)) {
        const paidAmount = Number(payEntity?.amount ?? orderEntity?.amount ?? qrEntity?.payments_amount_received ?? 0);
        const paidCurrency = String(payEntity?.currency || orderEntity?.currency || 'INR').toUpperCase();
        const gatewayPayId = payEntity?.id ? String(payEntity.id) : '';
        const replayed = gatewayPayId && (db.payments || []).some((p) => p.paymentId === gatewayPayId && p.orderId !== payment.orderId);
        if (!replayed && paidAmount === payment.amountPaise && paidCurrency === 'INR') {
          finalizeVerifiedPayment(db, payment, {
            paymentId: gatewayPayId || payment.paymentId,
            methodSummary: `Razorpay ${String(payEntity?.method || 'upi').toUpperCase()}${payEntity?.vpa ? ` (${payEntity.vpa})` : ''}`,
            actorId: payment.userId,
            actorRole: 'webhook'
          });
        }
      } else if (eventName === 'payment.failed' && payment.status !== 'paid') {
        payment.status = 'failed';
        payment.failureReason = payEntity?.error_description || 'Payment failed at gateway.';
      } else if (eventName === 'qr_code.closed' && payment.status !== 'paid') {
        payment.status = 'expired';
        if (payment.qr) payment.qr.status = 'closed';
      }
    }

    if (eventId) {
      db.processedWebhookEvents.unshift(eventId);
      db.processedWebhookEvents = db.processedWebhookEvents.slice(0, 500);
    }
    platformDb.saveDb();
    return res.json({ status: 'ok' });
  });

  router.get('/api/employer/company', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId) || null;
    return res.json({ company });
  });

  router.put('/api/employer/company', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId);
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    const fields = [
      'officialName', 'logoUrl', 'coverUrl', 'website', 'industry', 'size',
      'headquarters', 'foundedYear', 'about', 'description', 'workCulture', 'contactEmail', 'contactPhone'
    ];
    for (const f of fields) {
      if (req.body?.[f] !== undefined) company[f] = String(req.body[f] || '').trim();
    }
    if (Array.isArray(req.body?.technologies)) company.technologies = req.body.technologies;
    if (Array.isArray(req.body?.benefits)) company.benefits = req.body.benefits;
    if (Array.isArray(req.body?.officeLocations)) company.officeLocations = req.body.officeLocations;
    if (req.body?.socialLinks && typeof req.body.socialLinks === 'object') company.socialLinks = req.body.socialLinks;
    company.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'company.updated',
      targetType: 'company',
      targetId: company.id,
      details: { companyId }
    });
    platformDb.saveDb();
    return res.json({ company });
  });

  router.post('/api/employer/company/verification-request', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId);
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    const registrationNumber = String(req.body?.registrationNumber || '').trim();
    const documentUrl = String(req.body?.documentUrl || '').trim();
    const supportingNote = String(req.body?.supportingNote || '').trim();
    if (!registrationNumber && !documentUrl && !supportingNote) {
      return res.status(400).json({ error: 'Provide a registration number, document URL, or verification note.' });
    }
    company.verificationStatus = 'pending_review';
    company.verificationRequest = {
      registrationNumber,
      documentUrl,
      supportingNote,
      requestedBy: req.user.id,
      requestedAt: new Date().toISOString()
    };
    company.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'company.verification_requested',
      targetType: 'company',
      targetId: company.id,
      details: { companyId, registrationNumber }
    });
    notifyAdmins(db, 'New Company Verification Request', `${company.officialName} submitted verification documents for review.`);
    platformDb.saveDb();
    return res.json({ company });
  });

  router.get('/api/employer/claimable-companies', ...empAuth, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = (companyStore.getAllCompanies() || [])
      .filter((c) => c.verification_status === 'verified' || c.website)
      .filter((c) => !q || `${c.display_name || ''} ${c.official_name || ''} ${c.website || ''}`.toLowerCase().includes(q))
      .slice(0, 30)
      .map((c) => ({
        company_id: c.company_id,
        official_name: c.official_name,
        display_name: c.display_name || c.official_name,
        website: c.website || '',
        industry: c.industry || '',
        headquarters: c.headquarters || ''
      }));
    return res.json({ companies: list });
  });

  router.post('/api/employer/company/claim', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId);
    if (!company) return res.status(404).json({ error: 'Employer company record not found.' });

    const { officialName, officialDomain, claimedDirectoryId, authorizeInternalApplications, registrationNumber, supportingNote } = req.body || {};
    const domain = extractRootDomain(officialDomain || company.website);
    if (!domain || domain.includes('vercel.app')) {
      return res.status(400).json({ error: 'Please provide a valid official company domain (e.g. company.com).' });
    }

    if (officialName) company.officialName = String(officialName).trim();
    company.website = `https://${domain}`;
    company.verifiedDomain = domain;
    company.claimedDirectoryId = String(claimedDirectoryId || '').trim();
    company.pendingAuthorizeInternal = Boolean(authorizeInternalApplications);
    company.authorizeInternalApplications = false; // Strictly requires Admin approval first
    company.verificationStatus = 'pending_review';
    company.verificationRequest = {
      registrationNumber: String(registrationNumber || '').trim(),
      supportingNote: String(supportingNote || '').trim(),
      claimedDomain: domain,
      requestedBy: req.user.id,
      requestedAt: new Date().toISOString()
    };
    company.updatedAt = new Date().toISOString();

    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'company.claim_requested',
      targetType: 'company',
      targetId: company.id,
      details: { domain, claimedDirectoryId: company.claimedDirectoryId, pendingAuthorizeInternal: company.pendingAuthorizeInternal }
    });
    notifyAdmins(db, 'New Company Claim & Verification Request', `${company.officialName} (${domain}) requested admin verification.`);
    platformDb.saveDb();
    return res.json({
      company,
      message: 'Company claim submitted. Internal applications will activate once an admin approves your verification.'
    });
  });

  router.post('/api/employer/company/authorize-internal', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const company = db.employerCompanies.find((c) => c.id === companyId);
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    if (company.verificationStatus !== 'verified') {
      return res.status(403).json({
        error: 'Admin verification approval is required before authorizing CareerHub internal applications.'
      });
    }
    company.authorizeInternalApplications = Boolean(req.body?.authorizeInternalApplications);
    company.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'company.internal_authorization_updated',
      targetType: 'company',
      targetId: company.id,
      details: { authorizeInternalApplications: company.authorizeInternalApplications }
    });
    platformDb.saveDb();
    return res.json({ company });
  });

  router.get('/api/employer/team', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const members = db.companyMembers
      .filter((m) => m.companyId === companyId)
      .map((m) => {
        const u = platformDb.findUserById(m.userId);
        return { ...m, name: u?.name || m.name || 'Member', email: u?.email || m.email || '' };
      });
    return res.json({ members });
  });

  router.post('/api/employer/team/invite', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    if (!companyId) return res.status(403).json({ error: 'Company context required.' });
    const { name, email, role = 'recruiter', designation = 'Recruiter', assignedJobIds = [] } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Valid name and work email are required.' });
    }
    const existingMember = db.companyMembers.find((m) => m.companyId === companyId && String(m.email || platformDb.findUserById(m.userId)?.email || '').toLowerCase() === cleanEmail);
    if (existingMember) {
      return res.status(400).json({ error: 'This team member already belongs to your company.' });
    }
    const existingUser = platformDb.findUserByEmail ? platformDb.findUserByEmail(cleanEmail) : null;
    const member = {
      id: platformDb.uid('mem'),
      companyId,
      userId: existingUser ? existingUser.id : null,
      name: String(name).trim(),
      email: cleanEmail,
      role: ['owner', 'manager', 'recruiter', 'interviewer'].includes(role) ? role : 'recruiter',
      designation: String(designation || 'Recruiter').trim(),
      assignedJobIds: Array.isArray(assignedJobIds) ? assignedJobIds : [],
      status: existingUser ? 'active' : 'invited',
      permissions: ['create_job', 'review_applications', 'update_status', 'schedule_interview'],
      invitedBy: req.user.id,
      createdAt: new Date().toISOString()
    };
    db.companyMembers.push(member);
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'team.member_invited',
      targetType: 'company_member',
      targetId: member.id,
      details: { companyId, email: cleanEmail, role: member.role }
    });
    platformDb.saveDb();
    return res.status(201).json({ member });
  });

  router.patch('/api/employer/team/:memberId', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const member = db.companyMembers.find((m) => m.id === req.params.memberId && m.companyId === companyId);
    if (!member) return res.status(404).json({ error: 'Team member not found.' });
    const { role, designation, assignedJobIds, status } = req.body || {};
    if (role && ['owner', 'manager', 'recruiter', 'interviewer'].includes(role)) member.role = role;
    if (designation !== undefined) member.designation = String(designation).trim();
    if (Array.isArray(assignedJobIds)) member.assignedJobIds = assignedJobIds;
    if (status && ['active', 'invited', 'revoked'].includes(status)) member.status = status;
    member.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'team.member_updated',
      targetType: 'company_member',
      targetId: member.id,
      details: { companyId, role: member.role, status: member.status }
    });
    platformDb.saveDb();
    return res.json({ member });
  });

  router.delete('/api/employer/team/:memberId', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const idx = db.companyMembers.findIndex((m) => m.id === req.params.memberId && m.companyId === companyId);
    if (idx === -1) return res.status(404).json({ error: 'Team member not found.' });
    const target = db.companyMembers[idx];
    if (target.userId === req.user.id || target.role === 'owner') {
      return res.status(400).json({ error: 'Cannot revoke the primary company owner.' });
    }
    db.companyMembers.splice(idx, 1);
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'team.member_revoked',
      targetType: 'company_member',
      targetId: target.id,
      details: { companyId, email: target.email }
    });
    platformDb.saveDb();
    return res.json({ deleted: true });
  });

  router.put('/api/employer/account', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const user = platformDb.findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    const { name, phone, designation, newPassword } = req.body || {};
    if (name) user.name = String(name).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (designation !== undefined) user.designation = String(designation).trim();
    if (newPassword) {
      if (String(newPassword).length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }
      user.passwordHash = platformDb.hashPassword(newPassword);
    }
    user.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'employer.account_updated',
      targetType: 'user',
      targetId: user.id,
      details: { companyId: getAuthorizedCompanyId(req.user) }
    });
    platformDb.saveDb();
    return res.json({
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone || '', designation: user.designation || '' }
    });
  });

  router.get('/api/employer/jobs', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const jobs = db.internalJobs.filter((j) => j.company_id === companyId);
    return res.json({ jobs });
  });

  router.post('/api/employer/jobs', ...empAuth, (req, res) => {
    try {
      const db = platformDb.getDb();
      const companyId = getAuthorizedCompanyId(req.user);
      const company = db.employerCompanies.find((c) => c.id === companyId);
      const b = req.body || {};
      if (!b.title || !b.location || !b.description) {
        return res.status(400).json({ error: 'Job title, location, and description are required.' });
      }
      const allowedInitialStatuses = ['Draft', 'Pending Approval', 'Published'];
      let status = allowedInitialStatuses.includes(b.status) ? b.status : 'Published';
      if (db.platformSettings?.requireJobApproval && status === 'Published') {
        status = 'Pending Approval';
      }
      const job = {
        id: platformDb.uid('int'),
        title: String(b.title).trim(),
        company_id: companyId,
        company: company?.officialName || b.company || 'Employer',
        logo: company?.logoUrl || '',
        department: String(b.department || 'Engineering').trim(),
        category: String(b.category || 'Technology').trim(),
        description: String(b.description).trim().slice(0, 260),
        fullDescription: String(b.description).trim(),
        responsibilities: String(b.responsibilities || '').trim(),
        requiredQualifications: String(b.requiredQualifications || '').trim(),
        preferredQualifications: String(b.preferredQualifications || '').trim(),
        tags: Array.isArray(b.requiredSkills)
          ? b.requiredSkills
          : String(b.requiredSkills || b.tags || '').split(',').map((s) => s.trim()).filter(Boolean),
        experienceLevel: String(b.experienceLevel || '1–3 Years'),
        minExp: Number(b.minExp || 0),
        maxExp: Number(b.maxExp || 3),
        education: String(b.educationRequirements || 'Any Qualification'),
        type: String(b.employmentType || 'Full-Time'),
        employmentType: String(b.employmentType || 'Full-time'),
        workMode: String(b.workMode || 'Work from Office'),
        vacancies: Number(b.vacancies || 1),
        salary: b.salaryMin && b.salaryMax ? `₹${b.salaryMin}–${b.salaryMax} LPA` : (b.salary || 'Not Disclosed'),
        salaryMin: b.salaryMin || null,
        salaryMax: b.salaryMax || null,
        salaryPeriod: b.salaryPeriod || 'Annual',
        location: String(b.location).trim(),
        deadline: b.deadline || null,
        allowFreshers: Boolean(b.allowFreshers),
        allowInternships: Boolean(b.allowInternships),
        acceptRemote: Boolean(b.acceptRemote),
        resumeRequired: b.resumeRequired !== false,
        coverLetterRequired: Boolean(b.coverLetterRequired),
        screeningQuestions: Array.isArray(b.screeningQuestions) ? b.screeningQuestions : [],
        visibility: b.visibility || 'public',
        source: 'CareerHub Direct',
        application_type: 'internal',
        status,
        views: 0,
        created_by: req.user.id,
        isRemote: String(b.workMode || '').toLowerCase() === 'remote',
        isLive: true,
        postedAt: new Date().toISOString()
      };
      db.internalJobs.unshift(job);
      platformDb.recordAuditLog({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'job.created',
        targetType: 'job',
        targetId: job.id,
        details: { companyId, title: job.title, status: job.status }
      });
      if (job.status === 'Pending Approval') {
        notifyAdmins(db, 'Pending Job Moderation', `"${job.title}" by ${job.company} is awaiting approval.`);
      }
      platformDb.saveDb();
      return res.status(201).json({ job });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.put('/api/employer/jobs/:id', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const job = db.internalJobs.find((j) => j.id === req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (!assertCompanyAccess(req.user, job.company_id)) {
      return res.status(403).json({ error: 'Forbidden: job belongs to another company.' });
    }
    const b = req.body || {};
    if (b.title) job.title = String(b.title).trim();
    if (b.department !== undefined) job.department = String(b.department).trim();
    if (b.category !== undefined) job.category = String(b.category).trim();
    if (b.location) job.location = String(b.location).trim();
    if (b.description) {
      job.description = String(b.description).trim().slice(0, 260);
      job.fullDescription = String(b.description).trim();
    }
    if (b.responsibilities !== undefined) job.responsibilities = String(b.responsibilities).trim();
    if (b.preferredQualifications !== undefined) job.preferredQualifications = String(b.preferredQualifications).trim();
    if (b.requiredSkills !== undefined) {
      job.tags = Array.isArray(b.requiredSkills)
        ? b.requiredSkills
        : String(b.requiredSkills || '').split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (b.experienceLevel !== undefined) job.experienceLevel = String(b.experienceLevel);
    if (b.educationRequirements !== undefined) job.education = String(b.educationRequirements);
    if (b.employmentType !== undefined) {
      job.type = String(b.employmentType);
      job.employmentType = String(b.employmentType);
    }
    if (b.workMode !== undefined) {
      job.workMode = String(b.workMode);
      job.isRemote = String(b.workMode).toLowerCase() === 'remote';
    }
    if (b.vacancies !== undefined) job.vacancies = Number(b.vacancies || 1);
    if (b.salaryMin !== undefined || b.salaryMax !== undefined) {
      job.salaryMin = b.salaryMin || null;
      job.salaryMax = b.salaryMax || null;
      job.salary = job.salaryMin && job.salaryMax ? `₹${job.salaryMin}–${job.salaryMax} LPA` : (b.salary || job.salary);
    }
    if (b.deadline !== undefined) job.deadline = b.deadline || null;
    if (Array.isArray(b.screeningQuestions)) job.screeningQuestions = b.screeningQuestions;
    if (b.status && ['Draft', 'Pending Approval', 'Published', 'Paused', 'Closed'].includes(b.status)) {
      job.status = b.status;
    }
    job.updatedAt = new Date().toISOString();
    platformDb.saveDb();
    return res.json({ job });
  });

  router.post('/api/employer/jobs/:id/status', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const job = db.internalJobs.find((j) => j.id === req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (!assertCompanyAccess(req.user, job.company_id)) {
      return res.status(403).json({ error: 'Forbidden: job belongs to another company.' });
    }
    const nextStatus = String(req.body?.status || '');
    const allowed = ['Draft', 'Pending Approval', 'Published', 'Paused', 'Closed'];
    if (!allowed.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid job status.' });
    }
    job.status = nextStatus;
    platformDb.saveDb();
    return res.json({ job });
  });

  router.post('/api/employer/jobs/:id/duplicate', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const job = db.internalJobs.find((j) => j.id === req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (!assertCompanyAccess(req.user, job.company_id)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const copy = {
      ...job,
      id: platformDb.uid('int'),
      title: `${job.title} (Copy)`,
      status: 'Draft',
      views: 0,
      postedAt: new Date().toISOString()
    };
    db.internalJobs.unshift(copy);
    platformDb.saveDb();
    return res.status(201).json({ job: copy });
  });

  // Candidate Search (scoped strictly to company's applicants for privacy)
  router.get('/api/employer/candidates/search', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const q = String(req.query.q || '').toLowerCase();
    const skill = String(req.query.skills || '').toLowerCase();
    const location = String(req.query.location || '').toLowerCase();
    const resumeOnly = req.query.resumeAvailable === 'true';

    const companyApps = db.applications.filter(
      (a) => a.application_type === 'internal' && (req.user.role === 'admin' || a.company_id === companyId || a.employer_id === companyId || a.job_snapshot?.company_id === companyId)
    );
    const seenUsers = new Set();
    const candidates = [];
    for (const app of companyApps) {
      if (seenUsers.has(app.user_id)) continue;
      seenUsers.add(app.user_id);
      const p = app.submitted_data?.personal || {};
      const prof = app.submitted_data?.professional || {};
      const edu = app.submitted_data?.education || {};
      const skills = prof.skills || [];
      if (q && !`${p.fullName} ${skills.join(' ')} ${edu.university}`.toLowerCase().includes(q)) continue;
      if (skill && !skills.some((s) => s.toLowerCase().includes(skill))) continue;
      if (location && !String(p.location || '').toLowerCase().includes(location)) continue;
      if (resumeOnly && !app.resume_id) continue;
      candidates.push({
        userId: app.user_id,
        applicationId: app.id,
        name: p.fullName || 'Candidate',
        location: p.location || 'India',
        skills,
        experienceLevel: prof.experienceLevel || '—',
        expectedSalary: prof.expectedSalary || '—',
        education: edu.degree || edu.highestQualification || '—',
        graduationYear: edu.graduationYear || '—',
        hasResume: Boolean(app.resume_id),
        latestStatus: app.status
      });
    }
    return res.json({ candidates });
  });

  // Private Recruiter Notes (never exposed to candidates)
  router.get('/api/employer/applications/:id/notes', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const app = db.applications.find((a) => a.id === req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    if (!assertCompanyAccess(req.user, app.company_id || app.employer_id || app.job_snapshot?.company_id)) {
      return res.status(403).json({ error: 'Forbidden: cross-company access denied.' });
    }
    const notes = db.applicationNotes.filter((n) => n.applicationId === app.id);
    return res.json({ notes });
  });

  router.post('/api/employer/applications/:id/notes', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const app = db.applications.find((a) => a.id === req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    if (!assertCompanyAccess(req.user, app.company_id || app.employer_id || app.job_snapshot?.company_id)) {
      return res.status(403).json({ error: 'Forbidden: cross-company access denied.' });
    }
    const text = String(req.body?.note || '').trim();
    if (!text) return res.status(400).json({ error: 'Note text is required.' });
    const note = {
      id: platformDb.uid('note'),
      applicationId: app.id,
      companyId: app.company_id || app.employer_id || app.job_snapshot?.company_id || getAuthorizedCompanyId(req.user),
      authorId: req.user.id,
      authorName: req.user.name,
      note: text,
      createdAt: new Date().toISOString()
    };
    db.applicationNotes.unshift(note);
    platformDb.saveDb();
    return res.status(201).json({ note });
  });

  // ====== INTERVIEW SCHEDULING ======
  router.get('/api/employer/interviews', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const interviews = db.interviews.filter((i) => req.user.role === 'admin' || i.companyId === companyId);
    return res.json({ interviews });
  });

  router.post('/api/employer/interviews', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const b = req.body || {};
    const app = db.applications.find((a) => a.id === b.applicationId);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    if (!assertCompanyAccess(req.user, app.job_snapshot?.company_id)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    if (!b.date || !b.startTime || !b.interviewType) {
      return res.status(400).json({ error: 'Interview date, start time, and type are required.' });
    }
    const now = new Date().toISOString();
    const interview = {
      id: platformDb.uid('intv'),
      applicationId: app.id,
      jobId: app.job_id,
      jobTitle: app.job_snapshot?.title || 'Role',
      companyName: app.job_snapshot?.company || 'Company',
      companyId: app.job_snapshot?.company_id || getAuthorizedCompanyId(req.user),
      candidateId: app.user_id,
      candidateName: app.submitted_data?.personal?.fullName || 'Candidate',
      interviewerName: String(b.interviewerName || req.user.name).trim(),
      interviewType: String(b.interviewType).trim(),
      date: String(b.date),
      startTime: String(b.startTime),
      endTime: String(b.endTime || ''),
      meetingLink: String(b.meetingLink || '').trim(),
      instructions: String(b.instructions || '').trim(),
      notes: String(b.notes || '').trim(),
      status: 'Scheduled',
      feedback: '',
      createdBy: req.user.id,
      createdAt: now,
      updatedAt: now
    };
    db.interviews.unshift(interview);

    // Update application status to Interview Scheduled
    const prevStatus = app.status;
    app.status = 'Interview Scheduled';
    app.updated_at = now;
    platformDb.addApplicationEvent(
      app.id,
      prevStatus,
      'Interview Scheduled',
      `${interview.interviewType} scheduled for ${interview.date} at ${interview.startTime} with ${interview.interviewerName}.`,
      `${req.user.role}:${req.user.name}`,
      interview.instructions
    );
    const notif = platformDb.createNotification({
      userId: app.user_id,
      applicationId: app.id,
      title: 'Interview Scheduled',
      message: `${interview.interviewType} for ${interview.jobTitle} on ${interview.date} at ${interview.startTime}.`,
      type: 'success'
    });
    platformDb.saveDb();

    const counts = platformDb.getDashboardCounts(app.user_id);
    realtimeHub.emitToUser(app.user_id, 'application:status_changed', { application: platformDb.enrichApplication(app), counts });
    realtimeHub.emitToUser(app.user_id, 'interview:scheduled', { interview });
    realtimeHub.emitToUser(app.user_id, 'notification:new', { notification: notif });
    return res.status(201).json({ interview });
  });

  router.patch('/api/employer/interviews/:id', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const interview = db.interviews.find((i) => i.id === req.params.id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });
    if (!assertCompanyAccess(req.user, interview.companyId)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const { status, date, startTime, endTime, meetingLink, feedback } = req.body || {};
    if (date) interview.date = String(date);
    if (startTime) interview.startTime = String(startTime);
    if (endTime !== undefined) interview.endTime = String(endTime);
    if (meetingLink !== undefined) interview.meetingLink = String(meetingLink);
    if (feedback !== undefined) interview.feedback = String(feedback);
    if (status) interview.status = String(status);
    interview.updatedAt = new Date().toISOString();

    const notif = platformDb.createNotification({
      userId: interview.candidateId,
      applicationId: interview.applicationId,
      title: `Interview ${interview.status}`,
      message: `${interview.interviewType} for ${interview.jobTitle}: ${interview.date} ${interview.startTime}`,
      type: 'info'
    });
    platformDb.saveDb();
    realtimeHub.emitToUser(interview.candidateId, 'interview:rescheduled', { interview });
    realtimeHub.emitToUser(interview.candidateId, 'notification:new', { notification: notif });
    return res.json({ interview });
  });

  router.get('/api/candidate/interviews', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const interviews = db.interviews.filter((i) => i.candidateId === req.user.id);
    return res.json({ interviews });
  });

  router.patch('/api/candidate/interviews/:id/respond', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const interview = db.interviews.find((i) => i.id === req.params.id && i.candidateId === req.user.id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });
    const response = ['Accepted', 'Declined', 'Reschedule Requested'].includes(req.body?.response)
      ? req.body.response
      : 'Accepted';
    interview.candidateResponse = response;
    interview.updatedAt = new Date().toISOString();
    if (interview.createdBy) {
      const notif = platformDb.createNotification({
        userId: interview.createdBy,
        applicationId: interview.applicationId,
        title: `Interview ${response}`,
        message: `${interview.candidateName} responded "${response}" for ${interview.interviewType} (${interview.jobTitle}).`,
        type: 'info'
      });
      realtimeHub.emitToUser(interview.createdBy, 'notification:new', { notification: notif });
    }
    platformDb.saveDb();
    return res.json({ interview });
  });

  // ====== ASSESSMENTS ======
  router.get('/api/employer/assessments', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const assessments = db.assessments.filter((a) => req.user.role === 'admin' || a.companyId === companyId);
    const submissions = db.assessmentSubmissions.filter((s) => assessments.some((a) => a.id === s.assessmentId));
    return res.json({ assessments, submissions });
  });

  router.post('/api/employer/assessments', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const companyId = getAuthorizedCompanyId(req.user);
    const { title, description, jobId, deadline, questions } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Assessment title is required.' });
    const assessment = {
      id: platformDb.uid('asm'),
      companyId,
      jobId: jobId || null,
      title: String(title).trim(),
      description: String(description || '').trim(),
      deadline: deadline || null,
      questions: Array.isArray(questions) ? questions : [],
      createdBy: req.user.id,
      createdAt: new Date().toISOString()
    };
    db.assessments.unshift(assessment);
    platformDb.saveDb();
    return res.status(201).json({ assessment });
  });

  router.post('/api/employer/assessments/:id/assign', ...empAuth, (req, res) => {
    const db = platformDb.getDb();
    const asm = db.assessments.find((a) => a.id === req.params.id);
    if (!asm) return res.status(404).json({ error: 'Assessment not found.' });
    if (!assertCompanyAccess(req.user, asm.companyId)) return res.status(403).json({ error: 'Forbidden.' });
    const app = db.applications.find((a) => a.id === req.body?.applicationId);
    if (!app) return res.status(404).json({ error: 'Application not found.' });

    const submission = {
      id: platformDb.uid('subm'),
      assessmentId: asm.id,
      assessmentTitle: asm.title,
      applicationId: app.id,
      candidateId: app.user_id,
      answers: {},
      score: null,
      status: 'Assigned',
      assignedAt: new Date().toISOString(),
      submittedAt: null
    };
    db.assessmentSubmissions.unshift(submission);
    const prev = app.status;
    app.status = 'Assessment';
    app.updated_at = new Date().toISOString();
    platformDb.addApplicationEvent(app.id, prev, 'Assessment', `Assigned assessment: ${asm.title}`, `${req.user.role}:${req.user.name}`);
    const notif = platformDb.createNotification({
      userId: app.user_id,
      applicationId: app.id,
      title: 'Assessment Assigned',
      message: `Please complete "${asm.title}" for ${app.job_snapshot?.title || 'your application'}.`,
      type: 'info'
    });
    platformDb.saveDb();
    realtimeHub.emitToUser(app.user_id, 'assessment:assigned', { submission });
    realtimeHub.emitToUser(app.user_id, 'notification:new', { notification: notif });
    return res.status(201).json({ submission });
  });

  router.get('/api/candidate/assessments', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const submissions = db.assessmentSubmissions
      .filter((s) => s.candidateId === req.user.id)
      .map((s) => ({
        ...s,
        assessment: db.assessments.find((a) => a.id === s.assessmentId) || null
      }));
    return res.json({ submissions });
  });

  router.post('/api/candidate/assessments/:submissionId/submit', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const sub = db.assessmentSubmissions.find((s) => s.id === req.params.submissionId && s.candidateId === req.user.id);
    if (!sub) return res.status(404).json({ error: 'Assessment assignment not found.' });
    sub.answers = req.body?.answers || {};
    sub.status = 'Submitted';
    sub.submittedAt = new Date().toISOString();
    platformDb.saveDb();
    return res.json({ submission: sub });
  });

  // ====== MESSAGING SYSTEM ======
  router.get('/api/messages/conversations', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const list = db.conversations.filter(
      (c) => c.candidateId === req.user.id || c.recruiterId === req.user.id || req.user.role === 'admin'
    );
    return res.json({ conversations: list });
  });

  router.post('/api/messages/conversations', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const { applicationId, subject, initialMessage } = req.body || {};
    const app = db.applications.find((a) => a.id === applicationId);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    const isParticipant = app.user_id === req.user.id || ['employer', 'recruiter', 'admin'].includes(req.user.role);
    if (!isParticipant) return res.status(403).json({ error: 'Forbidden.' });

    const now = new Date().toISOString();
    let conv = db.conversations.find((c) => c.applicationId === app.id);
    if (!conv) {
      conv = {
        id: platformDb.uid('conv'),
        applicationId: app.id,
        companyId: app.job_snapshot?.company_id || '',
        candidateId: app.user_id,
        recruiterId: req.user.id === app.user_id ? '' : req.user.id,
        subject: subject || `${app.job_snapshot?.title || 'Application'} • ${app.job_snapshot?.company || ''}`,
        updatedAt: now
      };
      db.conversations.unshift(conv);
    }
    if (initialMessage) {
      const msg = {
        id: platformDb.uid('msg'),
        conversationId: conv.id,
        senderId: req.user.id,
        senderName: req.user.name,
        senderRole: req.user.role,
        body: String(initialMessage).trim(),
        readBy: [req.user.id],
        createdAt: now
      };
      db.messages.push(msg);
      conv.updatedAt = now;
      const targetUserId = req.user.id === conv.candidateId ? conv.recruiterId : conv.candidateId;
      if (targetUserId) {
        const notif = platformDb.createNotification({
          userId: targetUserId,
          applicationId: app.id,
          title: 'New Message',
          message: `${req.user.name}: ${msg.body.slice(0, 80)}`,
          type: 'info'
        });
        realtimeHub.emitToUser(targetUserId, 'message:new', { conversationId: conv.id, message: msg });
        realtimeHub.emitToUser(targetUserId, 'notification:new', { notification: notif });
      }
    }
    platformDb.saveDb();
    return res.status(201).json({ conversation: conv });
  });

  router.get('/api/messages/conversations/:id', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.candidateId !== req.user.id && conv.recruiterId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const messages = db.messages.filter((m) => m.conversationId === conv.id);
    return res.json({ conversation: conv, messages });
  });

  router.post('/api/messages/conversations/:id', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.candidateId !== req.user.id && conv.recruiterId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Message body is required.' });
    const msg = {
      id: platformDb.uid('msg'),
      conversationId: conv.id,
      senderId: req.user.id,
      senderName: req.user.name,
      senderRole: req.user.role,
      body,
      readBy: [req.user.id],
      createdAt: new Date().toISOString()
    };
    db.messages.push(msg);
    conv.updatedAt = msg.createdAt;
    const targetUserId = req.user.id === conv.candidateId ? conv.recruiterId : conv.candidateId;
    if (targetUserId) {
      realtimeHub.emitToUser(targetUserId, 'message:new', { conversationId: conv.id, message: msg });
    }
    platformDb.saveDb();
    return res.status(201).json({ message: msg });
  });

  // ====== ADMIN CONTROL PANEL (RBAC + GOVERNANCE) ======
  const ADMIN_ROLE_PERMISSIONS = {
    super_admin: ['*'],
    admin: [
      'view_dashboard', 'manage_users', 'verify_companies', 'manage_recruiters',
      'moderate_jobs', 'view_applications', 'manage_directory', 'manage_sources',
      'manage_taxonomy', 'manage_reports', 'view_analytics', 'send_notifications',
      'view_audit', 'manage_settings'
    ],
    moderator: [
      'view_dashboard', 'verify_companies', 'moderate_jobs',
      'view_applications', 'manage_reports', 'view_analytics', 'view_audit'
    ],
    support: [
      'view_dashboard', 'view_applications', 'manage_reports',
      'send_notifications', 'view_analytics'
    ]
  };

  function getAdminPermissions(user) {
    if (!user) return [];
    const role = user.role === 'admin' ? (user.adminRole || 'super_admin') : user.role;
    return ADMIN_ROLE_PERMISSIONS[role] || [];
  }

  function requireAdminPermission(perm) {
    return (req, res, next) => {
      if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
      const dbUser = platformDb.findUserById(req.user.id);
      const effectiveUser = { ...req.user, adminRole: dbUser?.adminRole };
      const perms = getAdminPermissions(effectiveUser);
      if (!perms.includes('*') && !perms.includes(perm)) {
        return res.status(403).json({ error: `Forbidden: missing admin permission "${perm}".` });
      }
      req.adminPermissions = perms;
      req.effectiveAdminRole = effectiveUser.role === 'admin' ? (effectiveUser.adminRole || 'super_admin') : effectiveUser.role;
      return next();
    };
  }

  const adminAuth = [requireAuth, requireRole('admin')];

  function ensurePlatformSettings(db) {
    if (!db.platformSettings) {
      db.platformSettings = {
        platformName: 'CareerHub India',
        requireJobApproval: false,
        allowPublicRegistration: true,
        requireCompanyVerification: true,
        jobExpirationDays: 45,
        maintenanceMode: false,
        disabledJobSources: [],
        categories: ['Technology', 'Product', 'Design', 'Data & AI', 'Marketing', 'Finance', 'Operations', 'Healthcare', 'Engineering'],
        jobRoles: ['Software Engineer', 'Full Stack Developer', 'Frontend Developer', 'Backend Developer', 'Data Scientist', 'Product Manager', 'UI/UX Designer', 'DevOps Engineer'],
        skills: ['React', 'Node.js', 'Python', 'Java', 'SQL', 'TypeScript', 'AWS', 'Power BI', 'Machine Learning'],
        experienceLevels: ['Fresher', 'Internship', '0–1 Years', '1–3 Years', '3–5 Years', '5–8 Years', '8+ Years'],
        employmentTypes: ['Full-Time', 'Internship', 'Contract', 'Part-Time'],
        workModes: ['Remote', 'Hybrid', 'Work from Office'],
        educationQualifications: ['B.Tech', 'B.E.', 'BCA', 'MCA', 'M.Tech', 'MBA', 'B.Sc', 'Any Graduate'],
        locations: ['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi NCR', 'Chennai', 'Remote India'],
        notificationTemplates: [
          { id: 'tpl_welcome', name: 'Platform Announcement', subject: 'CareerHub Update', body: 'Important update from CareerHub India.' }
        ]
      };
    }
    return db.platformSettings;
  }

  router.get('/api/admin/me', ...adminAuth, (req, res) => {
    const dbUser = platformDb.findUserById(req.user.id);
    const effectiveUser = { ...req.user, adminRole: dbUser?.adminRole };
    return res.json({
      user: platformDb.sanitizeUser(dbUser || req.user),
      adminRole: effectiveUser.role === 'admin' ? (effectiveUser.adminRole || 'super_admin') : effectiveUser.role,
      permissions: getAdminPermissions(effectiveUser)
    });
  });

  router.post('/api/admin/staff', ...adminAuth, requireAdminPermission('manage_admins'), (req, res) => {
    try {
      const { name, email, password, adminRole = 'moderator' } = req.body || {};
      if (!['super_admin', 'admin', 'moderator', 'support'].includes(adminRole)) {
        return res.status(400).json({ error: 'Invalid admin staff role.' });
      }
      const user = platformDb.registerLocalUser({
        name,
        email,
        password,
        role: adminRole === 'super_admin' ? 'admin' : adminRole
      });
      if (adminRole === 'super_admin') user.adminRole = 'super_admin';
      platformDb.recordAuditLog({
        actorId: req.user.id,
        actorRole: req.effectiveAdminRole,
        action: 'ADMIN_STAFF_CREATED',
        targetType: 'user',
        targetId: user.id,
        details: { adminRole, email }
      });
      platformDb.saveDb();
      return res.status(201).json({ user: platformDb.sanitizeUser(user) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.get('/api/admin/dashboard', ...adminAuth, requireAdminPermission('view_dashboard'), (req, res) => {
    const db = platformDb.getDb();
    const settings = ensurePlatformSettings(db);
    const appsByStatus = {};
    for (const a of db.applications) {
      appsByStatus[a.status] = (appsByStatus[a.status] || 0) + 1;
    }
    const jobsByCategory = {};
    const jobsByLocation = {};
    for (const j of db.internalJobs) {
      const cat = j.category || 'Technology';
      const loc = j.location || 'India';
      jobsByCategory[cat] = (jobsByCategory[cat] || 0) + 1;
      jobsByLocation[loc] = (jobsByLocation[loc] || 0) + 1;
    }
    const totalViews = db.internalJobs.reduce((s, j) => s + (j.views || 0), 0);

    const bucketByDate = (items, field) => {
      const map = {};
      for (const item of items) {
        const d = String(item[field] || '').slice(0, 10);
        if (d) map[d] = (map[d] || 0) + 1;
      }
      return map;
    };

    const configuredProviders = ['CareerHub Direct', 'Remotive', 'Arbeitnow', 'Adzuna', 'JSearch', 'Jooble'];
    const disabled = new Set(settings.disabledJobSources || []);
    const sourcesHealth = configuredProviders.map((name) => ({
      name,
      enabled: !disabled.has(name),
      importedCount: name === 'CareerHub Direct' ? db.internalJobs.length : 0,
      lastSync: new Date().toISOString(),
      status: disabled.has(name) ? 'disabled' : 'healthy'
    }));

    return res.json({
      stats: {
        users: db.users.length,
        candidates: db.users.filter((u) => u.role === 'candidate').length,
        activeCandidates: db.users.filter((u) => u.role === 'candidate' && u.status !== 'suspended').length,
        employers: db.users.filter((u) => u.role === 'employer').length,
        recruiters: db.recruiters.length,
        companies: db.employerCompanies.length,
        verifiedCompanies: db.employerCompanies.filter((c) => c.verificationStatus === 'verified').length,
        pendingVerifications: db.employerCompanies.filter((c) => ['pending', 'pending_review', 'docs_requested'].includes(c.verificationStatus)).length,
        jobs: db.internalJobs.length,
        activeJobs: db.internalJobs.filter((j) => j.status === 'active' || j.status === 'Published').length,
        draftJobs: db.internalJobs.filter((j) => j.status === 'Draft').length,
        pendingJobs: db.internalJobs.filter((j) => j.status === 'Pending Approval').length,
        applications: db.applications.length,
        shortlistedApplications: db.applications.filter((a) => a.status === 'Shortlisted').length,
        interviewsScheduled: db.interviews.filter((i) => i.status === 'Scheduled' || i.status === 'Rescheduled').length,
        openReports: db.jobReports.filter((r) => r.status === 'open' || r.status === 'investigating').length,
        suspendedAccounts: db.users.filter((u) => u.status === 'suspended').length
      },
      trends: {
        registrationsByDay: bucketByDate(db.users, 'createdAt'),
        jobsByDay: bucketByDate(db.internalJobs, 'postedAt'),
        applicationsByDay: bucketByDate(db.applications, 'created_at')
      },
      analytics: {
        appsByStatus,
        jobsByCategory,
        jobsByLocation,
        totalViews,
        conversionRate: totalViews > 0 ? Number(((db.applications.length / totalViews) * 100).toFixed(1)) : 0
      },
      users: db.users.map(platformDb.sanitizeUser),
      companies: db.employerCompanies,
      companyDirectory: companyStore.getAllCompanies(),
      recruiters: db.recruiters,
      jobs: db.internalJobs,
      applications: db.applications.map((a) => ({
        id: a.id,
        job_id: a.job_id,
        title: a.job_snapshot?.title || 'Job',
        company: a.job_snapshot?.company || 'Company',
        candidateName: a.submitted_data?.personal?.fullName || 'Candidate',
        application_type: a.application_type,
        status: a.status,
        applied_at: a.applied_at || a.created_at,
        updated_at: a.updated_at
      })),
      reports: db.jobReports,
      subscriptions: db.subscriptions,
      sourcesHealth,
      adminAnnouncements: (db.adminAnnouncements || []).slice(0, 30),
      settings,
      auditLogs: db.auditLogs.slice(0, 150)
    });
  });

  router.get('/api/admin/users/:id/activity', ...adminAuth, requireAdminPermission('manage_users'), (req, res) => {
    const db = platformDb.getDb();
    const user = platformDb.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const logins = (db.loginHistory || []).filter((l) => l.userId === user.id).slice(0, 10);
    const audits = (db.auditLogs || []).filter((a) => a.targetId === user.id || a.actorId === user.id).slice(0, 15);
    const appsCount = (db.applications || []).filter((a) => a.user_id === user.id).length;
    return res.json({ user: platformDb.sanitizeUser(user), logins, audits, appsCount });
  });

  router.patch('/api/admin/users/:id/status', ...adminAuth, requireAdminPermission('manage_users'), (req, res) => {
    const user = platformDb.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.id === req.user.id) return res.status(400).json({ error: 'Cannot suspend your own admin account.' });
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    user.status = status;
    user.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_USER_STATUS',
      targetType: 'user',
      targetId: user.id,
      details: { status, reason: String(req.body?.reason || '').trim() }
    });
    platformDb.saveDb();
    return res.json({ user: platformDb.sanitizeUser(user) });
  });

  router.patch('/api/admin/companies/:id/verify', ...adminAuth, requireAdminPermission('verify_companies'), (req, res) => {
    const db = platformDb.getDb();
    const company = db.employerCompanies.find((c) => c.id === req.params.id);
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    const allowed = ['verified', 'rejected', 'docs_requested', 'suspended', 'pending'];
    const status = allowed.includes(req.body?.verificationStatus) ? req.body.verificationStatus : 'verified';
    company.verificationStatus = status;
    if (req.body?.reason !== undefined) company.verificationReason = String(req.body.reason || '').trim();
    if (status === 'verified') {
      const dom = extractRootDomain(company.verifiedDomain || company.website);
      if (dom && !dom.includes('vercel.app')) company.verifiedDomain = dom;
      if (req.body?.authorizeInternalApplications === true || company.pendingAuthorizeInternal) {
        company.authorizeInternalApplications = true;
        delete company.pendingAuthorizeInternal;
      }
    } else if (status === 'rejected' || status === 'suspended') {
      company.authorizeInternalApplications = false;
    }
    company.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_COMPANY_VERIFY',
      targetType: 'company',
      targetId: company.id,
      details: { verificationStatus: status, reason: company.verificationReason || '' }
    });
    if (company.ownerUserId) {
      const notif = platformDb.createNotification({
        userId: company.ownerUserId,
        title: `Company Verification: ${status}`,
        message: `${company.officialName} verification status updated to ${status}${company.verificationReason ? ` (${company.verificationReason})` : ''}.`,
        type: status === 'verified' ? 'success' : 'info'
      });
      realtimeHub.emitToUser(company.ownerUserId, 'notification:new', { notification: notif });
    }
    platformDb.saveDb();
    return res.json({ company });
  });

  router.patch('/api/admin/recruiters/:id/status', ...adminAuth, requireAdminPermission('manage_recruiters'), (req, res) => {
    const db = platformDb.getDb();
    const rec = db.recruiters.find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ error: 'Recruiter not found.' });
    rec.status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    if (Array.isArray(req.body?.permissions)) rec.permissions = req.body.permissions;
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_RECRUITER_UPDATE',
      targetType: 'recruiter',
      targetId: rec.id,
      details: { status: rec.status }
    });
    platformDb.saveDb();
    return res.json({ recruiter: rec });
  });

  router.patch('/api/admin/jobs/:id/moderate', ...adminAuth, requireAdminPermission('moderate_jobs'), (req, res) => {
    const db = platformDb.getDb();
    const job = db.internalJobs.find((j) => j.id === req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    const allowed = ['Published', 'Rejected', 'Pending Approval', 'Suspended', 'Expired', 'Closed', 'Paused'];
    if (allowed.includes(req.body?.status)) {
      job.status = req.body.status;
    }
    if (req.body?.moderationReason !== undefined) {
      job.moderationReason = String(req.body.moderationReason || '').trim();
    }
    if (req.body?.featured !== undefined) {
      job.featured = Boolean(req.body.featured);
    }
    job.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_JOB_MODERATE',
      targetType: 'job',
      targetId: job.id,
      details: { status: job.status, featured: job.featured, reason: job.moderationReason || '' }
    });
    if (job.created_by) {
      const notif = platformDb.createNotification({
        userId: job.created_by,
        title: `Job ${job.status}`,
        message: `Your job listing "${job.title}" is now ${job.status}${job.moderationReason ? `: ${job.moderationReason}` : '.'}`,
        type: job.status === 'Published' ? 'success' : 'info'
      });
      realtimeHub.emitToUser(job.created_by, 'job:moderated', { job });
      realtimeHub.emitToUser(job.created_by, 'notification:new', { notification: notif });
    }
    platformDb.saveDb();
    return res.json({ job });
  });

  router.get('/api/admin/applications/:id/events', ...adminAuth, requireAdminPermission('view_applications'), (req, res) => {
    const db = platformDb.getDb();
    const app = db.applications.find((a) => a.id === req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    const events = (db.applicationEvents || []).filter((e) => e.application_id === app.id);
    return res.json({
      application: { id: app.id, status: app.status, title: app.job_snapshot?.title, company: app.job_snapshot?.company },
      events
    });
  });

  router.patch('/api/admin/reports/:id', ...adminAuth, requireAdminPermission('manage_reports'), (req, res) => {
    const db = platformDb.getDb();
    const rep = db.jobReports.find((r) => r.id === req.params.id);
    if (!rep) return res.status(404).json({ error: 'Report not found.' });
    const allowed = ['open', 'investigating', 'resolved', 'dismissed'];
    if (allowed.includes(req.body?.status)) rep.status = req.body.status;
    if (req.body?.assignedTo !== undefined) rep.assignedTo = String(req.body.assignedTo).trim();
    if (req.body?.internalNote !== undefined) rep.internalNote = String(req.body.internalNote).trim();
    if (req.body?.resolutionReason !== undefined) rep.resolutionReason = String(req.body.resolutionReason).trim();
    rep.updatedAt = new Date().toISOString();
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_REPORT_UPDATE',
      targetType: 'report',
      targetId: rep.id,
      details: { status: rep.status, resolutionReason: rep.resolutionReason || '' }
    });
    platformDb.saveDb();
    return res.json({ report: rep });
  });

  router.post('/api/admin/company-directory', ...adminAuth, requireAdminPermission('manage_directory'), (req, res) => {
    const { display_name, industry, website, logo_url, aliases } = req.body || {};
    if (!display_name) return res.status(400).json({ error: 'Company display_name is required.' });
    const created = companyStore.upsertDiscoveredCompany({
      name: String(display_name).trim(),
      industry: String(industry || 'Technology').trim(),
      website: String(website || '').trim(),
      logo_url: String(logo_url || '').trim(),
      aliases: Array.isArray(aliases) ? aliases : [],
      data_source: 'admin_directory'
    });
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_DIRECTORY_COMPANY_ADDED',
      targetType: 'company_directory',
      targetId: created?.company_id || display_name,
      details: { display_name }
    });
    platformDb.saveDb();
    return res.status(201).json({ company: created });
  });

  router.post('/api/admin/company-directory/merge', ...adminAuth, requireAdminPermission('manage_directory'), (req, res) => {
    const { sourceId, targetId } = req.body || {};
    const merged = companyStore.mergeCompanies(sourceId, targetId);
    if (!merged) return res.status(400).json({ error: 'Invalid sourceId or targetId for merge.' });
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_COMPANY_MERGE',
      targetType: 'company_directory',
      targetId,
      details: { sourceId, targetId }
    });
    platformDb.saveDb();
    return res.json(merged);
  });

  router.patch('/api/admin/company-directory/:id', ...adminAuth, requireAdminPermission('manage_directory'), (req, res) => {
    const updated = companyStore.updateDirectoryCompany(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Directory company not found.' });
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_COMPANY_DIRECTORY_UPDATE',
      targetType: 'company_directory',
      targetId: req.params.id,
      details: { display_name: updated.display_name, aliases: updated.aliases }
    });
    platformDb.saveDb();
    return res.json({ company: updated });
  });

  router.patch('/api/admin/sources/:name', ...adminAuth, requireAdminPermission('manage_sources'), (req, res) => {
    const db = platformDb.getDb();
    const settings = ensurePlatformSettings(db);
    const name = String(req.params.name || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const set = new Set(settings.disabledJobSources || []);
    if (enabled) set.delete(name);
    else set.add(name);
    settings.disabledJobSources = [...set];
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_SOURCE_TOGGLE',
      targetType: 'job_source',
      targetId: name,
      details: { enabled }
    });
    platformDb.saveDb();
    return res.json({ name, enabled, disabledJobSources: settings.disabledJobSources });
  });

  router.post('/api/admin/notifications/broadcast', ...adminAuth, requireAdminPermission('send_notifications'), (req, res) => {
    const db = platformDb.getDb();
    const { title, message, targetRole = 'all' } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: 'Notification title and message are required.' });
    const recipients = db.users.filter((u) => u.status !== 'suspended' && (targetRole === 'all' || u.role === targetRole));
    let delivered = 0;
    for (const u of recipients) {
      const notif = platformDb.createNotification({ userId: u.id, title: String(title).trim(), message: String(message).trim(), type: 'info' });
      realtimeHub.emitToUser(u.id, 'notification:new', { notification: notif });
      delivered += 1;
    }
    db.adminAnnouncements = db.adminAnnouncements || [];
    const record = {
      id: platformDb.uid('ann'),
      title: String(title).trim(),
      message: String(message).trim(),
      targetRole,
      sentBy: req.user.id,
      deliveredCount: delivered,
      failedCount: 0,
      status: 'sent',
      createdAt: new Date().toISOString()
    };
    db.adminAnnouncements.unshift(record);
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_NOTIFICATION_BROADCAST',
      targetType: 'notification',
      targetId: record.id,
      details: { targetRole, delivered }
    });
    platformDb.saveDb();
    return res.status(201).json({ announcement: record });
  });

  router.put('/api/admin/settings', ...adminAuth, requireAdminPermission('manage_settings'), (req, res) => {
    const db = platformDb.getDb();
    const settings = ensurePlatformSettings(db);
    const b = req.body || {};
    if (b.platformName) settings.platformName = String(b.platformName).trim();
    if (b.requireJobApproval !== undefined) settings.requireJobApproval = Boolean(b.requireJobApproval);
    if (b.allowPublicRegistration !== undefined) settings.allowPublicRegistration = Boolean(b.allowPublicRegistration);
    if (b.requireCompanyVerification !== undefined) settings.requireCompanyVerification = Boolean(b.requireCompanyVerification);
    if (b.jobExpirationDays !== undefined) settings.jobExpirationDays = Math.max(1, Number(b.jobExpirationDays || 45));
    if (b.maintenanceMode !== undefined) settings.maintenanceMode = Boolean(b.maintenanceMode);
    if (b.featuredJobPriceInr !== undefined) settings.featuredJobPriceInr = Math.max(99, Number(b.featuredJobPriceInr || 499));
    if (Array.isArray(b.subscriptionPlans)) settings.subscriptionPlans = b.subscriptionPlans;
    if (Array.isArray(b.disabledJobSources)) settings.disabledJobSources = b.disabledJobSources;
    const listFields = ['categories', 'jobRoles', 'skills', 'experienceLevels', 'employmentTypes', 'workModes', 'educationQualifications', 'locations'];
    for (const lf of listFields) {
      if (Array.isArray(b[lf])) settings[lf] = b[lf].map((s) => String(s).trim()).filter(Boolean);
    }
    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.effectiveAdminRole,
      action: 'ADMIN_SETTINGS_UPDATE',
      targetType: 'settings',
      targetId: 'platform',
      details: { platformName: settings.platformName, requireJobApproval: settings.requireJobApproval, maintenanceMode: settings.maintenanceMode }
    });
    platformDb.saveDb();
    return res.json({ settings });
  });

  // ====== AI CAREER INTELLIGENCE ======
  router.get('/api/jobs/:id/match', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const profile = platformDb.getProfile(req.user.id);
    const allJobs = getActiveCanonicalJobs(db);
    const job = allJobs.find((j) => String(j.id) === String(req.params.id)) || {
      id: req.params.id,
      title: req.query.title || 'Role',
      tags: String(req.query.tags || '').split(',').map((s) => s.trim()).filter(Boolean),
      location: req.query.location || 'India',
      experienceLevel: req.query.experienceLevel || '1–3 Years',
      education: req.query.education || 'Any Qualification'
    };
    return res.json({ job, match: aiEngine.computeExplainableJobMatch(profile, job) });
  });

  router.post('/api/ai/parse-resume', requireAuth, (req, res) => {
    const { text } = req.body || {};
    if (!text) return res.status(400).json({ error: 'Resume text is required for parsing.' });
    return res.json({ parsed: aiEngine.extractResumeSuggestions(text) });
  });

  router.post('/api/ai/analyze-resume', requireAuth, (req, res) => {
    try {
      const { fileName, mimeType, fileBase64, text, jobDescription } = req.body || {};
      let extractedText = String(text || '').trim();
      if (!extractedText && fileBase64) {
        const cleanB64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleanB64, 'base64');
        if (buffer.length > 5 * 1024 * 1024) {
          return res.status(400).json({ error: 'Resume file exceeds 5 MB limit.' });
        }
        extractedText = aiEngine.extractTextFromUploadedResume({
          buffer,
          mimetype: String(mimeType || ''),
          originalname: String(fileName || 'resume.pdf')
        });
      }
      if (!extractedText || extractedText.length < 20) {
        return res.status(422).json({
          error: 'Could not extract readable text from this file (it may be scanned/encrypted). Upload a text-based PDF, DOCX, TXT, or paste resume text.'
        });
      }
      const analysis = aiEngine.analyzeResume({
        text: extractedText,
        jobDescription: String(jobDescription || '')
      });
      return res.json({
        fileName: fileName || 'Pasted Resume',
        extractedLength: extractedText.length,
        analysis
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message || 'Resume analysis failed.' });
    }
  });

  router.post('/api/ai/interview-prep', requireAuth, async (req, res) => {
    try {
      const profile = platformDb.getProfile(req.user.id);
      const { jobTitle, experienceLevel, interviewType, difficulty, count } = req.body || {};
      const result = await aiEngine.generateAiInterviewQuestions({
        role: jobTitle || 'Software Engineer',
        experienceLevel: experienceLevel || profile?.experience?.level || '1–3 Years',
        interviewType: interviewType || 'Technical',
        difficulty: difficulty || 'Medium',
        count: count || 5,
        profile
      });
      return res.json(result);
    } catch (err) {
      return res.status(err.status || 500).json({
        error: err.message || 'Failed to generate interview questions.',
        code: err.code || 'AI_ERROR'
      });
    }
  });

  router.post('/api/ai/interview-evaluate', requireAuth, async (req, res) => {
    try {
      const profile = platformDb.getProfile(req.user.id);
      const { jobTitle, interviewType, difficulty, question, answer } = req.body || {};
      const result = await aiEngine.evaluateAiInterviewAnswer({
        role: jobTitle || 'Software Engineer',
        interviewType: interviewType || 'Technical',
        difficulty: difficulty || 'Medium',
        question,
        answer,
        profile
      });
      return res.json(result);
    } catch (err) {
      return res.status(err.status || 500).json({
        error: err.message || 'Failed to evaluate interview answer.',
        code: err.code || 'AI_ERROR'
      });
    }
  });

  router.get('/api/ai/career-copilot', requireAuth, (req, res) => {
    const db = platformDb.getDb();
    const profile = platformDb.getProfile(req.user.id);
    const roleFilter = String(req.query.role || '').trim();
    const jobs = getActiveCanonicalJobs(db);
    const intelligence = aiEngine.buildCareerCopilotIntelligence(profile, jobs, { roleFilter });
    return res.json({
      ...intelligence,
      aiProvider: aiEngine.getAiProviderStatus()
    });
  });

  // ====== PERSONALIZED WELCOME FEEDBACK & ADMIN EMAIL SCHEDULER ======
  router.get('/api/feedback/verify', (req, res) => {
    const token = String(req.query.token || '').trim();
    const verified = emailScheduler.verifyFeedbackToken(token);
    if (!verified) {
      return res.status(400).json({ valid: false, error: 'Feedback link is invalid or expired.' });
    }
    const user = platformDb.findUserById(verified.uid);
    return res.json({
      valid: true,
      userName: user?.name || 'there'
    });
  });

  router.post('/api/feedback', async (req, res) => {
    try {
      const { token, rating, liked, improvement, comment } = req.body || {};
      const record = await emailScheduler.submitFeedback({ token, rating, liked, improvement, comment });
      return res.status(201).json({
        ok: true,
        feedbackId: record.id,
        message: 'Thank you for sharing your feedback!'
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Could not submit feedback.' });
    }
  });

  router.get('/api/admin/email-scheduler', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const data = await emailScheduler.getAdminOverview();
      return res.json(data);
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Failed to load email scheduler.' });
    }
  });

  router.post('/api/admin/email-scheduler/run', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const summary = await emailScheduler.processDueEmails();
      return res.json({ ok: true, summary });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Scheduler run failed.' });
    }
  });

  router.post('/api/admin/email-scheduler/:id/cancel', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const updated = await emailScheduler.cancelScheduledEmail(req.params.id);
      if (!updated) return res.status(404).json({ error: 'Scheduled email not found.' });
      return res.json({ ok: true, email: updated });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Could not cancel scheduled email.' });
    }
  });

  // Public company profile route (/companies/:slug)
  router.get('/companies/:slug', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'company.html'));
  });

  return router;
}

module.exports = createMarketplaceRouter;

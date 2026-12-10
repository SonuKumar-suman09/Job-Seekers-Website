const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const storageAdapter = require('./storageAdapter');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL
    ? path.join('/tmp', 'careerhub-data')
    : path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'platform-db.json');
const RESUME_DIR = storageAdapter.getBaseDir();

const APPLICATION_STATUSES = [
  'Saved',
  'Not Applied',
  'In Progress',
  'External Pending',
  'Applied',
  'Draft',
  'Submitted',
  'Pending',
  'Under Review',
  'Shortlisted',
  'Assessment',
  'Interview',
  'Interview Scheduled',
  'Interview Completed',
  'Selected',
  'Rejected',
  'Withdrawn',
  'Closed'
];

const SEED_INTERNAL_JOBS = [
  {
    id: 'int-careerhub-sde-1',
    title: 'Software Engineer (Full Stack - React & Node.js)',
    company_id: 'cmp-careerhub-labs',
    company: 'CareerHub Labs',
    logo: 'https://www.google.com/s2/favicons?domain=github.com&sz=128',
    location: 'Bengaluru, Karnataka (Hybrid)',
    type: 'Full-Time',
    employmentType: 'Full-time',
    workMode: 'Hybrid',
    experienceLevel: '1–3 Years',
    salary: '₹12–20 LPA',
    salaryLpa: 16,
    category: 'Technology',
    education: 'B.Tech / B.E. / MCA',
    tags: ['React', 'Node.js', 'PostgreSQL', 'TypeScript', 'REST APIs'],
    description: 'Build high-scale job discovery, real-time application tracking, and candidate intelligence features for India’s fastest-growing career platform.',
    fullDescription: 'Join CareerHub Labs in Bengaluru to architect real-time SaaS workflows, SSE event pipelines, search indexing, and responsive UI components. You will collaborate directly with product & platform engineers.',
    companyWebsite: 'https://job-seekers-website.vercel.app',
    applyLink: '',
    source: 'CareerHub Direct',
    application_type: 'internal',
    status: 'active',
    isRemote: false,
    isLive: true,
    postedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
  },
  {
    id: 'int-careerhub-ai-2',
    title: 'Generative AI & Agentic Systems Engineer',
    company_id: 'cmp-careerhub-labs',
    company: 'CareerHub Labs',
    logo: 'https://www.google.com/s2/favicons?domain=github.com&sz=128',
    location: 'Remote India',
    type: 'Full-Time',
    employmentType: 'Full-time',
    workMode: 'Remote',
    experienceLevel: '0–2 Years',
    salary: '₹14–24 LPA',
    salaryLpa: 18,
    category: 'Technology',
    education: 'B.Tech / M.Tech / B.Sc',
    tags: ['Python', 'LLMs', 'RAG', 'Node.js', 'Vector Search'],
    description: 'Design intelligent resume-to-role matching, semantic company discovery, and automated interview prep assistants.',
    fullDescription: 'Work on LLM evaluation, structured extraction, semantic search, and low-latency inference pipelines powering CareerHub.',
    companyWebsite: 'https://job-seekers-website.vercel.app',
    applyLink: '',
    source: 'CareerHub Direct',
    application_type: 'internal',
    status: 'active',
    isRemote: true,
    isLive: true,
    postedAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString()
  },
  {
    id: 'int-finscale-intern-3',
    title: 'Backend Engineering Intern (Fresher / 2026 Grad)',
    company_id: 'cmp-finscale',
    company: 'FinScale Technologies',
    logo: 'https://www.google.com/s2/favicons?domain=stripe.com&sz=128',
    location: 'Noida, Uttar Pradesh',
    type: 'Internship',
    employmentType: 'Internship',
    workMode: 'Work from Office',
    experienceLevel: 'Fresher',
    salary: '₹35,000 / month',
    salaryLpa: 4.2,
    category: 'Finance',
    education: 'B.Tech / BCA / MCA',
    tags: ['Node.js', 'Java', 'SQL', 'APIs', 'Git'],
    description: '6-month paid engineering internship with PPO conversion opportunity for final-year students and freshers.',
    fullDescription: 'Hands-on mentorship building payment reconciliation APIs, webhook consumers, and automated test suites.',
    companyWebsite: 'https://job-seekers-website.vercel.app',
    applyLink: '',
    source: 'CareerHub Direct',
    application_type: 'internal',
    status: 'active',
    isRemote: false,
    isLive: true,
    postedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString()
  },
  {
    id: 'int-cloudpulse-da-4',
    title: 'Data Analyst (SQL, Power BI & Python)',
    company_id: 'cmp-cloudpulse',
    company: 'CloudPulse Analytics',
    logo: 'https://www.google.com/s2/favicons?domain=databricks.com&sz=128',
    location: 'Hyderabad, Telangana (Hybrid)',
    type: 'Full-Time',
    employmentType: 'Full-time',
    workMode: 'Hybrid',
    experienceLevel: '0–1 Years',
    salary: '₹6–10 LPA',
    salaryLpa: 8,
    category: 'Technology',
    education: 'Any Qualification',
    tags: ['SQL', 'Power BI', 'Python', 'Excel', 'Analytics'],
    description: 'Analyze hiring funnels, candidate conversion metrics, and regional salary benchmarks across India.',
    fullDescription: 'Build executive dashboards in Power BI, write optimized SQL queries, and automate weekly insights in Python.',
    companyWebsite: 'https://job-seekers-website.vercel.app',
    applyLink: '',
    source: 'CareerHub Direct',
    application_type: 'internal',
    status: 'active',
    isRemote: false,
    isLive: true,
    postedAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString()
  }
];

const SEED_EMPLOYER_COMPANIES = [
  {
    id: 'cmp-careerhub-labs',
    slug: 'careerhub-labs',
    officialName: 'CareerHub Labs Pvt Ltd',
    logoUrl: 'https://www.google.com/s2/favicons?domain=github.com&sz=128',
    coverUrl: '',
    website: 'https://job-seekers-website.vercel.app',
    industry: 'HR Tech & AI SaaS',
    size: '51-200',
    headquarters: 'Bengaluru, Karnataka',
    foundedYear: '2024',
    about: 'Building India’s intelligent job discovery and real-time application tracking marketplace.',
    description: 'CareerHub Labs connects Indian tech talent with verified employers through transparent hiring pipelines.',
    technologies: ['React', 'Node.js', 'PostgreSQL', 'TypeScript', 'AI/RAG'],
    benefits: ['Hybrid Work', 'Health Insurance', 'Learning Budget', 'ESOPs'],
    socialLinks: { linkedin: 'https://www.linkedin.com/in/sonukumarsuman09/' },
    officeLocations: ['Bengaluru', 'Remote India'],
    contactEmail: 'careers@careerhub.in',
    contactPhone: '+91 80 4000 1000',
    verificationStatus: 'verified',
    ownerUserId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'cmp-finscale',
    slug: 'finscale-technologies',
    officialName: 'FinScale Technologies Pvt Ltd',
    logoUrl: 'https://www.google.com/s2/favicons?domain=stripe.com&sz=128',
    coverUrl: '',
    website: 'https://job-seekers-website.vercel.app',
    industry: 'FinTech & Payments',
    size: '201-500',
    headquarters: 'Noida, Uttar Pradesh',
    foundedYear: '2021',
    about: 'High-throughput payment reconciliation and UPI infrastructure for Indian enterprises.',
    description: 'FinScale powers real-time settlement APIs across India.',
    technologies: ['Java', 'Node.js', 'Kafka', 'PostgreSQL'],
    benefits: ['PPO for Interns', 'Flexible Hours', 'Medical Cover'],
    socialLinks: {},
    officeLocations: ['Noida', 'Gurugram'],
    contactEmail: 'talent@finscale.in',
    contactPhone: '',
    verificationStatus: 'verified',
    ownerUserId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'cmp-cloudpulse',
    slug: 'cloudpulse-analytics',
    officialName: 'CloudPulse Analytics India',
    logoUrl: 'https://www.google.com/s2/favicons?domain=databricks.com&sz=128',
    coverUrl: '',
    website: 'https://job-seekers-website.vercel.app',
    industry: 'Data & Analytics',
    size: '51-200',
    headquarters: 'Hyderabad, Telangana',
    foundedYear: '2022',
    about: 'Enterprise BI, Power BI, and cloud data warehouse consulting.',
    description: 'CloudPulse delivers modern analytics pipelines for high-growth startups.',
    technologies: ['Python', 'SQL', 'Power BI', 'Snowflake'],
    benefits: ['Hybrid Work', 'Annual Bonus'],
    socialLinks: {},
    officeLocations: ['Hyderabad'],
    contactEmail: 'jobs@cloudpulse.in',
    contactPhone: '',
    verificationStatus: 'verified',
    ownerUserId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
];

function createEmptyDb() {
  return {
    users: [],
    userProfiles: [],
    resumes: [],
    internalJobs: [...SEED_INTERNAL_JOBS],
    employerCompanies: [...SEED_EMPLOYER_COMPANIES],
    companyMembers: [],
    applications: [],
    applicationEvents: [],
    applicationNotes: [],
    interviews: [],
    assessments: [],
    assessmentSubmissions: [],
    conversations: [],
    messages: [],
    subscriptions: [],
    paymentMethods: [],
    payments: [],
    jobReports: [],
    loginHistory: [],
    passwordResets: [],
    notifications: [],
    adminAnnouncements: [],
    savedJobs: [],
    recruiters: [],
    auditLogs: [],
    scheduledEmails: [],
    userFeedback: [],
    emailActivityLogs: []
  };
}

let db = createEmptyDb();

function ensureDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(RESUME_DIR)) fs.mkdirSync(RESUME_DIR, { recursive: true });
  } catch {
    // Ignore read-only FS errors
  }
}

function loadDb() {
  ensureDirs();
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      db = {
        ...createEmptyDb(),
        ...parsed,
        internalJobs: Array.isArray(parsed.internalJobs) && parsed.internalJobs.length
          ? parsed.internalJobs
          : [...SEED_INTERNAL_JOBS],
        employerCompanies: Array.isArray(parsed.employerCompanies) && parsed.employerCompanies.length
          ? parsed.employerCompanies
          : [...SEED_EMPLOYER_COMPANIES]
      };
      return;
    }
  } catch (err) {
    console.warn('[PlatformDB] Failed to load platform-db.json, starting fresh:', err.message);
  }
  db = createEmptyDb();
  saveDb();
}

function saveDb() {
  ensureDirs();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // Serverless fallback: keep in memory
  }
  try {
    const pgPool = require('./pgPool');
    if (pgPool.isConfigured()) {
      require('./pgSyncBridge').syncPlatformDbAsync(db);
    }
  } catch {}
}

loadDb();

function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function generateApplicationId() {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APP-${ymd}-${rand}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

// ====== USERS & AUTH ======
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function findUserByEmail(email) {
  const norm = String(email || '').trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === norm) || null;
}

function findUserById(id) {
  return db.users.find((u) => u.id === String(id)) || null;
}

function upsertGoogleUser({ sub, email, name, picture }) {
  const now = new Date().toISOString();
  let user = findUserById(sub) || findUserByEmail(email);
  if (!user) {
    user = {
      id: String(sub),
      name: String(name || email.split('@')[0]),
      email: String(email).toLowerCase(),
      phone: '',
      picture: picture || '',
      role: 'candidate',
      companyId: null,
      provider: 'google',
      passwordHash: null,
      profile_data: {},
      createdAt: now,
      updatedAt: now
    };
    db.users.push(user);
    ensureProfileForUser(user);
    saveDb();
  } else {
    user.name = name || user.name;
    user.picture = picture || user.picture;
    user.updatedAt = now;
    saveDb();
  }
  return sanitizeUser(user);
}

function registerLocalUser({ name, email, password, phone = '', role = 'candidate', companyId = null, companyName = '' }) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail || !normEmail.includes('@')) throw new Error('Valid email is required.');
  if (!password || String(password).length < 6) throw new Error('Password must be at least 6 characters.');
  if (findUserByEmail(normEmail)) throw new Error('An account with this email already exists.');

  const allowedRoles = ['candidate', 'employer', 'recruiter'];
  if (role === 'admin') {
    throw new Error('Admin role cannot be selected during public registration.');
  }
  const safeRole = allowedRoles.includes(role) ? role : 'candidate';
  const now = new Date().toISOString();
  const user = {
    id: uid('usr'),
    name: String(name || normEmail.split('@')[0]).trim(),
    email: normEmail,
    phone: String(phone || '').trim(),
    picture: '',
    role: safeRole,
    status: 'active',
    emailVerified: false,
    companyId: (safeRole === 'recruiter' || safeRole === 'employer') ? (companyId || 'cmp-careerhub-labs') : null,
    provider: 'local',
    passwordHash: hashPassword(password),
    profile_data: {},
    createdAt: now,
    updatedAt: now
  };
  db.users.push(user);

  if (safeRole === 'recruiter' || safeRole === 'employer') {
    db.recruiters.push({
      id: uid('rec'),
      user_id: user.id,
      company_id: user.companyId,
      company_name: companyName || 'CareerHub Labs',
      status: 'active',
      permissions: ['create_job', 'review_applications', 'update_status', 'schedule_interview'],
      created_at: now
    });
  }

  ensureProfileForUser(user);
  saveDb();
  return sanitizeUser(user);
}

function authenticateLocalUser(email, password) {
  const user = findUserByEmail(email);
  if (!user || !user.passwordHash) return null;
  if (user.status === 'suspended') {
    const err = new Error('This account has been suspended by an administrator.');
    err.code = 'ACCOUNT_SUSPENDED';
    throw err;
  }
  if (!verifyPassword(password, user.passwordHash)) return null;
  return sanitizeUser(user);
}

// ====== USER PROFILES ======
function ensureProfileForUser(user) {
  let profile = db.userProfiles.find((p) => p.user_id === user.id);
  if (!profile) {
    profile = {
      id: uid('prof'),
      user_id: user.id,
      fullName: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      location: '',
      linkedin: '',
      github: '',
      portfolio: '',
      education: {
        highestQualification: '',
        university: '',
        graduationYear: '',
        degree: '',
        specialization: '',
        cgpa: ''
      },
      skills: [],
      experience: {
        level: 'Fresher',
        employmentStatus: 'Actively Looking',
        previousInternship: '',
        currentSalary: '',
        expectedSalary: '',
        noticePeriod: 'Immediate'
      },
      social_links: {
        linkedin: '',
        github: '',
        portfolio: ''
      },
      defaultCoverLetter: '',
      notificationPreferences: {
        inApp: true,
        email: false
      },
      updated_at: new Date().toISOString()
    };
    db.userProfiles.push(profile);
  }
  return profile;
}

function getProfile(userId, sessionUser = null) {
  let user = findUserById(userId);
  if (!user && sessionUser) {
    user = upsertGoogleUser(sessionUser);
  }
  if (!user) return null;
  return ensureProfileForUser(user);
}

function updateProfile(userId, patch, sessionUser = null) {
  const profile = getProfile(userId, sessionUser);
  if (!profile) throw new Error('User not found.');
  const user = findUserById(userId);

  const str = (v) => (v === undefined ? undefined : String(v || '').trim());
  if (patch.fullName !== undefined) {
    profile.fullName = str(patch.fullName);
    if (user && profile.fullName) user.name = profile.fullName;
  }
  if (patch.phone !== undefined) {
    profile.phone = str(patch.phone);
    if (user) user.phone = profile.phone;
  }
  if (patch.location !== undefined) profile.location = str(patch.location);
  if (patch.linkedin !== undefined) {
    profile.linkedin = str(patch.linkedin);
    profile.social_links.linkedin = profile.linkedin;
  }
  if (patch.github !== undefined) {
    profile.github = str(patch.github);
    profile.social_links.github = profile.github;
  }
  if (patch.portfolio !== undefined) {
    profile.portfolio = str(patch.portfolio);
    profile.social_links.portfolio = profile.portfolio;
  }
  if (patch.defaultCoverLetter !== undefined) {
    profile.defaultCoverLetter = String(patch.defaultCoverLetter || '').slice(0, 5000);
  }
  if (Array.isArray(patch.skills)) {
    profile.skills = [...new Set(patch.skills.map((s) => String(s || '').trim()).filter(Boolean))].slice(0, 40);
  }
  if (patch.education && typeof patch.education === 'object') {
    profile.education = { ...profile.education, ...patch.education };
  }
  if (patch.experience && typeof patch.experience === 'object') {
    profile.experience = { ...profile.experience, ...patch.experience };
  }
  if (patch.social_links && typeof patch.social_links === 'object') {
    profile.social_links = { ...profile.social_links, ...patch.social_links };
    profile.linkedin = profile.social_links.linkedin || profile.linkedin;
    profile.github = profile.social_links.github || profile.github;
    profile.portfolio = profile.social_links.portfolio || profile.portfolio;
  }
  if (patch.notificationPreferences && typeof patch.notificationPreferences === 'object') {
    profile.notificationPreferences = { ...profile.notificationPreferences, ...patch.notificationPreferences };
  }

  profile.updated_at = new Date().toISOString();
  if (user) user.updatedAt = profile.updated_at;
  saveDb();
  return profile;
}

// ====== RESUMES (PRIVATE STORAGE + SIGNED URLS) ======
const ALLOWED_RESUME_EXTENSIONS = new Set(['.pdf', '.docx', '.doc']);
const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

function saveResume({ userId, fileName, fileType, buffer: rawBuffer, base64Content, makeDefault = false }) {
  const cleanName = path.basename(String(fileName || 'resume.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(cleanName).toLowerCase();
  if (!ALLOWED_RESUME_EXTENSIONS.has(ext)) {
    throw new Error('Only PDF, DOC, and DOCX resume files are allowed.');
  }

  let buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : null;
  if (!buffer) {
    const rawB64 = String(base64Content || '').replace(/^data:[^;]+;base64,/, '');
    buffer = Buffer.from(rawB64, 'base64');
  }
  if (!buffer || !buffer.length) throw new Error('Resume file is empty.');
  if (buffer.length > MAX_RESUME_BYTES) throw new Error('Resume exceeds 5 MB size limit.');

  // Validate actual file signature (magic bytes), not just extension
  if (ext === '.pdf' && buffer.slice(0, 4).toString('utf8') !== '%PDF') {
    throw new Error('Invalid PDF file signature.');
  }
  if (ext === '.docx' && !(buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04)) {
    throw new Error('Invalid DOCX file signature.');
  }
  if (ext === '.doc') {
    const isOle2 = buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
    const isRtf = buffer.slice(0, 5).toString('utf8') === '{\\rtf';
    if (!isOle2 && !isRtf) {
      throw new Error('Invalid DOC file signature.');
    }
  }

  ensureDirs();
  const id = uid('res');
  const storageKey = `${userId}_${id}${ext}`;
  storageAdapter.putObject(storageKey, buffer);

  try {
    const userResumes = db.resumes.filter((r) => r.user_id === userId);
    const shouldDefault = makeDefault || userResumes.length === 0;
    if (shouldDefault) {
      userResumes.forEach((r) => { r.is_default = false; });
    }

    const defaultMime = ext === '.pdf'
      ? 'application/pdf'
      : ext === '.doc'
        ? 'application/msword'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    const record = {
      id,
      user_id: userId,
      file_name: cleanName,
      file_type: String(fileType || defaultMime),
      file_size: buffer.length,
      storage_key: storageKey,
      is_default: shouldDefault,
      created_at: new Date().toISOString()
    };
    db.resumes.unshift(record);
    saveDb();
    return record;
  } catch (err) {
    storageAdapter.deleteObject(storageKey);
    throw err;
  }
}

function listResumesForUser(userId) {
  return db.resumes.filter((r) => r.user_id === userId);
}

function getResumeById(resumeId) {
  return db.resumes.find((r) => r.id === resumeId) || null;
}

function setDefaultResume(userId, resumeId) {
  const target = db.resumes.find((r) => r.id === resumeId && r.user_id === userId);
  if (!target) throw new Error('Resume not found.');
  db.resumes.filter((r) => r.user_id === userId).forEach((r) => {
    r.is_default = r.id === resumeId;
  });
  saveDb();
  return target;
}

function deleteResume(userId, resumeId) {
  const idx = db.resumes.findIndex((r) => r.id === resumeId && r.user_id === userId);
  if (idx === -1) throw new Error('Resume not found.');
  const [removed] = db.resumes.splice(idx, 1);
  storageAdapter.deleteObject(removed.storage_key);
  saveDb();
  return removed;
}

function getResumeFileBuffer(resume) {
  return storageAdapter.getObject(resume.storage_key);
}

function createSignedResumeToken(resumeId, userId, secret, ttlSeconds = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ resumeId, userId, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedResumeToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

// ====== INTERNAL JOBS ======
function listInternalJobs({ includeInactive = false } = {}) {
  return db.internalJobs.filter((j) => includeInactive || j.status === 'active' || j.status === 'Published');
}

function createInternalJob({ title, company, company_id, location, type, workMode, experienceLevel, salary, category, tags, description, createdBy }) {
  if (!title || !company || !location || !description) {
    throw new Error('Title, company, location, and description are required.');
  }
  const job = {
    id: uid('int'),
    title: String(title).trim(),
    company_id: company_id || `cmp-${String(company).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    company: String(company).trim(),
    logo: '',
    location: String(location).trim(),
    type: type || 'Full-Time',
    employmentType: type || 'Full-time',
    workMode: workMode || 'Work from Office',
    experienceLevel: experienceLevel || '1–3 Years',
    salary: salary || 'Not Disclosed',
    salaryLpa: null,
    category: category || 'Technology',
    education: 'Any Qualification',
    tags: Array.isArray(tags) ? tags : String(tags || '').split(',').map((s) => s.trim()).filter(Boolean),
    description: String(description).trim().slice(0, 260),
    fullDescription: String(description).trim(),
    companyWebsite: '',
    applyLink: '',
    source: 'CareerHub Direct',
    application_type: 'internal',
    status: 'active',
    created_by: createdBy,
    isRemote: String(workMode || '').toLowerCase() === 'remote',
    isLive: true,
    postedAt: new Date().toISOString()
  };
  db.internalJobs.unshift(job);
  saveDb();
  return job;
}

// ====== SAVED JOBS ======
function listSavedJobs(userId) {
  return db.savedJobs.filter((s) => s.user_id === userId);
}

function toggleSavedJob(userId, jobId, jobSnapshot = {}) {
  const idx = db.savedJobs.findIndex((s) => s.user_id === userId && String(s.job_id) === String(jobId));
  if (idx !== -1) {
    db.savedJobs.splice(idx, 1);
    saveDb();
    return { saved: false };
  }
  const entry = {
    id: uid('sav'),
    user_id: userId,
    job_id: String(jobId),
    job_snapshot: jobSnapshot,
    created_at: new Date().toISOString()
  };
  db.savedJobs.unshift(entry);
  saveDb();
  return { saved: true, entry };
}

// ====== APPLICATIONS & TIMELINE EVENTS ======
function addApplicationEvent(applicationId, previousStatus, newStatus, description, updateSource, notes = '') {
  const evt = {
    id: uid('evt'),
    application_id: applicationId,
    previous_status: previousStatus || null,
    new_status: newStatus,
    description,
    update_source: updateSource,
    notes: String(notes || '').trim(),
    created_at: new Date().toISOString()
  };
  db.applicationEvents.push(evt);
  return evt;
}

function createNotification({ userId, applicationId = null, title, message, type = 'info' }) {
  const notif = {
    id: uid('ntf'),
    user_id: userId,
    application_id: applicationId,
    title,
    message,
    type,
    is_read: false,
    created_at: new Date().toISOString()
  };
  db.notifications.unshift(notif);
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
  return notif;
}

function recordAuditLog({ actorId, action, targetType, targetId, details = {} }) {
  db.auditLogs.unshift({
    id: uid('aud'),
    actor_id: actorId,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
    created_at: new Date().toISOString()
  });
  if (db.auditLogs.length > 1000) db.auditLogs = db.auditLogs.slice(0, 1000);
}

function saveDraftOrSubmitApplication({
  userId,
  jobId,
  companyId = null,
  employerId = null,
  jobSnapshot,
  applicationType = 'internal',
  applicationMethod = '',
  applicationSource = 'careerhub',
  authorizationStatus = 'verified',
  externalApplicationUrl = '',
  atsProvider = '',
  atsApplicationId = '',
  submissionReference = '',
  submissionConfirmationType = '',
  coverLetter = '',
  resumeId = null,
  submittedData = {},
  isDraft = false
}) {
  if (!jobId) throw new Error('jobId is required.');

  // Prevent duplicate active applications
  const existingActive = db.applications.find(
    (a) => a.user_id === userId && String(a.job_id) === String(jobId) && !['Draft', 'In Progress', 'Not Applied', 'Withdrawn'].includes(a.status)
  );
  if (existingActive) {
    const err = new Error('You have already applied to this job.');
    err.code = 'DUPLICATE_APPLICATION';
    err.existingApplicationId = existingActive.id;
    throw err;
  }

  const isDirectSubmission = applicationType === 'internal' || applicationMethod === 'careerhub_direct' || applicationMethod === 'ats_direct';

  // Validate required fields on final direct submission
  if (!isDraft && isDirectSubmission) {
    const personal = submittedData.personal || {};
    if (!personal.fullName || !personal.email || !personal.phone) {
      throw new Error('Full Name, Email Address, and Phone Number are required.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personal.email).trim())) {
      throw new Error('Please enter a valid email address.');
    }
    if (String(personal.phone).replace(/\D/g, '').length < 8) {
      throw new Error('Please enter a valid phone number.');
    }
    if (!submittedData.consentAccepted) {
      throw new Error('You must accept the declaration checkbox before submitting.');
    }
    if (!resumeId) {
      throw new Error('Please upload or select a resume before submitting.');
    }
    const resume = getResumeById(resumeId);
    if (!resume || resume.user_id !== userId) {
      throw new Error('Selected resume is invalid or unauthorized.');
    }
  }

  const now = new Date().toISOString();
  const resolvedMethod = applicationMethod || (applicationType === 'external' ? 'official_website' : 'careerhub_direct');
  const targetStatus = isDraft
    ? 'Draft'
    : (applicationType === 'external' || resolvedMethod === 'official_website' ? 'External Pending' : 'Applied');
  const resolvedConfirmType = submissionConfirmationType || (
    targetStatus === 'External Pending'
      ? 'Pending User Confirmation'
      : (atsProvider && atsProvider !== 'careerhub' ? 'ATS Confirmed' : 'CareerHub Direct')
  );

  // Update existing draft if present
  let app = db.applications.find(
    (a) => a.user_id === userId && String(a.job_id) === String(jobId) && (a.status === 'Draft' || a.status === 'In Progress')
  );

  let event = null;
  let notification = null;

  if (app) {
    const prev = app.status;
    app.company_id = companyId || app.company_id || jobSnapshot?.company_id || null;
    app.employer_id = employerId || app.employer_id || app.company_id || null;
    app.application_type = applicationType;
    app.application_method = resolvedMethod;
    app.application_source = applicationSource || app.application_source || 'careerhub';
    app.authorization_status = authorizationStatus || app.authorization_status || 'verified';
    app.external_application_url = externalApplicationUrl || app.external_application_url || jobSnapshot?.applyLink || '';
    app.ats_provider = atsProvider || app.ats_provider || (resolvedMethod === 'careerhub_direct' ? 'careerhub' : '');
    app.ats_application_id = atsApplicationId || app.ats_application_id || '';
    app.submission_reference = submissionReference || app.submission_reference || app.id;
    app.submission_confirmation_type = resolvedConfirmType;
    app.cover_letter = coverLetter || submittedData?.coverLetter || app.cover_letter || '';
    app.status = targetStatus;
    app.resume_id = resumeId || app.resume_id;
    app.submitted_data = submittedData;
    app.job_snapshot = { ...app.job_snapshot, ...jobSnapshot };
    app.last_status_updated = now;
    app.updated_at = now;
    if (!isDraft && targetStatus === 'Applied') {
      app.applied_at = now;
      app.submission_timestamp = now;
    }

    if (!isDraft) {
      const desc = targetStatus === 'External Pending'
        ? 'Official employer career website opened — awaiting candidate submission confirmation.'
        : (atsProvider && atsProvider !== 'careerhub'
            ? `Application submitted via authorized ${atsProvider} ATS API (Ref: ${app.submission_reference}).`
            : 'Application submitted directly on CareerHub.');
      event = addApplicationEvent(app.id, prev, targetStatus, desc, targetStatus === 'Applied' && atsProvider && atsProvider !== 'careerhub' ? 'ats' : 'candidate');
      notification = createNotification({
        userId,
        applicationId: app.id,
        title: targetStatus === 'External Pending' ? 'External Application Pending Confirmation' : 'Application Submitted',
        message: `${app.job_snapshot.title || 'Job'} at ${app.job_snapshot.company || 'Company'} (${app.id})`,
        type: targetStatus === 'External Pending' ? 'info' : 'success'
      });
    }
  } else {
    const newId = generateApplicationId();
    app = {
      id: newId,
      user_id: userId,
      company_id: companyId || jobSnapshot?.company_id || null,
      employer_id: employerId || companyId || jobSnapshot?.company_id || null,
      job_id: String(jobId),
      job_snapshot: jobSnapshot || {},
      application_type: applicationType,
      application_method: resolvedMethod,
      application_source: applicationSource || 'careerhub',
      authorization_status: authorizationStatus || 'verified',
      external_application_url: externalApplicationUrl || jobSnapshot?.applyLink || '',
      ats_provider: atsProvider || (resolvedMethod === 'careerhub_direct' ? 'careerhub' : ''),
      ats_application_id: atsApplicationId || '',
      submission_reference: submissionReference || newId,
      submission_confirmation_type: isDraft ? 'Draft' : resolvedConfirmType,
      submission_timestamp: (!isDraft && targetStatus === 'Applied') ? now : null,
      cover_letter: coverLetter || submittedData?.coverLetter || '',
      status: targetStatus,
      resume_id: resumeId || null,
      submitted_data: submittedData,
      applied_at: (!isDraft && targetStatus === 'Applied') ? now : null,
      last_status_updated: now,
      created_at: now,
      updated_at: now
    };
    db.applications.unshift(app);

    const desc = isDraft
      ? 'Application saved as draft.'
      : (targetStatus === 'External Pending'
          ? 'Official company career website opened. Confirm once submitted.'
          : (atsProvider && atsProvider !== 'careerhub'
              ? `Application submitted via authorized ${atsProvider} ATS API (Ref: ${app.submission_reference}).`
              : 'Application submitted directly on CareerHub.'));
    event = addApplicationEvent(app.id, null, targetStatus, desc, targetStatus === 'Applied' && atsProvider && atsProvider !== 'careerhub' ? 'ats' : 'candidate');
    if (!isDraft) {
      notification = createNotification({
        userId,
        applicationId: app.id,
        title: targetStatus === 'External Pending' ? 'External Application Pending Confirmation' : 'Application Submitted',
        message: `${app.job_snapshot.title || 'Job'} at ${app.job_snapshot.company || 'Company'} • ID: ${app.id}`,
        type: targetStatus === 'External Pending' ? 'info' : 'success'
      });
    }
  }

  saveDb();
  return { application: enrichApplication(app), event, notification };
}

function confirmExternalApplication(userId, applicationId, notes = '', confirmed = true) {
  const app = db.applications.find((a) => a.id === applicationId && a.user_id === userId);
  if (!app) throw new Error('Application not found.');
  const prev = app.status;
  const now = new Date().toISOString();

  if (!confirmed) {
    app.status = 'External Pending';
    app.submission_confirmation_type = 'Pending User Confirmation';
    app.last_status_updated = now;
    app.updated_at = now;
    const event = addApplicationEvent(
      app.id,
      prev,
      'External Pending',
      'Candidate indicated application has not been submitted yet on external website.',
      'candidate',
      notes
    );
    saveDb();
    return { application: enrichApplication(app), event, notification: null };
  }

  app.status = 'Applied';
  app.submission_confirmation_type = 'User Confirmed';
  app.submission_timestamp = app.submission_timestamp || now;
  app.applied_at = app.applied_at || now;
  app.last_status_updated = now;
  app.updated_at = now;
  const event = addApplicationEvent(
    app.id,
    prev,
    'Applied',
    'Candidate confirmed submission on the company’s official website (User Confirmed).',
    'candidate',
    notes
  );
  const notification = createNotification({
    userId,
    applicationId: app.id,
    title: 'External Application Confirmed',
    message: `Marked as Applied (User Confirmed) for ${app.job_snapshot?.title || 'Job'} at ${app.job_snapshot?.company || 'Employer'}.`,
    type: 'success'
  });
  saveDb();
  return { application: enrichApplication(app), event, notification };
}

function withdrawApplication(userId, applicationId, reason = '') {
  const app = db.applications.find((a) => a.id === applicationId && a.user_id === userId);
  if (!app) throw new Error('Application not found.');
  if (['Withdrawn', 'Selected', 'Rejected', 'Closed'].includes(app.status)) {
    throw new Error(`Cannot withdraw an application in "${app.status}" status.`);
  }
  const prev = app.status;
  app.status = 'Withdrawn';
  app.updated_at = new Date().toISOString();
  const event = addApplicationEvent(
    app.id,
    prev,
    'Withdrawn',
    'Application withdrawn by candidate.',
    'candidate',
    reason
  );
  const notification = createNotification({
    userId,
    applicationId: app.id,
    title: 'Application Withdrawn',
    message: `Withdrew application ${app.id} for ${app.job_snapshot?.title || 'Job'}.`,
    type: 'info'
  });
  saveDb();
  return { application: enrichApplication(app), event, notification };
}

function updateApplicationStatus({ actorUser, applicationId, newStatus, description = '', notes = '' }) {
  if (!APPLICATION_STATUSES.includes(newStatus)) {
    throw new Error(`Unsupported status: ${newStatus}`);
  }
  const app = db.applications.find((a) => a.id === applicationId);
  if (!app) throw new Error('Application not found.');

  const isAdmin = actorUser.role === 'admin';
  const isHiringMember = actorUser.role === 'recruiter' || actorUser.role === 'employer';
  if (!isAdmin && !isHiringMember) {
    throw new Error('Forbidden: only authorized employers, recruiters, or admins can update application status.');
  }

  if (isHiringMember && !isAdmin) {
    const recruiterRec = db.recruiters.find((r) => r.user_id === actorUser.id);
    const actorCompanyId = actorUser.companyId || recruiterRec?.company_id || '';
    const appCompanyId = app.job_snapshot?.company_id || '';
    if (!actorCompanyId || !appCompanyId || actorCompanyId !== appCompanyId) {
      throw new Error('Forbidden: cross-company application status update denied.');
    }
  }

  const prev = app.status;
  app.status = newStatus;
  app.updated_at = new Date().toISOString();

  const desc = description || `Status updated from ${prev} to ${newStatus} by ${actorUser.name || 'Recruiter'}.`;
  const event = addApplicationEvent(app.id, prev, newStatus, desc, `${actorUser.role}:${actorUser.name}`, notes);
  const notification = createNotification({
    userId: app.user_id,
    applicationId: app.id,
    title: `Application Update: ${newStatus}`,
    message: `${app.job_snapshot?.title || 'Job'} at ${app.job_snapshot?.company || 'Company'} is now "${newStatus}".`,
    type: newStatus === 'Selected' || newStatus === 'Shortlisted' || newStatus === 'Interview Scheduled' ? 'success' : 'info'
  });
  recordAuditLog({
    actorId: actorUser.id,
    action: 'UPDATE_APPLICATION_STATUS',
    targetType: 'application',
    targetId: app.id,
    details: { previousStatus: prev, newStatus, notes }
  });
  saveDb();
  return { application: enrichApplication(app), event, notification };
}

function enrichApplication(app) {
  const resume = app.resume_id ? getResumeById(app.resume_id) : null;
  const timeline = db.applicationEvents
    .filter((e) => e.application_id === app.id)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  return {
    ...app,
    resume: resume ? { id: resume.id, file_name: resume.file_name, file_type: resume.file_type, file_size: resume.file_size } : null,
    timeline
  };
}

function listApplicationsForUser(userId, statusFilter = '') {
  return db.applications
    .filter((a) => a.user_id === userId && (!statusFilter || a.status === statusFilter))
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .map(enrichApplication);
}

function getApplicationByIdForActor(applicationId, actorUser) {
  const app = db.applications.find((a) => a.id === applicationId);
  if (!app) return null;
  if (actorUser.role === 'admin') return enrichApplication(app);
  if (app.user_id === actorUser.id) return enrichApplication(app);
  if (actorUser.role === 'recruiter' || actorUser.role === 'employer') {
    const rec = db.recruiters.find((r) => r.user_id === actorUser.id);
    const actorCid = rec?.company_id || actorUser.companyId || '';
    const appCid = app.company_id || app.employer_id || app.job_snapshot?.company_id || '';
    if (actorCid && appCid && actorCid === appCid) {
      return enrichApplication(app);
    }
  }
  return 'FORBIDDEN';
}

function listApplicationsForRecruiter(actorUser) {
  if (actorUser.role === 'admin') {
    return db.applications.map(enrichApplication);
  }
  const rec = db.recruiters.find((r) => r.user_id === actorUser.id);
  const actorCid = rec?.company_id || actorUser.companyId || '';
  return db.applications
    .filter((a) => {
      if (a.application_type !== 'internal') return false;
      const appCid = a.company_id || a.employer_id || a.job_snapshot?.company_id || '';
      return Boolean(actorCid && appCid && appCid === actorCid);
    })
    .map(enrichApplication);
}

function getDashboardCounts(userId) {
  const apps = db.applications.filter((a) => a.user_id === userId);
  const countStatus = (s) => apps.filter((a) => a.status === s).length;
  return {
    saved: db.savedJobs.filter((s) => s.user_id === userId).length,
    draft: apps.filter((a) => a.status === 'Draft' || a.status === 'In Progress').length,
    pending: apps.filter((a) => a.status === 'Pending' || a.status === 'External Pending').length,
    applied: apps.filter((a) => !['Draft', 'In Progress', 'Not Applied', 'Saved', 'Pending', 'External Pending', 'Withdrawn'].includes(a.status)).length,
    submitted: apps.filter((a) => a.status === 'Submitted' || a.status === 'Applied').length,
    underReview: countStatus('Under Review'),
    shortlisted: countStatus('Shortlisted'),
    interviewScheduled: apps.filter((a) => a.status === 'Interview Scheduled' || a.status === 'Interview').length,
    interviewCompleted: countStatus('Interview Completed'),
    assessment: countStatus('Assessment'),
    selected: countStatus('Selected'),
    rejected: countStatus('Rejected'),
    withdrawn: countStatus('Withdrawn')
  };
}

// ====== NOTIFICATIONS ======
function listNotifications(userId) {
  const items = db.notifications.filter((n) => n.user_id === userId);
  const unreadCount = items.filter((n) => !n.is_read).length;
  return { notifications: items, unreadCount };
}

function markNotificationRead(userId, notificationId) {
  const item = db.notifications.find((n) => n.id === notificationId && n.user_id === userId);
  if (!item) return null;
  item.is_read = true;
  saveDb();
  return item;
}

function markAllNotificationsRead(userId) {
  db.notifications.filter((n) => n.user_id === userId).forEach((n) => {
    n.is_read = true;
  });
  saveDb();
  return true;
}

// ====== ADMIN STATS ======
function getAdminOverview() {
  return {
    usersCount: db.users.length,
    internalJobsCount: db.internalJobs.length,
    applicationsCount: db.applications.length,
    recruitersCount: db.recruiters.length,
    auditLogs: db.auditLogs.slice(0, 50),
    users: db.users.map(sanitizeUser),
    recruiters: db.recruiters
  };
}

module.exports = {
  APPLICATION_STATUSES,
  getDb: () => db,
  saveDb,
  uid,
  sanitizeUser,
  hashPassword,
  verifyPassword,
  createNotification,
  recordAuditLog,
  addApplicationEvent,
  enrichApplication,
  findUserById,
  findUserByEmail,
  upsertGoogleUser,
  registerLocalUser,
  authenticateLocalUser,
  getProfile,
  updateProfile,
  saveResume,
  listResumesForUser,
  getResumeById,
  setDefaultResume,
  deleteResume,
  getResumeFileBuffer,
  createSignedResumeToken,
  verifySignedResumeToken,
  listInternalJobs,
  createInternalJob,
  listSavedJobs,
  toggleSavedJob,
  saveDraftOrSubmitApplication,
  confirmExternalApplication,
  withdrawApplication,
  updateApplicationStatus,
  listApplicationsForUser,
  getApplicationByIdForActor,
  listApplicationsForRecruiter,
  getDashboardCounts,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getAdminOverview
};

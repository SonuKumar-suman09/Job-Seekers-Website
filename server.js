const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const companyStore = require('./services/companyStore');

// Load local .env file if present (Node 20.12+ / 24+)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    console.warn('Could not load .env file:', err.message);
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));

const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const IS_GOOGLE_CONFIGURED =
  Boolean(GOOGLE_CLIENT_ID) && !GOOGLE_CLIENT_ID.includes('YOUR_GOOGLE_CLIENT_ID');

let SESSION_SECRET = (process.env.SESSION_SECRET || '').trim();
if (!SESSION_SECRET) {
  SESSION_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn(
    '[CareerHub] SESSION_SECRET is not set. Using an ephemeral in-memory secret; sessions will reset on restart.'
  );
}

const SESSION_COOKIE_NAME = 'careerhub_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

let cachedJwks = { keys: [], expiresAt: 0 };

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function signSession(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function isSecureRequest(req) {
  return (
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production'
  );
}

function setSessionCookie(req, res, token, maxAgeSeconds) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function fetchGoogleJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedJwks.keys.length > 0 && now < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }

  const response = await fetch(GOOGLE_JWKS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google JWKS (HTTP ${response.status})`);
  }

  const data = await response.json();
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  cachedJwks = {
    keys: Array.isArray(data.keys) ? data.keys : [],
    expiresAt: now + maxAgeMs
  };
  return cachedJwks.keys;
}

async function verifyGoogleIdToken(idToken, expectedAudience) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google credential token.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid Google ID token encoding.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google ID token algorithm or missing key ID.');
  }

  let keys = await fetchGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Unable to find matching Google signing key.');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const isSignatureValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
    publicKey,
    Buffer.from(signatureB64, 'base64url')
  );

  if (!isSignatureValid) {
    throw new Error('Invalid Google ID token signature.');
  }

  const validIssuers = ['https://accounts.google.com', 'accounts.google.com'];
  if (!validIssuers.includes(payload.iss)) {
    throw new Error('Invalid Google ID token issuer.');
  }

  if (payload.aud !== expectedAudience) {
    throw new Error('Google ID token audience mismatch.');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('Google ID token has expired.');
  }

  if (payload.email_verified !== true || !payload.email || !payload.sub) {
    throw new Error('Google account email is not verified.');
  }

  return {
    sub: String(payload.sub),
    email: String(payload.email),
    name: String(payload.name || payload.email.split('@')[0]),
    picture: typeof payload.picture === 'string' ? payload.picture : ''
  };
}

// Public runtime configuration (never expose secrets here)
app.get('/api/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    googleClientId: IS_GOOGLE_CONFIGURED ? GOOGLE_CLIENT_ID : null,
    googleEnabled: IS_GOOGLE_CONFIGURED,
    passwordAuthEnabled: false
  });
});

// Current authenticated session
app.get('/api/auth/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cookies = parseCookies(req);
  const session = verifySession(cookies[SESSION_COOKIE_NAME]);
  if (!session) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: {
      sub: session.sub,
      name: session.name,
      email: session.email,
      picture: session.picture,
      provider: session.provider,
      loggedInAt: new Date(session.iat * 1000).toISOString()
    }
  });
});

// Verify Google ID token and issue HttpOnly session cookie
app.post('/api/auth/google', async (req, res) => {
  if (!IS_GOOGLE_CONFIGURED) {
    return res.status(503).json({
      error: 'Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID in environment variables.'
    });
  }

  try {
    const credential = req.body && req.body.credential;
    const profile = await verifyGoogleIdToken(credential, GOOGLE_CLIENT_ID);
    const nowSeconds = Math.floor(Date.now() / 1000);
    const sessionPayload = {
      sub: profile.sub,
      name: profile.name,
      email: profile.email,
      picture: profile.picture,
      provider: 'google',
      iat: nowSeconds,
      exp: nowSeconds + SESSION_TTL_SECONDS
    };

    const token = signSession(sessionPayload);
    setSessionCookie(req, res, token, SESSION_TTL_SECONDS);

    return res.json({
      authenticated: true,
      user: {
        sub: sessionPayload.sub,
        name: sessionPayload.name,
        email: sessionPayload.email,
        picture: sessionPayload.picture,
        provider: sessionPayload.provider,
        loggedInAt: new Date(nowSeconds * 1000).toISOString()
      }
    });
  } catch (err) {
    return res.status(401).json({
      error: err.message || 'Google authentication failed.'
    });
  }
});

// Clear session cookie
app.post('/api/auth/logout', (req, res) => {
  setSessionCookie(req, res, '', 0);
  res.json({ ok: true });
});

// Password login/registration disabled until a real database is configured
app.post('/api/auth/login', (req, res) => {
  res.status(501).json({
    error: 'Password login is disabled because no user database is configured. Please sign in with Google.'
  });
});

app.post('/api/auth/register', (req, res) => {
  res.status(501).json({
    error: 'Password registration is disabled because no user database is configured. Please sign up with Google.'
  });
});

// ====== REAL-TIME JOB AGGREGATION API ======
const LIVE_JOBS_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedLiveJobs = {
  jobs: [],
  sources: {},
  fetchedAt: null,
  expiresAt: 0
};

function stripHtmlTags(html) {
  if (!html || typeof html !== 'string') return '';
  // Decode HTML entities first (Greenhouse returns entity-encoded HTML like &lt;p&gt;)
  const decoded = html
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return decoded
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapCategory(rawCategory, tags = []) {
  const text = `${rawCategory || ''} ${(tags || []).join(' ')}`.toLowerCase();
  if (/design|ui|ux|product design|figma|graphic/.test(text)) return 'Design';
  if (/market|seo|growth|content|sales|social/.test(text)) return 'Marketing';
  if (/finance|account|audit|tax|fintech/.test(text)) return 'Finance';
  if (/health|med|nurse|clinic|bio/.test(text)) return 'Healthcare';
  if (/edu|teach|tutor|curriculum|learning/.test(text)) return 'Education';
  return 'Technology';
}

function normalizeJobType(rawType, isRemote) {
  const t = String(rawType || '').toLowerCase();
  if (t.includes('part')) return 'Part-Time';
  if (t.includes('contract') || t.includes('freelance')) return 'Contract';
  if (isRemote || t.includes('remote')) return 'Remote';
  return 'Full-Time';
}

function isLikelyEnglishJob(title, description) {
  const combined = `${title || ''} ${description || ''}`;
  // Reject German gender markers and common non-English characters/words
  if (/\((?:m\/w\/d|w\/m\/d|m\/f\/d|m\/w\/x|d\/m\/w)\)/i.test(combined)) return false;
  if (/[äöüß]/i.test(combined)) return false;
  const nonEnglishHits = (combined.match(/\b(und|für|mit|bei|deine|aufgaben|wir suchen|vollzeit|teilzeit|stelle|bewerbung|unternehmen|kenntnisse|erfahrung)\b/gi) || []).length;
  return nonEnglishHits < 2;
}

async function fetchRemotiveJobs(searchQuery = '') {
  const url = searchQuery
    ? `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(searchQuery)}&limit=50`
    : 'https://remotive.com/api/remote-jobs?limit=50';
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
  });
  if (!res.ok) throw new Error(`Remotive HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.jobs) ? data.jobs : [];
  return list
    .map((j) => {
      const plainDesc = stripHtmlTags(j.description);
      const applyUrl = typeof j.url === 'string' && j.url.startsWith('https://') ? j.url : '';
      let companySite = applyUrl;
      try {
        if (applyUrl) companySite = new URL(applyUrl).origin;
      } catch {
        companySite = applyUrl;
      }
      return {
        id: `remotive-${j.id}`,
        title: String(j.title || 'Untitled Role'),
        company: String(j.company_name || 'Company'),
        location: String(j.candidate_required_location || 'Remote (Worldwide)'),
        type: normalizeJobType(j.job_type, true),
        salary: j.salary ? String(j.salary) : 'Not Disclosed',
        category: mapCategory(j.category, j.tags),
        description: plainDesc.slice(0, 260) + (plainDesc.length > 260 ? '...' : ''),
        fullDescription: plainDesc.slice(0, 3500),
        companyWebsite: companySite,
        applyLink: applyUrl,
        logo: typeof j.company_logo === 'string' && j.company_logo.startsWith('https://') ? j.company_logo : '',
        postedAt: j.publication_date || new Date().toISOString(),
        source: 'Remotive',
        tags: Array.isArray(j.tags) ? j.tags.slice(0, 5) : [],
        isRemote: true,
        isLive: true
      };
    })
    .filter((j) => isLikelyEnglishJob(j.title, j.description));
}

async function fetchJobicyJobs(geo = '') {
  const url = geo
    ? `https://jobicy.com/api/v2/remote-jobs?count=30&geo=${encodeURIComponent(geo)}`
    : 'https://jobicy.com/api/v2/remote-jobs?count=30';
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
  });
  if (!res.ok) throw new Error(`Jobicy HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.jobs) ? data.jobs : [];
  return list
    .map((j) => {
      const plainDesc = stripHtmlTags(j.jobDescription || j.jobExcerpt);
      const applyUrl = typeof j.url === 'string' && j.url.startsWith('https://') ? j.url : '';
      const minSal = j.annualSalaryMin ? Number(j.annualSalaryMin) : 0;
      const maxSal = j.annualSalaryMax ? Number(j.annualSalaryMax) : 0;
      const curr = j.salaryCurrency || 'USD';
      const salaryText = minSal && maxSal
        ? `${curr} ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
        : minSal
          ? `${curr} ${minSal.toLocaleString()}+`
          : 'Not Disclosed';
      return {
        id: `jobicy-${j.id}`,
        title: stripHtmlTags(String(j.jobTitle || 'Untitled Role')),
        company: stripHtmlTags(String(j.companyName || 'Company')),
        location: String(j.jobGeo || (geo === 'india' ? 'India (Remote)' : 'Remote (Worldwide)')),
        type: normalizeJobType(Array.isArray(j.jobType) ? j.jobType[0] : j.jobType, true),
        salary: salaryText,
        category: mapCategory(Array.isArray(j.jobIndustry) ? j.jobIndustry[0] : j.jobIndustry, []),
        description: plainDesc.slice(0, 260) + (plainDesc.length > 260 ? '...' : ''),
        fullDescription: plainDesc.slice(0, 3500),
        companyWebsite: applyUrl,
        applyLink: applyUrl,
        logo: typeof j.companyLogo === 'string' && j.companyLogo.startsWith('https://') ? j.companyLogo : '',
        postedAt: j.pubDate || new Date().toISOString(),
        source: geo === 'india' ? 'Jobicy India' : 'Jobicy',
        tags: Array.isArray(j.jobIndustry) ? j.jobIndustry.slice(0, 4).map(stripHtmlTags) : [],
        isRemote: true,
        isLive: true
      };
    })
    .filter((j) => isLikelyEnglishJob(j.title, j.description));
}

async function fetchHimalayasJobs() {
  const res = await fetch('https://himalayas.app/jobs/api?limit=30', {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
  });
  if (!res.ok) throw new Error(`Himalayas HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.jobs) ? data.jobs : [];
  return list
    .map((j, idx) => {
      const plainDesc = stripHtmlTags(j.description || j.excerpt);
      const applyUrl = typeof j.applicationLink === 'string' && j.applicationLink.startsWith('https://')
        ? j.applicationLink
        : (typeof j.guid === 'string' && j.guid.startsWith('https://') ? j.guid : '');
      const locs = Array.isArray(j.locationRestrictions) && j.locationRestrictions.length > 0
        ? j.locationRestrictions.slice(0, 2).join(', ')
        : 'Remote (Worldwide)';
      const minSal = j.minSalary ? Number(j.minSalary) : 0;
      const maxSal = j.maxSalary ? Number(j.maxSalary) : 0;
      const curr = j.currency || 'USD';
      const salaryText = minSal && maxSal
        ? `${curr} ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
        : minSal
          ? `${curr} ${minSal.toLocaleString()}+`
          : 'Not Disclosed';
      const postedIso = j.pubDate
        ? new Date(Number(j.pubDate) * 1000).toISOString()
        : new Date().toISOString();
      return {
        id: `himalayas-${idx}-${(j.title || '').slice(0, 12).replace(/\W+/g, '')}`,
        title: String(j.title || 'Untitled Role'),
        company: String(j.companyName || 'Company'),
        location: locs,
        type: normalizeJobType(j.employmentType, true),
        salary: salaryText,
        category: mapCategory(Array.isArray(j.categories) ? j.categories[0] : '', j.categories),
        description: plainDesc.slice(0, 260) + (plainDesc.length > 260 ? '...' : ''),
        fullDescription: plainDesc.slice(0, 3500),
        companyWebsite: applyUrl,
        applyLink: applyUrl,
        logo: typeof j.companyLogo === 'string' && j.companyLogo.startsWith('https://') ? j.companyLogo : '',
        postedAt: postedIso,
        source: 'Himalayas',
        tags: Array.isArray(j.categories) ? j.categories.slice(0, 4) : [],
        isRemote: true,
        isLive: true
      };
    })
    .filter((j) => isLikelyEnglishJob(j.title, j.description));
}

const INDIAN_GREENHOUSE_BOARDS = [
  { slug: 'razorpaysoftwareprivatelimited', company: 'Razorpay', domain: 'razorpay.com', website: 'https://razorpay.com/jobs/', defaultLocation: 'Bengaluru, Karnataka' },
  { slug: 'groww', company: 'Groww', domain: 'groww.in', website: 'https://groww.in/careers', defaultLocation: 'Bengaluru, Karnataka' }
];

const INDIAN_LEVER_BOARDS = [
  { slug: 'paytm', company: 'Paytm', domain: 'paytm.com', website: 'https://paytm.com/careers/', defaultLocation: 'Noida / Bengaluru, India' },
  { slug: 'meesho', company: 'Meesho', domain: 'meesho.com', website: 'https://www.meesho.io/jobs', defaultLocation: 'Bengaluru, Karnataka' },
  { slug: 'cred', company: 'CRED', domain: 'cred.club', website: 'https://careers.cred.club/', defaultLocation: 'Bengaluru, Karnataka' }
];

function getCompanyLogoUrl(domain) {
  return domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : '';
}

async function fetchGreenhouseBoard(board, limit = 20) {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.slug)}/jobs?content=true`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
  });
  if (!res.ok) throw new Error(`${board.company} HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.jobs) ? data.jobs : [];
  return list.slice(0, limit).map((j) => {
    const plainDesc = stripHtmlTags(j.content || '');
    const applyUrl = typeof j.absolute_url === 'string' && j.absolute_url.startsWith('https://') ? j.absolute_url : board.website;
    const dept = Array.isArray(j.departments) && j.departments[0] ? j.departments[0].name : '';
    const loc = j.location && j.location.name ? j.location.name : board.defaultLocation;
    return {
      id: `gh-${board.slug}-${j.id}`,
      title: String(j.title || 'Untitled Role'),
      company: board.company,
      location: String(loc),
      type: normalizeJobType('', /remote/i.test(loc)),
      salary: 'Not Disclosed',
      category: mapCategory(dept, [j.title || '', dept]),
      description: plainDesc ? (plainDesc.slice(0, 260) + (plainDesc.length > 260 ? '...' : '')) : `Open role at ${board.company} (${loc}).`,
      fullDescription: plainDesc ? plainDesc.slice(0, 3500) : `Apply directly on ${board.company}'s official career page.`,
      companyWebsite: board.website,
      applyLink: applyUrl,
      logo: getCompanyLogoUrl(board.domain),
      postedAt: j.updated_at || new Date().toISOString(),
      source: `${board.company} Careers`,
      tags: [dept, 'India'].filter(Boolean),
      isRemote: /remote/i.test(loc),
      isLive: true
    };
  });
}

async function fetchLeverBoard(board, limit = 20) {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(board.slug)}?mode=json`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
  });
  if (!res.ok) throw new Error(`${board.company} HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) return [];
  return list.slice(0, limit).map((j) => {
    const plainDesc = stripHtmlTags(j.descriptionPlain || j.description || '');
    const applyUrl = typeof j.hostedUrl === 'string' && j.hostedUrl.startsWith('https://') ? j.hostedUrl : board.website;
    const cats = j.categories || {};
    const loc = cats.location || board.defaultLocation;
    const team = cats.team || cats.department || '';
    const commitment = cats.commitment || '';
    const postedIso = j.createdAt ? new Date(Number(j.createdAt)).toISOString() : new Date().toISOString();
    return {
      id: `lever-${board.slug}-${j.id}`,
      title: String(j.text || 'Untitled Role'),
      company: board.company,
      location: String(loc),
      type: normalizeJobType(commitment, /remote/i.test(loc)),
      salary: 'Not Disclosed',
      category: mapCategory(team, [j.text || '', team]),
      description: plainDesc ? (plainDesc.slice(0, 260) + (plainDesc.length > 260 ? '...' : '')) : `Open role at ${board.company} (${loc}).`,
      fullDescription: plainDesc ? plainDesc.slice(0, 3500) : `Apply directly on ${board.company}'s official career page.`,
      companyWebsite: board.website,
      applyLink: applyUrl,
      logo: getCompanyLogoUrl(board.domain),
      postedAt: postedIso,
      source: `${board.company} Careers`,
      tags: [team, commitment, 'India'].filter(Boolean).slice(0, 4),
      isRemote: /remote/i.test(loc),
      isLive: true
    };
  });
}

app.get('/api/jobs', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const forceRefresh = req.query.refresh === 'true';
  const now = Date.now();

  let jobs = cachedLiveJobs.jobs;
  let sources = cachedLiveJobs.sources;
  let fetchedAt = cachedLiveJobs.fetchedAt;
  let cached = true;
  const errors = [];

  if (forceRefresh || jobs.length === 0 || now >= cachedLiveJobs.expiresAt) {
    cached = false;
    const feedTasks = [
      ...INDIAN_GREENHOUSE_BOARDS.map((b) => ({ name: b.company, promise: fetchGreenhouseBoard(b, 25) })),
      ...INDIAN_LEVER_BOARDS.map((b) => ({ name: b.company, promise: fetchLeverBoard(b, 25) })),
      { name: 'Jobicy India', promise: fetchJobicyJobs('india') },
      { name: 'Remotive', promise: fetchRemotiveJobs() }
    ];

    const results = await Promise.allSettled(feedTasks.map((t) => t.promise));
    const combined = [];
    const seenKeys = new Set();
    const nextSources = {};

    results.forEach((r, i) => {
      const name = feedTasks[i].name;
      if (r.status === 'fulfilled') {
        let added = 0;
        for (const item of r.value) {
          const dedupKey = `${item.title.toLowerCase()}|${item.company.toLowerCase()}`;
          if (!seenKeys.has(dedupKey)) {
            seenKeys.add(dedupKey);
            combined.push(enrichJobMetadata(item));
            added += 1;
          }
        }
        nextSources[name] = added;
      } else {
        nextSources[name] = 0;
        errors.push(`${name}: ${r.reason?.message || 'unavailable'}`);
      }
    });

    if (combined.length > 0) {
      combined.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
      companyStore.registerDynamicCompaniesFromJobs(combined);
      jobs = combined;
      sources = nextSources;
      fetchedAt = new Date().toISOString();
      cachedLiveJobs = {
        jobs,
        sources,
        fetchedAt,
        expiresAt: now + LIVE_JOBS_CACHE_TTL_MS
      };
    } else if (cachedLiveJobs.jobs.length > 0) {
      jobs = cachedLiveJobs.jobs;
      sources = cachedLiveJobs.sources;
      fetchedAt = cachedLiveJobs.fetchedAt;
      cached = true;
    } else {
      return res.status(502).json({
        jobs: [],
        total: 0,
        sources: nextSources,
        fetchedAt: new Date().toISOString(),
        cached: false,
        errors,
        error: 'Unable to reach live job feeds right now. Please try again in a moment.'
      });
    }
  }

  // Dynamic ATS probe if user searches specific companies not in our cached feed
  const splitCsv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  const companyFilters = splitCsv(req.query.companies);
  let workingJobs = jobs;

  if (companyFilters.length > 0) {
    const probed = await probeMissingCompanies(companyFilters, jobs);
    if (probed.length > 0) {
      const seen = new Set(workingJobs.map((j) => `${j.title.toLowerCase()}|${j.company.toLowerCase()}`));
      workingJobs = [...workingJobs];
      for (const pj of probed) {
        const key = `${pj.title.toLowerCase()}|${pj.company.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          workingJobs.push(pj);
        }
      }
    }
  }

  const q = String(req.query.q || '').trim().toLowerCase();
  const locationFilters = splitCsv(req.query.locations || req.query.location);
  const roleFilters = splitCsv(req.query.roles);
  const expFilters = splitCsv(req.query.experience);
  const empTypeFilters = splitCsv(req.query.employmentTypes || req.query.type);
  const workModeFilters = splitCsv(req.query.workModes);
  const salaryFilter = String(req.query.salary || '').trim();
  const postedWithin = String(req.query.postedWithin || '').trim();
  const educationFilters = splitCsv(req.query.education);
  const categoryFilters = splitCsv(req.query.categories || req.query.category);
  const skillFilters = splitCsv(req.query.skills);

  const filtered = workingJobs.filter((rawJob) => {
    const job = rawJob.experienceLevel ? rawJob : enrichJobMetadata(rawJob);
    const titleLower = (job.title || '').toLowerCase();
    const companyLower = (job.company || '').toLowerCase();
    const locLower = (job.location || '').toLowerCase();
    const descLower = (job.fullDescription || job.description || '').toLowerCase();
    const tagsLower = (job.tags || []).map((t) => String(t).toLowerCase());

    if (q) {
      const hitQ = titleLower.includes(q) || companyLower.includes(q) || descLower.includes(q) || tagsLower.some((t) => t.includes(q));
      if (!hitQ) return false;
    }

    if (companyFilters.length > 0) {
      const hitCompany = companyFilters.some((cf) => {
        const cNorm = cf.toLowerCase();
        return companyLower.includes(cNorm) || cNorm.includes(companyLower);
      });
      if (!hitCompany) return false;
    }

    if (locationFilters.length > 0) {
      const hitLoc = locationFilters.some((lf) => {
        const lNorm = lf.toLowerCase();
        if (lNorm === 'remote india') return job.isRemote && (locLower.includes('india') || locLower.includes('worldwide') || locLower.includes('apac'));
        if (lNorm === 'anywhere in india') return locLower.includes('india') || locLower.includes('bengaluru') || locLower.includes('hyderabad') || locLower.includes('pune') || locLower.includes('mumbai') || locLower.includes('delhi') || locLower.includes('noida') || locLower.includes('gurugram') || locLower.includes('chennai') || locLower.includes('worldwide');
        return locLower.includes(lNorm);
      });
      if (!hitLoc) return false;
    }

    if (roleFilters.length > 0) {
      const hitRole = roleFilters.some((rf) => {
        const rNorm = rf.toLowerCase();
        return titleLower.includes(rNorm) || tagsLower.some((t) => t.includes(rNorm));
      });
      if (!hitRole) return false;
    }

    if (expFilters.length > 0) {
      const hitExp = expFilters.some((ef) => job.experienceLevel === ef || (ef === 'Fresher' && (job.experienceLevel === 'Fresher' || job.experienceLevel === '0–1 Years' || job.experienceLevel === 'Internship')));
      if (!hitExp) return false;
    }

    if (empTypeFilters.length > 0) {
      const hitEmp = empTypeFilters.some((et) => job.employmentType.toLowerCase() === et.toLowerCase());
      if (!hitEmp) return false;
    }

    if (workModeFilters.length > 0) {
      const hitMode = workModeFilters.some((wm) => {
        if (wm === 'Remote India') return job.isRemote && (locLower.includes('india') || locLower.includes('worldwide') || locLower.includes('apac'));
        return job.workMode.toLowerCase() === wm.toLowerCase();
      });
      if (!hitMode) return false;
    }

    if (salaryFilter) {
      if (salaryFilter === 'not-disclosed') {
        if (job.salary !== 'Not Disclosed') return false;
      } else if (job.salaryLpa !== null) {
        const [minS, maxS] = salaryFilter.split('-');
        const minVal = Number(minS) || 0;
        const maxVal = maxS === '+' ? Infinity : (Number(maxS) || Infinity);
        if (job.salaryLpa < minVal || job.salaryLpa > maxVal) return false;
      }
    }

    if (postedWithin) {
      const daysMap = { '1d': 1, '3d': 3, '7d': 7, '15d': 15, '30d': 30 };
      const maxDays = daysMap[postedWithin];
      if (maxDays) {
        const ageDays = (Date.now() - new Date(job.postedAt).getTime()) / 86400000;
        if (Number.isFinite(ageDays) && ageDays > maxDays) return false;
      }
    }

    if (educationFilters.length > 0 && !educationFilters.includes('Any Qualification')) {
      const hitEdu = educationFilters.some((ed) => descLower.includes(ed.toLowerCase().replace('.', '')) || job.education === 'Any Qualification');
      if (!hitEdu) return false;
    }

    if (categoryFilters.length > 0) {
      if (!categoryFilters.some((cf) => (job.category || '').toLowerCase() === cf.toLowerCase())) return false;
    }

    if (skillFilters.length > 0) {
      const hitSkill = skillFilters.some((sk) => {
        const sNorm = sk.toLowerCase();
        return titleLower.includes(sNorm) || descLower.includes(sNorm) || tagsLower.some((t) => t.includes(sNorm));
      });
      if (!hitSkill) return false;
    }

    return true;
  });

  const sortBy = String(req.query.sort || 'newest');
  if (sortBy === 'company') {
    filtered.sort((a, b) => (a.company || '').localeCompare(b.company || ''));
  } else {
    filtered.sort((a, b) => new Date(b.postedAt || 0) - new Date(a.postedAt || 0));
  }

  return res.json({
    jobs: filtered,
    total: filtered.length,
    sources,
    fetchedAt,
    cached,
    errors
  });
});

// ====== RATE LIMITER & COMPANY DISCOVERY API ======
const apiRateMap = new Map();
function apiRateLimit(req, res, next) {
  const ip = req.ip || 'local';
  const now = Date.now();
  const entry = apiRateMap.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60000;
  }
  entry.count += 1;
  apiRateMap.set(ip, entry);
  if (entry.count > 120) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  return next();
}

app.get('/api/companies', apiRateLimit, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = String(req.query.q || '').trim();
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;
  const discover = req.query.discover !== 'false';

  try {
    if (!q) {
      const { popular, trending } = companyStore.getPopularAndTrending();
      const all = await companyStore.searchCompanies('', { page, limit, discover: false });
      return res.json({
        popular,
        trending,
        companies: all.companies,
        total: all.total,
        page: all.page,
        limit: all.limit,
        hasMore: all.hasMore
      });
    }
    const result = await companyStore.searchCompanies(q, { page, limit, discover });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Company search failed.' });
  }
});

function enrichJobMetadata(job) {
  const title = String(job.title || '').toLowerCase();
  const desc = String(job.fullDescription || job.description || '').toLowerCase();
  const loc = String(job.location || '').toLowerCase();
  const combined = `${title} ${desc}`;

  let experienceLevel = '1–3 Years';
  if (/intern|internship|trainee/.test(title)) experienceLevel = 'Internship';
  else if (/fresher|entry[- ]level|graduate|associate/.test(title)) experienceLevel = 'Fresher';
  else if (/0\s*[-–to]+\s*1\s*year/.test(combined)) experienceLevel = '0–1 Years';
  else if (/0\s*[-–to]+\s*2\s*year/.test(combined)) experienceLevel = '0–2 Years';
  else if (/3\s*[-–to]+\s*5\s*year|senior|lead/.test(combined)) experienceLevel = '3–5 Years';
  else if (/5\s*[-–to]+\s*8\s*year|staff|principal/.test(combined)) experienceLevel = '5–8 Years';
  else if (/8\+\s*year|director|vp|head of|10\+\s*year/.test(combined)) experienceLevel = '8+ Years';

  let employmentType = 'Full-time';
  const rawType = String(job.type || '').toLowerCase();
  if (/intern/.test(title) || rawType.includes('intern')) employmentType = 'Internship';
  else if (rawType.includes('part')) employmentType = 'Part-time';
  else if (rawType.includes('contract')) employmentType = 'Contract';
  else if (rawType.includes('freelance')) employmentType = 'Freelance';
  else if (rawType.includes('temp')) employmentType = 'Temporary';

  let workMode = 'Work from Office';
  if (/hybrid/.test(combined) || /hybrid/.test(loc)) workMode = 'Hybrid';
  else if (job.isRemote || /remote/.test(loc) || /remote/.test(title)) workMode = 'Remote';

  let salaryLpa = null;
  const salStr = String(job.salary || '');
  const numMatch = salStr.match(/(\d+(?:\.\d+)?)/);
  if (numMatch && /lpa|₹/i.test(salStr)) {
    salaryLpa = Number(numMatch[1]);
  }

  return {
    ...job,
    experienceLevel,
    employmentType,
    workMode,
    education: 'Any Qualification',
    salaryLpa
  };
}

const atsProbeCache = new Map();
async function probeMissingCompanies(companyNames, existingJobs) {
  const results = [];
  for (const name of companyNames.slice(0, 3)) {
    const slug = String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!slug || slug.length < 2) continue;
    const alreadyHas = existingJobs.some((j) => (j.company || '').toLowerCase().includes(name.toLowerCase()));
    if (alreadyHas) continue;

    const cached = atsProbeCache.get(slug);
    if (cached && Date.now() < cached.expiresAt) {
      results.push(...cached.jobs);
      continue;
    }

    const found = [];
    const [ghRes, lvRes] = await Promise.allSettled([
      fetchGreenhouseBoard({ slug, company: name, domain: `${slug}.com`, website: `https://boards.greenhouse.io/${slug}`, defaultLocation: 'India' }, 15),
      fetchLeverBoard({ slug, company: name, domain: `${slug}.com`, website: `https://jobs.lever.co/${slug}`, defaultLocation: 'India' }, 15)
    ]);
    if (ghRes.status === 'fulfilled') found.push(...ghRes.value.map(enrichJobMetadata));
    if (lvRes.status === 'fulfilled') found.push(...lvRes.value.map(enrichJobMetadata));

    atsProbeCache.set(slug, { jobs: found, expiresAt: Date.now() + 5 * 60 * 1000 });
    results.push(...found);
  }
  return results;
}

// Static files from current directory
app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

if (require.main === module) {
  const PORT = process.env.PORT || 8000;
  app.listen(PORT, () => {
    console.log(`CareerHub server running at http://localhost:${PORT}`);
    if (!IS_GOOGLE_CONFIGURED) {
      console.warn('[CareerHub] GOOGLE_CLIENT_ID is not configured. Google Sign-In will display setup instructions.');
    }
  });
}

module.exports = app;

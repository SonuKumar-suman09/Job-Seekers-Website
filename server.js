const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const companyStore = require('./services/companyStore');
const platformDb = require('./services/platformDb');
const realtimeHub = require('./services/realtimeHub');
const pgPool = require('./services/pgPool');
const pgSyncBridge = require('./services/pgSyncBridge');
const emailScheduler = require('./services/emailScheduler');
const atsRouter = require('./services/atsRouter');
const applicationPrepService = require('./services/applicationPrepService');
const createMarketplaceRouter = require('./routes/marketplaceRoutes');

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
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers & CORS restriction for all responses
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (process.env.NODE_ENV === 'production' && isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const origin = req.headers.origin ? String(req.headers.origin).replace(/\/$/, '') : '';
  if (origin && req.path.startsWith('/api/')) {
    const hostOrigin = `${isSecureRequest(req) ? 'https' : 'http'}://${req.headers.host || ''}`;
    const isSameOrigin = origin === hostOrigin;
    const isExplicitlyAllowed = ALLOWED_ORIGINS.includes(origin);
    if (isSameOrigin || isExplicitlyAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Razorpay-Signature');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    } else if (ALLOWED_ORIGINS.length > 0 && !req.path.startsWith('/api/webhooks/')) {
      return res.status(403).json({ error: 'CORS origin not allowed.' });
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
  }
  next();
});
const jsonSmallParser = express.json({
  limit: '16kb',
  verify: (req, res, buf) => {
    if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/razorpay')) {
      req.rawBody = buf;
    }
  }
});
app.use((req, res, next) => {
  if (req.path === '/api/resumes' && req.method === 'POST') return next();
  return jsonSmallParser(req, res, next);
});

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
    passwordAuthEnabled: true
  });
});

function getSessionFromReq(req) {
  const cookies = parseCookies(req);
  return verifySession(cookies[SESSION_COOKIE_NAME]);
}

function requireAuth(req, res, next) {
  const session = getSessionFromReq(req);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const dbUser = platformDb.findUserById(session.sub);
  if (dbUser && dbUser.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended. Please contact CareerHub support.' });
  }
  req.session = session;
  req.user = dbUser || {
    id: session.sub,
    name: session.name,
    email: session.email,
    picture: session.picture || '',
    role: session.role || 'candidate',
    companyId: session.companyId || null
  };
  return next();
}

function requireRole(...roles) {
  const ADMIN_FAMILY = ['super_admin', 'admin', 'moderator', 'support'];
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions.' });
    }
    const allowed = roles.includes(req.user.role) || (roles.includes('admin') && ADMIN_FAMILY.includes(req.user.role));
    if (!allowed) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions.' });
    }
    return next();
  };
}

// Current authenticated session
app.get('/api/auth/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const session = getSessionFromReq(req);
  if (!session) {
    return res.json({ authenticated: false, user: null });
  }
  const dbUser = platformDb.findUserById(session.sub);
  return res.json({
    authenticated: true,
    user: {
      id: session.sub,
      sub: session.sub,
      name: dbUser?.name || session.name,
      email: dbUser?.email || session.email,
      picture: dbUser?.picture || session.picture || '',
      role: dbUser?.role || session.role || 'candidate',
      companyId: dbUser?.companyId || session.companyId || null,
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
    const isNewGoogleUser = !(platformDb.findUserById(profile.sub) || platformDb.findUserByEmail(profile.email));
    const dbUser = platformDb.upsertGoogleUser(profile);
    if (isNewGoogleUser) {
      emailScheduler.scheduleWelcomeEmail(dbUser).catch(() => {});
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    const sessionPayload = {
      sub: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      picture: dbUser.picture,
      role: dbUser.role,
      companyId: dbUser.companyId,
      provider: 'google',
      iat: nowSeconds,
      exp: nowSeconds + SESSION_TTL_SECONDS
    };

    const token = signSession(sessionPayload);
    setSessionCookie(req, res, token, SESSION_TTL_SECONDS);

    return res.json({
      authenticated: true,
      user: {
        id: dbUser.id,
        sub: sessionPayload.sub,
        name: sessionPayload.name,
        email: sessionPayload.email,
        picture: sessionPayload.picture,
        role: sessionPayload.role,
        companyId: sessionPayload.companyId,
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

app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, password, phone, role, companyId, companyName } = req.body || {};
    const user = platformDb.registerLocalUser({ name, email, password, phone, role, companyId, companyName });
    emailScheduler.scheduleWelcomeEmail(user).catch(() => {});
    const nowSeconds = Math.floor(Date.now() / 1000);
    const sessionPayload = {
      sub: user.id,
      name: user.name,
      email: user.email,
      picture: '',
      role: user.role,
      companyId: user.companyId,
      provider: 'local',
      iat: nowSeconds,
      exp: nowSeconds + SESSION_TTL_SECONDS
    };
    const token = signSession(sessionPayload);
    setSessionCookie(req, res, token, SESSION_TTL_SECONDS);
    return res.status(201).json({
      authenticated: true,
      user: {
        id: user.id,
        sub: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        companyId: user.companyId,
        provider: 'local',
        loggedInAt: new Date(nowSeconds * 1000).toISOString()
      }
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Registration failed.' });
  }
});

function issueSessionForUser(req, res, user, provider = 'local', ttlOverrideSeconds = null) {
  const ttlSeconds = Number(ttlOverrideSeconds) > 0 ? Number(ttlOverrideSeconds) : SESSION_TTL_SECONDS;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const sessionPayload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture || '',
    role: user.role,
    companyId: user.companyId || null,
    provider,
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds
  };
  const token = signSession(sessionPayload);
  setSessionCookie(req, res, token, ttlSeconds);
  return {
    id: user.id,
    sub: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture || '',
    role: user.role,
    companyId: user.companyId || null,
    provider,
    loggedInAt: new Date(nowSeconds * 1000).toISOString()
  };
}

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password, rememberMe } = req.body || {};
    const user = platformDb.authenticateLocalUser(email, password);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const db = platformDb.getDb();
    db.loginHistory.unshift({ id: platformDb.uid('log'), user_id: user.id, ip: req.ip, createdAt: new Date().toISOString() });
    platformDb.saveDb();
    const ttlSeconds = rememberMe ? 30 * 24 * 3600 : 24 * 3600;
    const sessionUser = issueSessionForUser(req, res, user, 'local', ttlSeconds);
    return res.json({ authenticated: true, user: sessionUser });
  } catch (err) {
    const code = err.code === 'ACCOUNT_SUSPENDED' ? 403 : 401;
    return res.status(code).json({ error: err.message || 'Login failed.' });
  }
});

// ====== REAL-TIME SSE STREAM ======
app.get('/api/events', requireAuth, (req, res) => {
  realtimeHub.subscribe(req.user.id, res);
});

// ====== USER PROFILE ======
app.get('/api/profile', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const profile = platformDb.getProfile(req.user.id, {
    sub: req.user.id,
    email: req.user.email,
    name: req.user.name,
    picture: req.user.picture
  });
  return res.json({ profile });
});

app.put('/api/profile', requireAuth, (req, res) => {
  try {
    const profile = platformDb.updateProfile(req.user.id, req.body || {}, {
      sub: req.user.id,
      email: req.user.email,
      name: req.user.name,
      picture: req.user.picture
    });
    return res.json({ profile });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not update profile.' });
  }
});

// ====== RESUMES (PRIVATE + SIGNED URL) ======
app.get('/api/resumes', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const list = platformDb.listResumesForUser(req.user.id).map((r) => {
    const token = platformDb.createSignedResumeToken(r.id, req.user.id, SESSION_SECRET, 600);
    return {
      ...r,
      signedDownloadUrl: `/api/resumes/${encodeURIComponent(r.id)}/download?token=${encodeURIComponent(token)}`
    };
  });
  return res.json({ resumes: list });
});

function parseMultipartResume(rawBody, contentType) {
  const match = String(contentType || '').match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!match) throw new Error('Invalid multipart boundary.');
  const boundary = `--${match[1] || match[2]}`;
  const boundaryBuf = Buffer.from(boundary, 'latin1');

  let file = null;
  let makeDefault = true;
  let pos = rawBody.indexOf(boundaryBuf);
  while (pos !== -1) {
    const start = pos + boundaryBuf.length;
    if (rawBody.slice(start, start + 2).toString('latin1') === '--') break;
    const partStart = rawBody[start] === 0x0d && rawBody[start + 1] === 0x0a ? start + 2 : start;
    const nextPos = rawBody.indexOf(boundaryBuf, partStart);
    if (nextPos === -1) break;

    const part = rawBody.slice(partStart, nextPos - 2); // strip trailing \r\n
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n', 'latin1'));
    if (headerEnd !== -1) {
      const headersText = part.slice(0, headerEnd).toString('utf8');
      const bodyBuf = part.slice(headerEnd + 4);
      const nameMatch = headersText.match(/name="([^"]+)"/i);
      const filenameMatch = headersText.match(/filename="([^"]+)"/i);
      const typeMatch = headersText.match(/Content-Type:\s*([^\r\n]+)/i);
      const fieldName = nameMatch ? nameMatch[1] : '';
      if (filenameMatch && (fieldName === 'resume' || !file)) {
        file = {
          fileName: filenameMatch[1],
          fileType: typeMatch ? typeMatch[1].trim() : '',
          buffer: bodyBuf
        };
      } else if (fieldName === 'makeDefault') {
        makeDefault = bodyBuf.toString('utf8').trim() !== 'false';
      }
    }
    pos = nextPos;
  }
  return { file, makeDefault };
}

const jsonResumeParser = express.json({ limit: '8mb' });
const rawMultipartParser = express.raw({ type: 'multipart/form-data', limit: '6mb' });

app.post('/api/resumes', requireAuth, (req, res, next) => {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (ct.startsWith('multipart/form-data')) {
    return rawMultipartParser(req, res, (err) => {
      if (err) {
        const status = err.type === 'entity.too.large' ? 413 : 400;
        return res.status(status).json({ error: status === 413 ? 'Resume exceeds 5 MB size limit.' : err.message });
      }
      return next();
    });
  }
  return jsonResumeParser(req, res, (err) => {
    if (err) {
      const status = err.type === 'entity.too.large' ? 413 : 400;
      return res.status(status).json({ error: status === 413 ? 'Resume exceeds 5 MB size limit.' : err.message });
    }
    return next();
  });
}, (req, res) => {
  try {
    let payload;
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.startsWith('multipart/form-data') && Buffer.isBuffer(req.body)) {
      const parsed = parseMultipartResume(req.body, req.headers['content-type']);
      if (!parsed.file) {
        return res.status(400).json({ error: 'No resume file was received in the "resume" field.' });
      }
      payload = {
        userId: req.user.id,
        fileName: parsed.file.fileName,
        fileType: parsed.file.fileType,
        buffer: parsed.file.buffer,
        makeDefault: parsed.makeDefault
      };
    } else {
      const { fileName, fileType, base64Content, makeDefault } = req.body || {};
      payload = {
        userId: req.user.id,
        fileName,
        fileType,
        base64Content,
        makeDefault: makeDefault !== false
      };
    }

    const record = platformDb.saveResume(payload);
    const token = platformDb.createSignedResumeToken(record.id, req.user.id, SESSION_SECRET, 600);
    return res.status(201).json({
      resume: {
        ...record,
        signedDownloadUrl: `/api/resumes/${encodeURIComponent(record.id)}/download?token=${encodeURIComponent(token)}`
      }
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Resume upload failed.' });
  }
});

app.patch('/api/resumes/:id/default', requireAuth, (req, res) => {
  try {
    const resume = platformDb.setDefaultResume(req.user.id, req.params.id);
    return res.json({ resume });
  } catch (err) {
    return res.status(404).json({ error: err.message });
  }
});

app.delete('/api/resumes/:id', requireAuth, (req, res) => {
  try {
    const removed = platformDb.deleteResume(req.user.id, req.params.id);
    return res.json({ ok: true, removedId: removed.id });
  } catch (err) {
    return res.status(404).json({ error: err.message });
  }
});

app.get('/api/resumes/:id/download', (req, res) => {
  const resume = platformDb.getResumeById(req.params.id);
  if (!resume) return res.status(404).json({ error: 'Resume not found.' });

  let authorized = false;
  const token = req.query.token ? String(req.query.token) : '';
  if (token) {
    const verified = platformDb.verifySignedResumeToken(token, SESSION_SECRET);
    if (verified && verified.resumeId === resume.id && verified.userId === resume.user_id) {
      authorized = true;
    }
  }

  if (!authorized) {
    const session = getSessionFromReq(req);
    if (session) {
      const dbUser = platformDb.findUserById(session.sub);
      const role = dbUser?.role || session.role || 'candidate';
      if (resume.user_id === session.sub || role === 'admin') {
        authorized = true;
      } else if (role === 'recruiter') {
        const recApps = platformDb.listApplicationsForRecruiter(dbUser || { id: session.sub, role });
        if (recApps.some((a) => a.resume_id === resume.id)) {
          authorized = true;
        }
      }
    }
  }

  if (!authorized) {
    return res.status(403).json({ error: 'Forbidden: you are not authorized to access this resume.' });
  }

  const buffer = platformDb.getResumeFileBuffer(resume);
  if (!buffer) return res.status(404).json({ error: 'Resume file is missing from storage.' });

  const disposition = req.query.preview === '1' ? 'inline' : 'attachment';
  res.setHeader('Content-Type', resume.file_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${disposition}; filename="${resume.file_name}"`);
  return res.send(buffer);
});

// ====== SAVED JOBS ======
app.get('/api/saved-jobs', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ savedJobs: platformDb.listSavedJobs(req.user.id) });
});

app.post('/api/saved-jobs/toggle', requireAuth, (req, res) => {
  const { jobId, jobSnapshot } = req.body || {};
  if (!jobId) return res.status(400).json({ error: 'jobId is required.' });
  const result = platformDb.toggleSavedJob(req.user.id, jobId, jobSnapshot || {});
  const counts = platformDb.getDashboardCounts(req.user.id);
  realtimeHub.emitToUser(req.user.id, 'counts:updated', { counts });
  return res.json({ ...result, counts });
});

// ====== APPLICATIONS & TRACKING ======
app.get('/api/applications', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const status = req.query.status ? String(req.query.status) : '';
  const applications = platformDb.listApplicationsForUser(req.user.id, status);
  const counts = platformDb.getDashboardCounts(req.user.id);
  return res.json({ applications, counts });
});

app.get('/api/applications/my-applications', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const status = req.query.status ? String(req.query.status) : '';
  const allApps = platformDb.listApplicationsForUser(req.user.id, '');
  const applications = status ? allApps.filter((a) => a.status === status) : allApps;
  const counts = platformDb.getDashboardCounts(req.user.id);
  const summary = {
    total: allApps.length,
    submitted: allApps.filter((a) => ['Applied', 'Submitted', 'Pending'].includes(a.status)).length,
    underReview: allApps.filter((a) => a.status === 'Under Review').length,
    shortlisted: allApps.filter((a) => a.status === 'Shortlisted').length,
    interviewScheduled: allApps.filter((a) => ['Interview Scheduled', 'Interview'].includes(a.status)).length,
    rejected: allApps.filter((a) => a.status === 'Rejected').length
  };
  return res.json({ applications, counts, summary });
});

app.post('/api/applications/prepare', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { jobId, jobSnapshot } = req.body || {};
  if (!jobId) return res.status(400).json({ error: 'jobId is required.' });
  const db = platformDb.getDb();
  const internalJob = (db.internalJobs || []).find((j) => String(j.id) === String(jobId));
  const targetJob = internalJob || (jobSnapshot ? { id: jobId, ...jobSnapshot } : null);
  if (!targetJob) return res.status(404).json({ error: 'Job not found.' });

  const existingApps = platformDb.listApplicationsForUser(req.user.id, '');
  const prepared = applicationPrepService.prepareApplication({
    user: req.user,
    job: targetJob,
    existingApplications: existingApps
  });
  return res.json({
    job: atsRouter.annotateJobRouting(targetJob),
    ...prepared
  });
});

app.post('/api/applications/submit', requireAuth, async (req, res) => {
  try {
    const { jobId, jobSnapshot, useProfile, resumeId, submittedData } = req.body || {};
    if (!jobId) return res.status(400).json({ error: 'jobId is required.' });

    const db = platformDb.getDb();
    const internalJob = (db.internalJobs || []).find((j) => String(j.id) === String(jobId));
    const targetJob = internalJob || (jobSnapshot ? { id: jobId, ...jobSnapshot } : null);
    if (!targetJob) return res.status(404).json({ error: 'Job not found.' });

    const route = await atsRouter.resolveApplicationRoute(targetJob);
    if (route.method === 'closed') return res.status(400).json({ error: route.reason });
    if (route.method === 'unverified') return res.status(400).json({ error: route.reason || 'Application destination unavailable.' });

    const existingApps = platformDb.listApplicationsForUser(req.user.id, '');
    const prep = applicationPrepService.prepareApplication({
      user: req.user,
      job: targetJob,
      existingApplications: existingApps
    });

    if (prep.readiness.status === 'already_applied') {
      return res.status(409).json({
        error: prep.readiness.message,
        existingApplicationId: prep.existingApplication?.id || null
      });
    }

    const basePersonal = prep.prefilled.personal;
    const baseEdu = prep.prefilled.education;
    const baseExp = prep.prefilled.experience;
    const mergedSubmitted = useProfile
      ? {
          personal: { ...basePersonal, ...(submittedData?.personal || {}) },
          education: { ...baseEdu, ...(submittedData?.education || {}) },
          professional: {
            experienceLevel: baseExp.level,
            employmentStatus: baseExp.employmentStatus,
            skills: prep.prefilled.skills,
            projects: baseExp.projects,
            ...(submittedData?.professional || {})
          },
          coverLetter: submittedData?.coverLetter ?? prep.prefilled.defaultCoverLetter ?? '',
          certificates: Array.isArray(submittedData?.certificates) ? submittedData.certificates : [],
          screeningAnswers: submittedData?.screeningAnswers || {},
          consentAccepted: true,
          oneClickApplied: true
        }
      : (submittedData || {});

    const selectedResumeId = resumeId || prep.prefilled.defaultResumeId;
    const finalPersonal = mergedSubmitted.personal || {};
    if (!finalPersonal.fullName || !finalPersonal.email || !finalPersonal.phone) {
      return res.status(400).json({ error: 'Full name, email, and phone number are required.' });
    }
    if (targetJob.resume_required !== false) {
      const resume = selectedResumeId ? platformDb.getResumeById(selectedResumeId) : null;
      if (!resume || resume.user_id !== req.user.id) {
        return res.status(400).json({ error: 'Please upload or select a valid resume before submitting.' });
      }
    }

    let atsResult = null;
    if (route.method === 'ats_direct') {
      const resume = selectedResumeId ? platformDb.getResumeById(selectedResumeId) : null;
      const resumeBuffer = resume ? platformDb.getResumeFileBuffer(resume) : null;
      atsResult = await atsRouter.submitToExternalAts({
        provider: route.provider,
        boardSlug: route.boardSlug,
        externalJobId: route.externalJobId,
        personal: finalPersonal,
        coverLetter: mergedSubmitted.coverLetter || '',
        resume: resume ? { ...resume, buffer: resumeBuffer } : null,
        customAnswers: mergedSubmitted.screeningAnswers || {}
      });
    }

    const targetCompanyId = internalJob?.company_id || route.companyId || targetJob?.company_id || null;
    const result = platformDb.saveDraftOrSubmitApplication({
      userId: req.user.id,
      jobId,
      companyId: targetCompanyId,
      employerId: targetCompanyId,
      jobSnapshot: targetJob,
      applicationType: route.method === 'official_website' || route.method === 'verified_ats' ? 'external' : 'internal',
      applicationMethod: route.method,
      applicationSource: targetJob.source || (internalJob ? 'CareerHub Direct' : 'External Feed'),
      authorizationStatus: route.authorizationStatus || 'verified',
      externalApplicationUrl: route.officialUrl || '',
      atsProvider: atsResult?.provider || route.provider || 'careerhub',
      atsApplicationId: atsResult?.atsApplicationId || '',
      submissionReference: atsResult?.submissionReference || '',
      submissionConfirmationType: atsResult ? 'ATS Confirmed' : (useProfile ? 'One-Click Profile' : 'CareerHub Direct'),
      coverLetter: mergedSubmitted.coverLetter || '',
      resumeId: selectedResumeId || null,
      submittedData: mergedSubmitted,
      isDraft: false
    });

    platformDb.recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role || 'candidate',
      action: 'APPLICATION_SUBMITTED',
      targetType: 'application',
      targetId: result.application.id,
      details: { jobId, companyId: targetCompanyId, method: route.method, oneClick: Boolean(useProfile) }
    });
    platformDb.saveDb();

    const counts = platformDb.getDashboardCounts(req.user.id);
    realtimeHub.emitToUser(req.user.id, 'application:created', { application: result.application, counts });
    if (result.notification) realtimeHub.emitToUser(req.user.id, 'notification:new', { notification: result.notification });
    realtimeHub.emitToUser(req.user.id, 'counts:updated', { counts });

    const matchedCompany = targetCompanyId ? (db.employerCompanies || []).find((c) => c.id === targetCompanyId) : null;
    if (internalJob || matchedCompany) {
      const notifyIds = [...new Set([internalJob?.created_by, matchedCompany?.ownerUserId].filter(Boolean))];
      for (const empUserId of notifyIds) {
        const empNotif = platformDb.createNotification({
          userId: empUserId,
          applicationId: result.application.id,
          title: 'New Application Received',
          message: `${finalPersonal.fullName} applied for ${targetJob.title}.`,
          type: 'info'
        });
        realtimeHub.emitToUser(empUserId, 'notification:new', { notification: empNotif });
      }
    }

    return res.status(201).json({
      ...result,
      counts,
      message: useProfile ? 'Applied cleanly using your CareerHub profile!' : 'Application submitted successfully!'
    });
  } catch (err) {
    const status = err.code === 'DUPLICATE_APPLICATION' ? 409 : (err.status || 400);
    return res.status(status).json({ error: err.message || 'Application submission failed.', existingApplicationId: err.existingApplicationId || null });
  }
});

app.get('/api/applications/draft/:jobId', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const drafts = platformDb.listApplicationsForUser(req.user.id, 'Draft');
  const draft = drafts.find((d) => String(d.job_id) === String(req.params.jobId)) || null;
  return res.json({ draft });
});

app.get('/api/applications/:id', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const appRecord = platformDb.getApplicationByIdForActor(req.params.id, req.user);
  if (appRecord === null) return res.status(404).json({ error: 'Application not found.' });
  if (appRecord === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden: you cannot view another user’s application.' });

  let resumeDownloadUrl = null;
  if (appRecord.resume) {
    const token = platformDb.createSignedResumeToken(appRecord.resume.id, appRecord.user_id, SESSION_SECRET, 600);
    resumeDownloadUrl = `/api/resumes/${encodeURIComponent(appRecord.resume.id)}/download?token=${encodeURIComponent(token)}`;
  }
  return res.json({ application: { ...appRecord, resumeDownloadUrl } });
});

app.post('/api/jobs/:id/request-verification', requireAuth, (req, res) => {
  const db = platformDb.getDb();
  const jobId = String(req.params.id || '').trim();
  const { companyName, source } = req.body || {};
  platformDb.recordAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role || 'candidate',
    action: 'JOB_VERIFICATION_REQUESTED',
    targetType: 'job',
    targetId: jobId,
    details: { companyName: String(companyName || ''), source: String(source || '') }
  });
  for (const adminUser of (db.users || []).filter((u) => ['admin', 'moderator'].includes(u.role))) {
    platformDb.createNotification({
      userId: adminUser.id,
      title: 'Employer Verification Requested',
      message: `${req.user.name || 'Candidate'} requested verification for ${companyName || 'an external company'} (${jobId}).`,
      type: 'info'
    });
  }
  platformDb.saveDb();
  return res.json({
    ok: true,
    status: 'pending_review',
    message: 'Verification request recorded for admin and employer review.'
  });
});

app.post('/api/applications/resolve-route', async (req, res) => {
  try {
    const { jobId, job } = req.body || {};
    const db = platformDb.getDb();
    const internalJob = jobId ? (db.internalJobs || []).find((j) => j.id === jobId) : null;
    const targetJob = internalJob || job;
    if (!targetJob) return res.status(404).json({ error: 'Job details not found.' });
    const route = await atsRouter.resolveApplicationRoute(targetJob, { checkRedirects: true });
    return res.json({ route });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not resolve application route.' });
  }
});

app.post('/api/applications', requireAuth, async (req, res) => {
  try {
    const { jobId, jobSnapshot, applicationType, resumeId, submittedData, isDraft } = req.body || {};
    const db = platformDb.getDb();
    const internalJob = (db.internalJobs || []).find((j) => j.id === jobId);
    if (internalJob && !isDraft && internalJob.status !== 'Published' && internalJob.status !== 'active') {
      return res.status(400).json({ error: `This job is not accepting applications (status: ${internalJob.status}).` });
    }

    const targetJob = internalJob || { id: jobId, ...(jobSnapshot || {}), application_type: applicationType || 'external' };
    const route = isDraft ? { method: 'careerhub_direct', code: 'A', provider: 'careerhub' } : await atsRouter.resolveApplicationRoute(targetJob);

    if (!isDraft && route.method === 'closed') {
      return res.status(400).json({ error: route.reason });
    }
    if (!isDraft && route.method === 'unverified') {
      return res.status(400).json({ error: route.reason || 'Application destination could not be verified.' });
    }

    let atsResult = null;
    if (!isDraft && route.method === 'ats_direct') {
      // Pre-validate fields & duplicate BEFORE calling external ATS API
      const personal = submittedData?.personal || {};
      if (!personal.fullName || !personal.email || !personal.phone) {
        return res.status(400).json({ error: 'Full Name, Email Address, and Phone Number are required.' });
      }
      if (!submittedData?.consentAccepted) {
        return res.status(400).json({ error: 'You must accept the declaration checkbox before submitting.' });
      }
      const resume = resumeId ? platformDb.getResumeById(resumeId) : null;
      if (!resume || resume.user_id !== req.user.id) {
        return res.status(400).json({ error: 'Please select a valid resume before submitting.' });
      }
      const resumeBuffer = platformDb.getResumeFileBuffer(resume);
      try {
        atsResult = await atsRouter.submitToExternalAts({
          provider: route.provider,
          boardSlug: route.boardSlug,
          externalJobId: route.externalJobId,
          personal,
          coverLetter: submittedData?.coverLetter || '',
          resume: { ...resume, buffer: resumeBuffer },
          customAnswers: submittedData?.customAnswers || {}
        });
      } catch (atsErr) {
        const code = atsErr.code === 'ATS_TIMEOUT' ? 504 : atsErr.code === 'ATS_AUTH_FAILED' ? 502 : (atsErr.status || 400);
        return res.status(code).json({
          error: atsErr.message || 'External ATS submission failed.',
          atsErrorCode: atsErr.code || 'ATS_FAILED',
          retryable: atsErr.code === 'ATS_TIMEOUT'
        });
      }
    }

    const result = platformDb.saveDraftOrSubmitApplication({
      userId: req.user.id,
      jobId,
      companyId: internalJob?.company_id || jobSnapshot?.company_id || null,
      jobSnapshot,
      applicationType: route.method === 'official_website' ? 'external' : (applicationType || 'internal'),
      applicationMethod: route.method,
      externalApplicationUrl: route.officialUrl || jobSnapshot?.applyLink || '',
      atsProvider: atsResult?.provider || route.provider || '',
      atsApplicationId: atsResult?.atsApplicationId || '',
      submissionReference: atsResult?.submissionReference || '',
      submissionConfirmationType: route.method === 'official_website'
        ? 'Pending User Confirmation'
        : (atsResult ? 'ATS Confirmed' : 'CareerHub Direct'),
      coverLetter: submittedData?.coverLetter || '',
      resumeId,
      submittedData,
      isDraft: Boolean(isDraft)
    });
    const counts = platformDb.getDashboardCounts(req.user.id);
    realtimeHub.emitToUser(req.user.id, 'application:created', { application: result.application, counts });
    if (result.notification) {
      realtimeHub.emitToUser(req.user.id, 'notification:new', { notification: result.notification });
    }
    realtimeHub.emitToUser(req.user.id, 'counts:updated', { counts });

    if (!isDraft && internalJob) {
      const company = (db.employerCompanies || []).find((c) => c.id === internalJob.company_id);
      const notifyIds = [...new Set([internalJob.created_by, company?.ownerUserId].filter(Boolean))];
      for (const empUserId of notifyIds) {
        const empNotif = platformDb.createNotification({
          userId: empUserId,
          applicationId: result.application.id,
          title: 'New Application Received',
          message: `${submittedData?.personal?.fullName || req.user.name || 'A candidate'} applied for ${internalJob.title}.`,
          type: 'info'
        });
        realtimeHub.emitToUser(empUserId, 'notification:new', { notification: empNotif });
      }
    }
    return res.status(201).json({ ...result, route, counts });
  } catch (err) {
    const status = err.code === 'DUPLICATE_APPLICATION' ? 409 : 400;
    return res.status(status).json({ error: err.message, existingApplicationId: err.existingApplicationId || null });
  }
});

app.post('/api/applications/:id/confirm-external', requireAuth, (req, res) => {
  try {
    const confirmed = req.body?.confirmed !== false;
    const result = platformDb.confirmExternalApplication(req.user.id, req.params.id, req.body?.notes || '', confirmed);
    const counts = platformDb.getDashboardCounts(req.user.id);
    realtimeHub.emitToUser(req.user.id, 'application:status_changed', { application: result.application, event: result.event, counts });
    if (result.notification) realtimeHub.emitToUser(req.user.id, 'notification:new', { notification: result.notification });
    realtimeHub.emitToUser(req.user.id, 'counts:updated', { counts });
    return res.json({ ...result, counts });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/applications/:id/withdraw', requireAuth, (req, res) => {
  try {
    const result = platformDb.withdrawApplication(req.user.id, req.params.id, req.body?.reason || '');
    const counts = platformDb.getDashboardCounts(req.user.id);
    realtimeHub.emitToUser(req.user.id, 'application:status_changed', { application: result.application, event: result.event, counts });
    if (result.notification) realtimeHub.emitToUser(req.user.id, 'notification:new', { notification: result.notification });
    realtimeHub.emitToUser(req.user.id, 'counts:updated', { counts });
    return res.json({ ...result, counts });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ====== NOTIFICATIONS ======
app.get('/api/notifications', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json(platformDb.listNotifications(req.user.id));
});

app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
  const item = platformDb.markNotificationRead(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Notification not found.' });
  return res.json({ notification: item, ...platformDb.listNotifications(req.user.id) });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  platformDb.markAllNotificationsRead(req.user.id);
  return res.json({ ok: true, ...platformDb.listNotifications(req.user.id) });
});

// ====== RECRUITER & ADMIN ======
app.get('/api/recruiter/applications', requireAuth, requireRole('employer', 'recruiter', 'admin'), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const applications = platformDb.listApplicationsForRecruiter(req.user).map((a) => {
    let resumeDownloadUrl = null;
    if (a.resume) {
      const token = platformDb.createSignedResumeToken(a.resume.id, a.user_id, SESSION_SECRET, 600);
      resumeDownloadUrl = `/api/resumes/${encodeURIComponent(a.resume.id)}/download?token=${encodeURIComponent(token)}`;
    }
    return { ...a, resumeDownloadUrl };
  });
  return res.json({ applications, internalJobs: platformDb.listInternalJobs({ includeInactive: true }) });
});

app.post('/api/recruiter/jobs', requireAuth, requireRole('employer', 'recruiter', 'admin'), (req, res) => {
  try {
    const job = platformDb.createInternalJob({
      ...req.body,
      company_id: req.user.companyId || req.body?.company_id,
      createdBy: req.user.id
    });
    return res.status(201).json({ job });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.patch('/api/recruiter/applications/:id/status', requireAuth, requireRole('employer', 'recruiter', 'admin'), (req, res) => {
  try {
    const { status, description, notes } = req.body || {};
    const result = platformDb.updateApplicationStatus({
      actorUser: req.user,
      applicationId: req.params.id,
      newStatus: status,
      description,
      notes
    });
    const counts = platformDb.getDashboardCounts(result.application.user_id);
    realtimeHub.emitToUser(result.application.user_id, 'application:status_changed', {
      application: result.application,
      event: result.event,
      counts
    });
    if (result.notification) {
      realtimeHub.emitToUser(result.application.user_id, 'notification:new', { notification: result.notification });
    }
    realtimeHub.emitToUser(result.application.user_id, 'counts:updated', { counts });
    return res.json({ ...result, candidateCounts: counts });
  } catch (err) {
    const code = String(err.message || '').startsWith('Forbidden') ? 403 : 400;
    return res.status(code).json({ error: err.message });
  }
});

app.get('/api/admin/overview', requireAuth, requireRole('admin'), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json(platformDb.getAdminOverview());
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
        companyWebsite: '',
        source_job_url: applyUrl,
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
        companyWebsite: '',
        source_job_url: applyUrl,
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
        companyWebsite: '',
        source_job_url: applyUrl,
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
  const internalJobs = platformDb.listInternalJobs().map((j) => ({ ...j, application_type: 'internal' }));
  const externalJobs = jobs.map((j) => ({ ...j, application_type: j.application_type || 'external' }));
  let workingJobs = [...internalJobs, ...externalJobs];

  if (companyFilters.length > 0) {
    const probed = await probeMissingCompanies(companyFilters, workingJobs);
    if (probed.length > 0) {
      const seen = new Set(workingJobs.map((j) => `${j.title.toLowerCase()}|${j.company.toLowerCase()}`));
      for (const pj of probed) {
        const key = `${pj.title.toLowerCase()}|${pj.company.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          workingJobs.push({ ...pj, application_type: 'external' });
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
    jobs: filtered.map((j) => atsRouter.annotateJobRouting(j)),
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

  const lastCheckedAt = new Date().toISOString();
  const postedMs = job.postedAt ? new Date(job.postedAt).getTime() : Date.now();
  const ageDays = Number.isFinite(postedMs) ? Math.max(0, (Date.now() - postedMs) / 86400000) : 0;
  let freshnessState = 'Recently checked';
  if (ageDays > 7) freshnessState = 'Stale';
  else if (ageDays > 3) freshnessState = 'Recheck required';
  else if (ageDays > 1) freshnessState = 'Check recommended';

  return {
    ...job,
    experienceLevel,
    employmentType,
    workMode,
    education: 'Any Qualification',
    salaryLpa,
    lastCheckedAt,
    freshnessState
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

// Liveness & Readiness Probes
app.get('/api/health', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const dbHealth = await pgPool.healthCheck();
  const statusCode = dbHealth.configured && !dbHealth.connected ? 503 : 200;
  return res.status(statusCode).json({
    status: statusCode === 200 ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    database: dbHealth
  });
});

app.get('/api/ready', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const dbHealth = await pgPool.healthCheck();
  if (dbHealth.configured && !dbHealth.connected) {
    return res.status(503).json({ ready: false, database: dbHealth });
  }
  return res.status(200).json({ ready: true, database: dbHealth });
});

const authRateMap = new Map();
function authRateLimit(req, res, next) {
  const ip = req.ip || 'local';
  const now = Date.now();
  const entry = authRateMap.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60000;
  }
  entry.count += 1;
  authRateMap.set(ip, entry);
  if (entry.count > 20) {
    return res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute and try again.' });
  }
  next();
}
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/register-candidate', '/api/auth/register-employer', '/api/auth/register-recruiter', '/api/auth/forgot-password', '/api/auth/reset-password'], authRateLimit);

// Mount multi-role marketplace routes
app.use(createMarketplaceRouter({
  requireAuth,
  requireRole,
  issueSessionForUser,
  getLiveJobsSnapshot: () => cachedLiveJobs.jobs || []
}));

// Block non-public directories, server source, DB files, and dotfiles before static serving
const BLOCKED_STATIC_PREFIXES = ['/data/', '/private_uploads/', '/services/', '/routes/', '/migrations/', '/scripts/', '/tests/'];
const BLOCKED_STATIC_EXACT = new Set(['/server.js', '/package.json', '/package-lock.json']);
app.use((req, res, next) => {
  const p = (req.path || '').toLowerCase();
  if (
    BLOCKED_STATIC_EXACT.has(p) ||
    p.startsWith('/.') ||
    p.includes('/.') ||
    BLOCKED_STATIC_PREFIXES.some((prefix) => p === prefix.slice(0, -1) || p.startsWith(prefix)) ||
    /\.(json|sql|md|log|env|bak|yml|yaml)$/i.test(p)
  ) {
    return res.status(404).send('Not found');
  }
  return next();
});

// Static files from current directory (dotfiles denied, safe asset caching)
app.use(express.static(__dirname, {
  dotfiles: 'deny',
  etag: true,
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

app.get('/favicon.ico', (req, res) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="g" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2563EB"/><stop offset="100%" stop-color="#06B6D4"/></linearGradient></defs><rect width="40" height="40" rx="11" fill="url(#g)"/><path d="M25.5 14.5A8 8 0 1 0 25.5 25.5" fill="none" stroke="white" stroke-width="3.2" stroke-linecap="round"/><path d="M21 20H29M29 20L26 17M29 20L26 23" fill="none" stroke="#A5F3FC" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// Global error handler (never leak stack traces in responses)
app.use((err, req, res, next) => {
  console.error('[CareerHub] Unhandled request error:', err && err.message ? err.message : err);
  if (res.headersSent) return next(err);
  return res.status(err?.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (err?.message || 'Internal server error')
  });
});

if (require.main === module) {
  const PORT = process.env.PORT || 8000;
  pgSyncBridge.bootstrapPostgres(platformDb, companyStore).catch(() => {});
  emailScheduler.startScheduler();
  const server = app.listen(PORT, () => {
    console.log(`CareerHub server running at http://localhost:${PORT}`);
    if (!IS_GOOGLE_CONFIGURED) {
      console.warn('[CareerHub] GOOGLE_CLIENT_ID is not configured. Google Sign-In will display setup instructions.');
    }
  });

  const gracefulShutdown = async (signal) => {
    console.log(`[CareerHub] Received ${signal}. Shutting down gracefully...`);
    emailScheduler.stopScheduler();
    const forceTimer = setTimeout(() => {
      console.error('[CareerHub] Forced shutdown after 10s timeout.');
      process.exit(1);
    }, 10000);
    if (typeof forceTimer.unref === 'function') forceTimer.unref();

    server.close(async () => {
      try {
        await pgPool.closePool();
      } catch {}
      clearTimeout(forceTimer);
      console.log('[CareerHub] HTTP server and PostgreSQL pool closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

module.exports = app;

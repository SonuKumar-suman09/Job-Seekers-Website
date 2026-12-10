const net = require('net');
const companyStore = require('./companyStore');
const platformDb = require('./platformDb');

/**
 * Modular ATS Integration & Smart Application Routing Engine.
 * Four Application Categories:
 * - careerhub_direct: CareerHub internal applications
 * - ats_direct / verified_ats: Verified ATS (Greenhouse, Lever, Workday, SmartRecruiters, Ashby, Workable)
 * - official_website: Verified Official Employer Website
 * - unverified / closed: Aggregator / Unverified / Expired (blocked from direct redirect)
 */

const AGGREGATOR_DOMAINS = new Set([
  'indeed.com', 'in.indeed.com', 'glassdoor.com', 'glassdoor.co.in',
  'naukri.com', 'shine.com', 'timesjobs.com', 'monster.com', 'foundit.in',
  'ziprecruiter.com', 'simplyhired.com', 'jooble.org', 'adzuna.com', 'adzuna.in',
  'talent.com', 'careerjet.com', 'careerjet.co.in', 'jobrapido.com',
  'neuvoo.com', 'snagajob.com', 'jobdiagnosis.com', 'freshersworld.com',
  'apna.co', 'workindia.in', 'quikr.com', 'olx.in',
  'remotive.com', 'jobicy.com', 'remoteok.com', 'weworkremotely.com',
  'wellfound.com', 'angel.co', 'himalayas.app', 'workingnomads.com',
  'flexjobs.com', 'dynamitejobs.com', 'builtin.com'
]);

const VERIFIED_ATS_HOSTS = [
  { hostSuffix: 'boards.greenhouse.io', provider: 'greenhouse', tenantInHost: false },
  { hostSuffix: 'boards.eu.greenhouse.io', provider: 'greenhouse', tenantInHost: false },
  { hostSuffix: 'job-boards.greenhouse.io', provider: 'greenhouse', tenantInHost: false },
  { hostSuffix: 'job-boards.eu.greenhouse.io', provider: 'greenhouse', tenantInHost: false },
  { hostSuffix: 'jobs.lever.co', provider: 'lever', tenantInHost: false },
  { hostSuffix: 'jobs.ashbyhq.com', provider: 'ashby', tenantInHost: false },
  { hostSuffix: 'apply.workable.com', provider: 'workable', tenantInHost: false },
  { hostSuffix: 'jobs.smartrecruiters.com', provider: 'smartrecruiters', tenantInHost: false },
  { hostSuffix: 'myworkdayjobs.com', provider: 'workday', tenantInHost: true },
  { hostSuffix: 'myworkdaysite.com', provider: 'workday', tenantInHost: true }
];

const OPEN_REDIRECT_PARAMS = ['redirect', 'redirect_uri', 'redirect_url', 'next', 'url', 'target', 'dest', 'destination', 'goto', 'to'];

function isPrivateOrLocalHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  const ipVer = net.isIP(h);
  if (ipVer === 4) {
    const parts = h.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (ipVer === 6) {
    if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return false;
}

function validateSafeHttpsUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: false, reason: 'No application URL provided.' };
  if (/^(javascript|data|file|vbscript|about|blob):/i.test(trimmed)) {
    return { ok: false, reason: 'Unsafe URL scheme rejected by CareerHub security policy.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Invalid application URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS application URLs are permitted.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs containing embedded credentials are not permitted.' };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (isPrivateOrLocalHostname(hostname)) {
    return { ok: false, reason: 'Private, loopback, or internal network URLs are blocked.' };
  }
  for (const param of OPEN_REDIRECT_PARAMS) {
    const val = parsed.searchParams.get(param);
    if (val && /^https?:\/\//i.test(val)) {
      try {
        const inner = new URL(val);
        const innerHost = inner.hostname.toLowerCase().replace(/^www\./, '');
        if (isPrivateOrLocalHostname(innerHost) || isAggregatorDomain(innerHost)) {
          return { ok: false, reason: 'Open redirect to an unsafe or aggregator destination is blocked.' };
        }
      } catch {
        return { ok: false, reason: 'Malformed redirect parameter rejected.' };
      }
    }
  }
  return {
    ok: true,
    url: parsed.toString(),
    hostname,
    pathname: parsed.pathname
  };
}

function normalizeHostname(rawUrl) {
  const check = validateSafeHttpsUrl(rawUrl);
  if (!check.ok) return null;
  return { url: check.url, hostname: check.hostname, pathname: check.pathname };
}

function isAggregatorDomain(hostname) {
  if (!hostname) return true;
  for (const agg of AGGREGATOR_DOMAINS) {
    if (hostname === agg || hostname.endsWith(`.${agg}`)) return true;
  }
  return false;
}

function normalizeSlugToken(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function resolveCanonicalCompany(job) {
  const companies = companyStore.getAllCompanies() || [];
  const compName = String(job?.company || '').trim().toLowerCase();
  const siteParsed = normalizeHostname(job?.companyWebsite);
  const siteRoot = siteParsed ? siteParsed.hostname : '';

  return companies.find((c) => {
    if (job?.company_id && c.company_id === job.company_id) return true;
    const cSite = normalizeHostname(c.website);
    if (siteRoot && cSite && (siteRoot === cSite.hostname || siteRoot.endsWith(`.${cSite.hostname}`))) return true;
    const names = [c.display_name, c.official_name, ...(Array.isArray(c.aliases) ? c.aliases : [])]
      .map((x) => String(x || '').trim().toLowerCase())
      .filter(Boolean);
    return compName && names.includes(compName);
  }) || null;
}

function findRegisteredEmployerCompany(job) {
  let db;
  try {
    db = platformDb.getDb();
  } catch {
    return null;
  }
  const employers = db?.employerCompanies || [];
  if (!employers.length) return null;

  const compName = String(job?.company || '').trim().toLowerCase();
  const siteParsed = normalizeHostname(job?.companyWebsite);
  const siteRoot = siteParsed && !isAggregatorDomain(siteParsed.hostname) ? siteParsed.hostname : '';

  return employers.find((c) => {
    if (job?.company_id && c.id === job.company_id) return true;
    const cDomain = String(c.verifiedDomain || '').trim().toLowerCase().replace(/^www\./, '') ||
      (normalizeHostname(c.website)?.hostname || '');
    if (siteRoot && cDomain && !cDomain.includes('vercel.app') && (siteRoot === cDomain || siteRoot.endsWith(`.${cDomain}`))) {
      return true;
    }
    const cNames = [c.officialName, c.legalName, ...(Array.isArray(c.aliases) ? c.aliases : [])]
      .map((x) => String(x || '').trim().toLowerCase())
      .filter(Boolean);
    return compName && cNames.includes(compName);
  }) || null;
}

function doesAtsTenantMatchEmployer(ats, parsed, job, canonicalCompany) {
  let tenant = '';
  if (ats.tenantInHost) {
    // e.g. acme.wd1.myworkdayjobs.com -> "acme"
    tenant = parsed.hostname.split('.')[0] || '';
  } else {
    const segs = parsed.pathname.split('/').filter(Boolean);
    tenant = segs[0] || '';
    if (segs.length < 2) return false;
  }
  const tenantToken = normalizeSlugToken(tenant);
  if (!tenantToken || tenantToken.length < 2) return false;

  const candidateTokens = new Set();
  const addToken = (val) => {
    const t = normalizeSlugToken(val);
    if (t.length >= 2) candidateTokens.add(t);
  };

  addToken(job?.company);
  if (job?.companyWebsite) {
    const wp = normalizeHostname(job.companyWebsite);
    if (wp) addToken(wp.hostname.split('.')[0]);
  }
  if (canonicalCompany) {
    addToken(canonicalCompany.display_name);
    addToken(canonicalCompany.official_name);
    (canonicalCompany.aliases || []).forEach(addToken);
    const cp = normalizeHostname(canonicalCompany.website);
    if (cp) addToken(cp.hostname.split('.')[0]);
  }

  // If no company metadata is present at all, cannot validate employer identity
  if (candidateTokens.size === 0) return false;
  for (const tok of candidateTokens) {
    if (tenantToken === tok || tenantToken.includes(tok) || tok.includes(tenantToken)) {
      return true;
    }
  }
  return false;
}

function getGreenhouseBoardToken(boardSlug) {
  if (!boardSlug) return '';
  const slugKey = String(boardSlug).toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return String(
    process.env[`GREENHOUSE_BOARD_TOKEN_${slugKey}`] ||
    process.env.GREENHOUSE_JOB_BOARD_API_KEY ||
    ''
  ).trim();
}

function getLeverPostingKey(boardSlug) {
  if (!boardSlug) return '';
  const slugKey = String(boardSlug).toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return String(
    process.env[`LEVER_POSTING_KEY_${slugKey}`] ||
    process.env.LEVER_API_KEY ||
    ''
  ).trim();
}

function extractAtsMetaFromJob(job) {
  const id = String(job?.id || '');
  if (id.startsWith('gh-')) {
    const rest = id.slice(3);
    const lastDash = rest.lastIndexOf('-');
    if (lastDash > 0) {
      return { provider: 'greenhouse', boardSlug: rest.slice(0, lastDash), externalJobId: rest.slice(lastDash + 1) };
    }
  }
  if (id.startsWith('lever-')) {
    const rest = id.slice(6);
    const firstDash = rest.indexOf('-');
    if (firstDash > 0) {
      return { provider: 'lever', boardSlug: rest.slice(0, firstDash), externalJobId: rest.slice(firstDash + 1) };
    }
  }
  const parsed = normalizeHostname(job?.applyLink || job?.application_url);
  if (parsed) {
    for (const ats of VERIFIED_ATS_HOSTS) {
      if (parsed.hostname === ats.hostSuffix || parsed.hostname.endsWith(`.${ats.hostSuffix}`)) {
        const segs = parsed.pathname.split('/').filter(Boolean);
        return {
          provider: ats.provider,
          boardSlug: ats.tenantInHost ? parsed.hostname.split('.')[0] : (segs[0] || ''),
          externalJobId: segs[segs.length - 1] || ''
        };
      }
    }
  }
  return { provider: '', boardSlug: '', externalJobId: '' };
}

/**
 * Verifies whether an external URL is an official company website or verified ATS-hosted page.
 * Rejects aggregators, non-HTTPS URLs, private/local IPs, open redirects, and mismatched ATS boards.
 */
function verifyOfficialApplicationUrl(job) {
  const rawApply = job?.applyLink || job?.application_url;
  const safety = validateSafeHttpsUrl(rawApply);
  if (!safety.ok) {
    return { verified: false, reason: safety.reason };
  }
  const applyParsed = { url: safety.url, hostname: safety.hostname, pathname: safety.pathname };

  if (isAggregatorDomain(applyParsed.hostname)) {
    return {
      verified: false,
      reason: 'This listing points to a third-party job aggregator. Direct employer verification is unavailable.'
    };
  }

  const canonicalCompany = resolveCanonicalCompany(job);

  // 1. Check verified ATS-hosted job URL (Greenhouse, Lever, Workday, SmartRecruiters, Ashby, Workable)
  for (const ats of VERIFIED_ATS_HOSTS) {
    if (applyParsed.hostname === ats.hostSuffix || applyParsed.hostname.endsWith(`.${ats.hostSuffix}`)) {
      if (!doesAtsTenantMatchEmployer(ats, applyParsed, job, canonicalCompany)) {
        return {
          verified: false,
          reason: `ATS board domain (${applyParsed.hostname}) could not be verified as belonging to ${job?.company || 'this employer'}.`
        };
      }
      return {
        verified: true,
        category: 'verified_ats',
        url: applyParsed.url,
        domain: applyParsed.hostname,
        atsProvider: ats.provider,
        reason: `Verified ${ats.provider} official employer board.`
      };
    }
  }

  // 2. Check official company website domain match (job.companyWebsite or canonical verified company)
  const companySites = [
    normalizeHostname(job?.companyWebsite),
    canonicalCompany?.verification_status === 'verified' ? normalizeHostname(canonicalCompany.website) : null
  ].filter((p) => p && !isAggregatorDomain(p.hostname));

  for (const companyParsed of companySites) {
    const sameRoot =
      applyParsed.hostname === companyParsed.hostname ||
      applyParsed.hostname.endsWith(`.${companyParsed.hostname}`) ||
      companyParsed.hostname.endsWith(`.${applyParsed.hostname}`);
    if (sameRoot) {
      return {
        verified: true,
        category: 'official_website',
        url: applyParsed.url,
        domain: applyParsed.hostname,
        atsProvider: '',
        reason: 'Verified official company career domain.'
      };
    }
  }

  // 3. Employer-created internal/custom job with explicit verified company website
  if (job?.application_type === 'internal' && companySites.length > 0) {
    return {
      verified: true,
      category: 'careerhub_direct',
      url: applyParsed.url,
      domain: applyParsed.hostname,
      atsProvider: 'careerhub',
      reason: 'Verified CareerHub employer listing.'
    };
  }

  return {
    verified: false,
    reason: `Unverified destination domain (${applyParsed.hostname}) does not match the employer's official career site or an authorized ATS.`
  };
}

/**
 * Revalidates HTTP redirect chains server-side (max 3 hops) to prevent open-redirect / SSRF bypasses.
 */
async function revalidateUrlRedirects(targetUrl) {
  let current = targetUrl;
  for (let hop = 0; hop < 3; hop += 1) {
    const check = validateSafeHttpsUrl(current);
    if (!check.ok) return { ok: false, reason: check.reason };
    if (isAggregatorDomain(check.hostname)) {
      return { ok: false, reason: 'Redirect destination resolves to a blocked third-party aggregator.' };
    }
    try {
      const res = await fetch(current, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(2500),
        headers: { 'User-Agent': 'CareerHub-URL-Verifier/1.0' }
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) break;
        current = new URL(loc, current).toString();
        continue;
      }
      return { ok: true, finalUrl: current };
    } catch {
      // Network timeout/offline: rely on static HTTPS & host verification without failing valid boards
      return { ok: true, finalUrl: current };
    }
  }
  return { ok: true, finalUrl: current };
}

/**
 * Resolves the exact application method (Method A, B, or C) for a job.
 */
async function resolveApplicationRoute(job, options = {}) {
  if (!job) {
    return { method: 'unverified', code: 'C', reason: 'Job not found.' };
  }
  const nowMs = Date.now();
  const isExpiredByDate = job.expiresAt && !Number.isNaN(Date.parse(job.expiresAt)) && Date.parse(job.expiresAt) <= nowMs;
  if (isExpiredByDate || (job.status && !['Published', 'active', 'published'].includes(job.status))) {
    return {
      method: 'closed',
      code: 'C',
      reason: `This job is no longer accepting applications (status: ${isExpiredByDate ? 'expired' : job.status}).`
    };
  }

  // Category A: CareerHub Direct Internal Employer Job OR Verified Employer Authorizing Internal Applications
  const matchedEmployer = findRegisteredEmployerCompany(job);
  if (job.application_type === 'internal') {
    return {
      method: 'careerhub_direct',
      code: 'A',
      provider: 'careerhub',
      companyId: job.company_id || matchedEmployer?.id || null,
      authorizationStatus: 'verified',
      directSubmissionSupported: true,
      questions: Array.isArray(job.questions) ? job.questions : [],
      reason: 'Direct submission via CareerHub ATS.'
    };
  }
  if (matchedEmployer && matchedEmployer.verificationStatus === 'verified' && matchedEmployer.authorizeInternalApplications) {
    return {
      method: 'careerhub_direct',
      code: 'A',
      provider: 'careerhub',
      companyId: matchedEmployer.id,
      authorizationStatus: 'authorized_employer',
      directSubmissionSupported: true,
      questions: [],
      reason: `Direct CareerHub application authorized by verified employer ${matchedEmployer.officialName}.`
    };
  }

  // Category B1: Authorized Greenhouse / Lever Direct ATS API when server credentials exist
  const atsMeta = extractAtsMetaFromJob(job);
  const official = verifyOfficialApplicationUrl(job);
  if (official.verified && atsMeta.provider === 'greenhouse' && atsMeta.boardSlug && atsMeta.externalJobId) {
    const apiKey = getGreenhouseBoardToken(atsMeta.boardSlug);
    if (apiKey) {
      let questions = [];
      try {
        questions = await fetchGreenhouseQuestions(atsMeta.boardSlug, atsMeta.externalJobId);
      } catch {}
      return {
        method: 'ats_direct',
        code: 'A',
        provider: 'greenhouse',
        boardSlug: atsMeta.boardSlug,
        externalJobId: atsMeta.externalJobId,
        directSubmissionSupported: true,
        questions,
        reason: 'Authorized direct submission via Greenhouse Job Board API.'
      };
    }
  }
  if (official.verified && atsMeta.provider === 'lever' && atsMeta.boardSlug && atsMeta.externalJobId) {
    const apiKey = getLeverPostingKey(atsMeta.boardSlug);
    if (apiKey) {
      return {
        method: 'ats_direct',
        code: 'A',
        provider: 'lever',
        boardSlug: atsMeta.boardSlug,
        externalJobId: atsMeta.externalJobId,
        directSubmissionSupported: true,
        questions: [],
        reason: 'Authorized direct submission via Lever Postings API.'
      };
    }
  }

  // Category B2 / C: Verified ATS Board or Official Employer Website
  if (official.verified) {
    if (options.checkRedirects) {
      const hopCheck = await revalidateUrlRedirects(official.url);
      if (!hopCheck.ok) {
        return {
          method: 'unverified',
          code: 'C',
          provider: '',
          directSubmissionSupported: false,
          reason: hopCheck.reason
        };
      }
    }
    return {
      method: official.category === 'verified_ats' ? 'verified_ats' : 'official_website',
      code: 'B',
      provider: official.atsProvider || atsMeta.provider || 'official_website',
      officialUrl: official.url,
      officialDomain: official.domain,
      directSubmissionSupported: false,
      reason: official.reason
    };
  }

  // Category D: Unverified / Aggregator (check if employer claim/verification is pending review)
  if (matchedEmployer && matchedEmployer.verificationStatus === 'pending_review') {
    return {
      method: 'pending_review',
      code: 'C',
      provider: '',
      companyId: matchedEmployer.id,
      directSubmissionSupported: false,
      reason: `Employer verification for ${matchedEmployer.officialName} is pending admin review.`
    };
  }

  return {
    method: 'unverified',
    code: 'C',
    provider: '',
    directSubmissionSupported: false,
    reason: official.reason || 'Application destination unavailable or unverified.'
  };
}

/**
 * Fetch job-specific questions from Greenhouse Job Board API.
 */
async function fetchGreenhouseQuestions(boardSlug, jobId) {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardSlug)}/jobs/${encodeURIComponent(jobId)}?questions=true`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-ATS/1.0' }
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.questions) ? data.questions : [];
}

/**
 * Submit a real application to Greenhouse Job Board API using server-side board token.
 */
async function submitToGreenhouse({ boardSlug, externalJobId, personal, coverLetter, resume, customAnswers }) {
  const apiKey = getGreenhouseBoardToken(boardSlug);
  if (!apiKey) {
    const err = new Error(`Greenhouse submission API credentials are not configured for board "${boardSlug}".`);
    err.code = 'ATS_AUTH_FAILED';
    err.status = 502;
    throw err;
  }

  const parts = String(personal?.fullName || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ') || parts[0] || '';

  const form = new FormData();
  form.append('first_name', firstName);
  form.append('last_name', lastName);
  form.append('email', String(personal?.email || '').trim());
  if (personal?.phone) form.append('phone', String(personal.phone).trim());
  if (personal?.location) form.append('location', String(personal.location).trim());
  if (coverLetter) form.append('cover_letter_text', String(coverLetter));

  if (resume && resume.buffer) {
    const blob = new Blob([resume.buffer], { type: resume.file_type || 'application/pdf' });
    form.append('resume', blob, resume.file_name || 'resume.pdf');
  }
  if (customAnswers && typeof customAnswers === 'object') {
    for (const [k, v] of Object.entries(customAnswers)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        form.append(k, String(v));
      }
    }
  }

  const endpoint = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardSlug)}/jobs/${encodeURIComponent(externalJobId)}`;
  const authHeader = 'Basic ' + Buffer.from(`${apiKey}:`).toString('base64');

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: authHeader, Accept: 'application/json' },
      body: form
    });
  } catch (networkErr) {
    const err = new Error(
      networkErr.name === 'TimeoutError'
        ? 'Greenhouse ATS timed out while submitting your application. Please try again.'
        : `Greenhouse network error: ${networkErr.message}`
    );
    err.code = networkErr.name === 'TimeoutError' ? 'ATS_TIMEOUT' : 'ATS_NETWORK_ERROR';
    err.status = networkErr.name === 'TimeoutError' ? 504 : 502;
    throw err;
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload.error || payload.message || `Greenhouse rejected application (${res.status}).`);
    err.code = res.status === 401 || res.status === 403 ? 'ATS_AUTH_FAILED' : 'ATS_REJECTED';
    err.status = res.status === 401 || res.status === 403 ? 502 : 400;
    err.providerPayload = payload;
    throw err;
  }

  return {
    provider: 'greenhouse',
    atsApplicationId: String(payload.id || payload.application_id || ''),
    submissionReference: String(payload.id || `GH-${boardSlug}-${externalJobId}`),
    rawResponse: payload
  };
}

async function submitToExternalAts(params) {
  if (params.provider === 'greenhouse') {
    return submitToGreenhouse(params);
  }
  const err = new Error(`Direct API submission is not enabled for ATS provider "${params.provider}".`);
  err.code = 'ATS_UNSUPPORTED';
  err.status = 400;
  throw err;
}

/**
 * Annotates a job object with routing provenance & verification fields for /api/jobs responses.
 */
function annotateJobRouting(job) {
  if (!job) return job;
  const now = new Date().toISOString();
  const atsMeta = extractAtsMetaFromJob(job);
  const companyParsed = normalizeHostname(job.companyWebsite);
  const companyDomain = companyParsed ? companyParsed.hostname : '';
  const sourceUrl = String(job.source_job_url || job.original_url || job.applyLink || '').trim();

  const isExpiredByDate = job.expiresAt && !Number.isNaN(Date.parse(job.expiresAt)) && Date.parse(job.expiresAt) <= Date.now();
  if (isExpiredByDate || (job.status && !['Published', 'active', 'published'].includes(job.status))) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_url: sourceUrl,
      original_company_career_url: job.original_company_career_url || '',
      ats_provider: atsMeta.provider || '',
      ats_job_id: atsMeta.externalJobId || '',
      company_domain: companyDomain,
      verified_domain: '',
      application_method: 'closed',
      application_url: '',
      url_verification_status: 'closed',
      verification_status: 'closed',
      verification_reason: `Listing status is ${isExpiredByDate ? 'expired' : job.status}.`,
      last_checked_at: now
    };
  }

  const matchedEmployer = findRegisteredEmployerCompany(job);

  if (job.application_type === 'internal') {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_url: sourceUrl,
      original_company_career_url: job.original_company_career_url || (companyParsed ? companyParsed.url : ''),
      ats_provider: 'careerhub',
      ats_job_id: String(job.id),
      company_id: job.company_id || matchedEmployer?.id || null,
      employer_id: job.company_id || matchedEmployer?.id || null,
      company_domain: companyDomain,
      verified_domain: companyDomain || 'careerhub',
      application_method: 'careerhub_direct',
      authorization_status: 'verified',
      application_source: job.source || 'CareerHub',
      application_url: '',
      url_verification_status: 'verified',
      verification_status: 'verified',
      verification_reason: 'Hosted directly on CareerHub.',
      last_checked_at: now
    };
  }

  if (matchedEmployer && matchedEmployer.verificationStatus === 'verified' && matchedEmployer.authorizeInternalApplications) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_url: sourceUrl,
      original_company_career_url: job.original_company_career_url || matchedEmployer.website || '',
      ats_provider: 'careerhub',
      ats_job_id: String(job.id),
      company_id: matchedEmployer.id,
      employer_id: matchedEmployer.id,
      company_domain: matchedEmployer.verifiedDomain || companyDomain,
      verified_domain: matchedEmployer.verifiedDomain || companyDomain || 'careerhub',
      application_method: 'careerhub_direct',
      authorization_status: 'authorized_employer',
      application_source: job.source || 'External Feed',
      application_url: '',
      url_verification_status: 'verified',
      verification_status: 'verified',
      verification_reason: `Internal CareerHub applications authorized by ${matchedEmployer.officialName}.`,
      last_checked_at: now
    };
  }

  const hasDirectAtsKey =
    (atsMeta.provider === 'greenhouse' && Boolean(getGreenhouseBoardToken(atsMeta.boardSlug))) ||
    (atsMeta.provider === 'lever' && Boolean(getLeverPostingKey(atsMeta.boardSlug)));

  const official = verifyOfficialApplicationUrl(job);
  if (hasDirectAtsKey && official.verified) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_url: sourceUrl,
      original_company_career_url: official.url,
      ats_provider: atsMeta.provider,
      ats_job_id: atsMeta.externalJobId,
      company_domain: companyDomain || official.domain || '',
      verified_domain: official.domain || '',
      application_method: 'ats_direct',
      application_url: official.url,
      url_verification_status: 'verified',
      verification_status: 'verified',
      verification_reason: official.reason,
      last_checked_at: now
    };
  }

  if (official.verified) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_url: sourceUrl,
      original_company_career_url: official.url,
      ats_provider: official.atsProvider || atsMeta.provider || '',
      ats_job_id: atsMeta.externalJobId || '',
      company_domain: companyDomain || official.domain || '',
      verified_domain: official.domain || '',
      application_method: official.category === 'verified_ats' ? 'verified_ats' : 'official_website',
      application_url: official.url,
      url_verification_status: 'verified',
      verification_status: 'verified',
      verification_reason: official.reason,
      last_checked_at: now
    };
  }

  const isPendingReview = matchedEmployer && matchedEmployer.verificationStatus === 'pending_review';
  return {
    ...job,
    source_job_url: sourceUrl,
    original_url: sourceUrl,
    original_company_career_url: '',
    ats_provider: atsMeta.provider || '',
    ats_job_id: atsMeta.externalJobId || '',
    company_id: matchedEmployer?.id || job.company_id || null,
    employer_id: matchedEmployer?.id || job.company_id || null,
    company_domain: companyDomain,
    verified_domain: '',
    application_method: isPendingReview ? 'pending_review' : 'unverified',
    authorization_status: isPendingReview ? 'pending_review' : 'unverified',
    application_source: job.source || 'External Feed',
    application_url: '',
    url_verification_status: isPendingReview ? 'pending_review' : 'unverified',
    verification_status: isPendingReview ? 'pending_review' : 'unverified',
    verification_reason: isPendingReview
      ? `Verification for ${matchedEmployer.officialName} is pending admin review.`
      : official.reason,
    url_verification_reason: isPendingReview
      ? `Verification for ${matchedEmployer.officialName} is pending admin review.`
      : official.reason,
    last_checked_at: now
  };
}

module.exports = {
  AGGREGATOR_DOMAINS,
  VERIFIED_ATS_HOSTS,
  validateSafeHttpsUrl,
  isAggregatorDomain,
  verifyOfficialApplicationUrl,
  revalidateUrlRedirects,
  resolveApplicationRoute,
  annotateJobRouting,
  fetchGreenhouseQuestions,
  submitToGreenhouse,
  submitToExternalAts
};

const crypto = require('crypto');

/**
 * Modular ATS Integration & Smart Application Routing Engine.
 * Supports:
 * - Method A: Direct CareerHub / Authorized ATS API Submission (CareerHub Internal, Greenhouse Job Board API, Lever adapter)
 * - Method B: Verified Official Company Website / Official ATS-hosted URL
 * - Method C: Unverified / Aggregator URL rejection (blocks random redirects)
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
  { hostSuffix: 'boards.greenhouse.io', provider: 'greenhouse' },
  { hostSuffix: 'job-boards.greenhouse.io', provider: 'greenhouse' },
  { hostSuffix: 'jobs.lever.co', provider: 'lever' },
  { hostSuffix: 'jobs.ashbyhq.com', provider: 'ashby' },
  { hostSuffix: 'apply.workable.com', provider: 'workable' },
  { hostSuffix: 'jobs.smartrecruiters.com', provider: 'smartrecruiters' }
];

function normalizeHostname(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { url: parsed.toString(), hostname: parsed.hostname.toLowerCase().replace(/^www\./, ''), pathname: parsed.pathname };
  } catch {
    return null;
  }
}

function isAggregatorDomain(hostname) {
  if (!hostname) return true;
  for (const agg of AGGREGATOR_DOMAINS) {
    if (hostname === agg || hostname.endsWith(`.${agg}`)) return true;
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
  const parsed = normalizeHostname(job?.applyLink);
  if (parsed) {
    for (const ats of VERIFIED_ATS_HOSTS) {
      if (parsed.hostname === ats.hostSuffix || parsed.hostname.endsWith(`.${ats.hostSuffix}`)) {
        const segs = parsed.pathname.split('/').filter(Boolean);
        return {
          provider: ats.provider,
          boardSlug: segs[0] || '',
          externalJobId: segs[segs.length - 1] || ''
        };
      }
    }
  }
  return { provider: '', boardSlug: '', externalJobId: '' };
}

/**
 * Verifies whether an external URL is an official company website or verified ATS-hosted page.
 * Rejects aggregators, non-HTTPS URLs, and unverified third-party domains.
 */
function verifyOfficialApplicationUrl(job) {
  const applyParsed = normalizeHostname(job?.applyLink);
  if (!applyParsed || !applyParsed.url.startsWith('https://')) {
    return { verified: false, reason: 'No valid HTTPS application URL is available for this job.' };
  }
  if (isAggregatorDomain(applyParsed.hostname)) {
    return { verified: false, reason: 'Third-party job aggregator redirects are blocked by CareerHub policy.' };
  }

  // 1. Check verified ATS-hosted job URL (Greenhouse, Lever, Ashby, Workable, SmartRecruiters)
  for (const ats of VERIFIED_ATS_HOSTS) {
    if (applyParsed.hostname === ats.hostSuffix || applyParsed.hostname.endsWith(`.${ats.hostSuffix}`)) {
      const segs = applyParsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 2) {
        return {
          verified: true,
          url: applyParsed.url,
          domain: applyParsed.hostname,
          atsProvider: ats.provider,
          reason: `Verified ${ats.provider} official employer board.`
        };
      }
    }
  }

  // 2. Check official company website domain match
  const companyParsed = normalizeHostname(job?.companyWebsite);
  if (companyParsed && !isAggregatorDomain(companyParsed.hostname)) {
    const sameRoot =
      applyParsed.hostname === companyParsed.hostname ||
      applyParsed.hostname.endsWith(`.${companyParsed.hostname}`) ||
      companyParsed.hostname.endsWith(`.${applyParsed.hostname}`);
    if (sameRoot) {
      return {
        verified: true,
        url: applyParsed.url,
        domain: applyParsed.hostname,
        atsProvider: '',
        reason: 'Verified official company career domain.'
      };
    }
  }

  // 3. Employer-created internal/custom job with explicit verified company website
  if (job?.application_type === 'internal' && companyParsed) {
    return {
      verified: true,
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
 * Resolves the exact application method (Method A, B, or C) for a job.
 */
async function resolveApplicationRoute(job) {
  if (!job) {
    return { method: 'unverified', code: 'C', reason: 'Job not found.' };
  }
  if (job.status && !['Published', 'active'].includes(job.status)) {
    return { method: 'closed', code: 'C', reason: `This job is no longer accepting applications (status: ${job.status}).` };
  }

  // Method A1: CareerHub Direct Internal Employer Job
  if (job.application_type === 'internal') {
    return {
      method: 'careerhub_direct',
      code: 'A',
      provider: 'careerhub',
      directSubmissionSupported: true,
      questions: Array.isArray(job.questions) ? job.questions : [],
      reason: 'Direct submission via CareerHub ATS.'
    };
  }

  // Method A2: Authorized Greenhouse / Lever Direct ATS API when server credentials exist
  const atsMeta = extractAtsMetaFromJob(job);
  if (atsMeta.provider === 'greenhouse' && atsMeta.boardSlug && atsMeta.externalJobId) {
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
  if (atsMeta.provider === 'lever' && atsMeta.boardSlug && atsMeta.externalJobId) {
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

  // Method B: Verified Official Company Website / Official ATS-hosted page
  const official = verifyOfficialApplicationUrl(job);
  if (official.verified) {
    return {
      method: 'official_website',
      code: 'B',
      provider: official.atsProvider || atsMeta.provider || 'official_website',
      officialUrl: official.url,
      officialDomain: official.domain,
      directSubmissionSupported: false,
      reason: official.reason
    };
  }

  // Method C: No Verified Application Link
  return {
    method: 'unverified',
    code: 'C',
    provider: '',
    directSubmissionSupported: false,
    reason: official.reason || 'Application destination could not be verified as an official employer website.'
  };
}

/**
 * Fetch job-specific questions from Greenhouse Job Board API.
 * Docs: https://docs.greenhouse.io/job-board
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
 * Submit an application directly to Greenhouse Job Board API (server-side Basic Auth).
 * Docs: https://docs.greenhouse.io/job-board
 */
async function submitToGreenhouse({ boardSlug, externalJobId, personal, coverLetter, resume, customAnswers = {} }) {
  const apiKey = getGreenhouseBoardToken(boardSlug);
  if (!apiKey) {
    const err = new Error('Greenhouse Job Board API credentials are not configured on the server.');
    err.code = 'ATS_NOT_CONFIGURED';
    throw err;
  }

  const parts = String(personal?.fullName || '').trim().split(/\s+/);
  const firstName = parts[0] || 'Candidate';
  const lastName = parts.slice(1).join(' ') || 'Applicant';

  const form = new FormData();
  form.append('first_name', firstName);
  form.append('last_name', lastName);
  form.append('email', String(personal?.email || '').trim());
  if (personal?.phone) form.append('phone', String(personal.phone).trim());
  if (personal?.location) form.append('location', String(personal.location).trim());
  if (coverLetter) form.append('cover_letter_text', String(coverLetter).trim());
  if (resume && resume.buffer) {
    const blob = new Blob([resume.buffer], { type: resume.file_type || 'application/pdf' });
    form.append('resume', blob, resume.file_name || 'resume.pdf');
  }
  Object.entries(customAnswers || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      form.append(k, String(v));
    }
  });

  const authHeader = `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`;
  const endpoint = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardSlug)}/jobs/${encodeURIComponent(externalJobId)}`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
        'User-Agent': 'CareerHub-ATS/1.0'
      },
      body: form
    });
  } catch (err) {
    const timeoutErr = new Error(err.name === 'TimeoutError' ? 'Greenhouse ATS request timed out. Please retry safely.' : `Greenhouse network error: ${err.message}`);
    timeoutErr.code = 'ATS_TIMEOUT';
    throw timeoutErr;
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body.error || body.message || `Greenhouse ATS rejected submission (HTTP ${res.status}).`;
    const apiErr = new Error(msg);
    apiErr.status = res.status;
    apiErr.code = res.status === 401 || res.status === 403 ? 'ATS_AUTH_FAILED' : res.status === 404 || res.status === 410 ? 'ATS_JOB_EXPIRED' : 'ATS_REJECTED';
    throw apiErr;
  }

  return {
    provider: 'greenhouse',
    atsApplicationId: String(body.id || body.application_id || `gh_${crypto.randomBytes(6).toString('hex')}`),
    submissionReference: String(body.id || body.confirmation_code || `GH-${externalJobId}`),
    providerResponse: body
  };
}

/**
 * Submit an application to an authorized external ATS adapter.
 */
async function submitToExternalAts({ provider, boardSlug, externalJobId, personal, coverLetter, resume, customAnswers }) {
  if (provider === 'greenhouse') {
    return submitToGreenhouse({ boardSlug, externalJobId, personal, coverLetter, resume, customAnswers });
  }
  const err = new Error(`Direct API submission for "${provider}" is not enabled.`);
  err.code = 'ATS_UNSUPPORTED';
  throw err;
}

/**
 * Synchronous provenance & verification annotation for job feeds (/api/jobs).
 * Preserves source_job_url, original_company_career_url, ats_provider, ats_job_id,
 * company_domain, application_method, application_url, and url_verification_status.
 */
function annotateJobRouting(job) {
  if (!job) return job;
  const now = new Date().toISOString();
  const atsMeta = extractAtsMetaFromJob(job);
  const companyParsed = normalizeHostname(job.companyWebsite);
  const companyDomain = (companyParsed && !isAggregatorDomain(companyParsed.hostname))
    ? companyParsed.hostname
    : '';
  const sourceUrl = String(job.source_job_url || job.applyLink || '').trim();

  if (job.status && !['Published', 'active'].includes(job.status)) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_company_career_url: job.original_company_career_url || '',
      ats_provider: atsMeta.provider || '',
      ats_job_id: atsMeta.externalJobId || '',
      company_domain: companyDomain,
      application_method: 'closed',
      application_url: '',
      url_verification_status: 'closed',
      last_checked_at: now
    };
  }

  if (job.application_type === 'internal') {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_company_career_url: job.original_company_career_url || (companyParsed ? companyParsed.url : ''),
      ats_provider: 'careerhub',
      ats_job_id: String(job.id),
      company_domain: companyDomain,
      application_method: 'careerhub_direct',
      application_url: '',
      url_verification_status: 'verified',
      last_checked_at: now
    };
  }

  // Check if Greenhouse/Lever server credentials allow Method A direct submission
  const hasDirectAtsKey =
    (atsMeta.provider === 'greenhouse' && Boolean(getGreenhouseBoardToken(atsMeta.boardSlug))) ||
    (atsMeta.provider === 'lever' && Boolean(getLeverPostingKey(atsMeta.boardSlug)));

  const official = verifyOfficialApplicationUrl(job);
  if (hasDirectAtsKey) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_company_career_url: official.verified ? official.url : sourceUrl,
      ats_provider: atsMeta.provider,
      ats_job_id: atsMeta.externalJobId,
      company_domain: companyDomain || official.domain || '',
      application_method: 'ats_direct',
      application_url: official.verified ? official.url : '',
      url_verification_status: 'verified',
      last_checked_at: now
    };
  }

  if (official.verified) {
    return {
      ...job,
      source_job_url: sourceUrl,
      original_company_career_url: official.url,
      ats_provider: official.atsProvider || atsMeta.provider || '',
      ats_job_id: atsMeta.externalJobId || '',
      company_domain: companyDomain || official.domain || '',
      application_method: 'official_website',
      application_url: official.url,
      url_verification_status: 'verified',
      last_checked_at: now
    };
  }

  return {
    ...job,
    source_job_url: sourceUrl,
    original_company_career_url: '',
    ats_provider: atsMeta.provider || '',
    ats_job_id: atsMeta.externalJobId || '',
    company_domain: companyDomain,
    application_method: 'unverified',
    application_url: '',
    url_verification_status: 'unverified',
    url_verification_reason: official.reason,
    last_checked_at: now
  };
}

module.exports = {
  AGGREGATOR_DOMAINS,
  isAggregatorDomain,
  verifyOfficialApplicationUrl,
  resolveApplicationRoute,
  annotateJobRouting,
  fetchGreenhouseQuestions,
  submitToGreenhouse,
  submitToExternalAts
};

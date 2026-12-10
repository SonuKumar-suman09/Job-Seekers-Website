const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'careerhub-data')
  : path.join(__dirname, '..', 'data');
const COMPANIES_FILE = path.join(DATA_DIR, 'companies.json');
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

const searchCache = new Map();

function logoFromDomain(domain) {
  if (!domain) return '';
  const clean = String(domain).replace(/^https?:\/\//, '').replace(/\/.*$/, '').trim();
  return clean ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=128` : '';
}

function makeSeedCompany({
  id,
  official_name,
  display_name,
  aliases = [],
  domain,
  industry = 'Technology',
  headquarters = 'India',
  operating_countries = ['India'],
  india_presence = true,
  company_size = '1000+',
  is_popular = false,
  is_trending = false
}) {
  const now = '2026-12-01T00:00:00.000Z';
  return {
    company_id: id,
    official_name,
    display_name: display_name || official_name,
    aliases,
    website: domain ? `https://${domain}` : '',
    logo_url: logoFromDomain(domain),
    industry,
    headquarters,
    operating_countries,
    india_presence,
    company_size,
    verification_status: 'verified',
    data_source: 'seed-catalog',
    is_popular,
    is_trending,
    created_at: now,
    updated_at: now
  };
}

const SEED_COMPANIES = [
  makeSeedCompany({ id: 'cmp-google', official_name: 'Google LLC', display_name: 'Google', aliases: ['Alphabet', 'Google India'], domain: 'google.com', industry: 'Technology & AI', headquarters: 'Mountain View / Bengaluru', operating_countries: ['India', 'USA', 'Global'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-microsoft', official_name: 'Microsoft Corporation', display_name: 'Microsoft', aliases: ['MSFT', 'Microsoft India'], domain: 'microsoft.com', industry: 'Cloud & Enterprise Software', headquarters: 'Redmond / Hyderabad', operating_countries: ['India', 'USA', 'Global'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-amazon', official_name: 'Amazon.com, Inc.', display_name: 'Amazon', aliases: ['AWS', 'Amazon India', 'AMZN'], domain: 'amazon.in', industry: 'E-Commerce & Cloud', headquarters: 'Seattle / Bengaluru', operating_countries: ['India', 'USA', 'Global'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-tcs', official_name: 'Tata Consultancy Services', display_name: 'TCS', aliases: ['Tata Consultancy', 'TCS India'], domain: 'tcs.com', industry: 'IT Services & Consulting', headquarters: 'Mumbai, Maharashtra', operating_countries: ['India', 'Global'], is_popular: true }),
  makeSeedCompany({ id: 'cmp-infosys', official_name: 'Infosys Limited', display_name: 'Infosys', aliases: ['Infy', 'Infosys BPM'], domain: 'infosys.com', industry: 'IT Services & Consulting', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India', 'Global'], is_popular: true }),
  makeSeedCompany({ id: 'cmp-accenture', official_name: 'Accenture plc', display_name: 'Accenture', aliases: ['Accenture India'], domain: 'accenture.com', industry: 'IT Consulting & Digital', headquarters: 'Dublin / Bengaluru', operating_countries: ['India', 'Global'], is_popular: true }),
  makeSeedCompany({ id: 'cmp-ibm', official_name: 'International Business Machines', display_name: 'IBM', aliases: ['IBM India', 'Red Hat'], domain: 'ibm.com', industry: 'Enterprise Tech & AI', headquarters: 'Armonk / Bengaluru', operating_countries: ['India', 'Global'], is_popular: true }),
  makeSeedCompany({ id: 'cmp-flipkart', official_name: 'Flipkart Internet Pvt Ltd', display_name: 'Flipkart', aliases: ['Flipkart India'], domain: 'flipkart.com', industry: 'E-Commerce', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-razorpay', official_name: 'Razorpay Software Private Limited', display_name: 'Razorpay', aliases: ['RazorpayX', 'Razorpay India'], domain: 'razorpay.com', industry: 'FinTech & Payments', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India', 'SEA'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-phonepe', official_name: 'PhonePe Private Limited', display_name: 'PhonePe', aliases: ['PhonePe India'], domain: 'phonepe.com', industry: 'FinTech & UPI', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'], is_popular: true, is_trending: true }),
  makeSeedCompany({ id: 'cmp-paytm', official_name: 'One97 Communications (Paytm)', display_name: 'Paytm', aliases: ['One97', 'Paytm Money'], domain: 'paytm.com', industry: 'FinTech & Payments', headquarters: 'Noida, Uttar Pradesh', operating_countries: ['India'], is_trending: true }),
  makeSeedCompany({ id: 'cmp-meesho', official_name: 'Fashnear Technologies (Meesho)', display_name: 'Meesho', aliases: ['Meesho India'], domain: 'meesho.com', industry: 'Social E-Commerce', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'], is_trending: true }),
  makeSeedCompany({ id: 'cmp-cred', official_name: 'Dreamplug Technologies (CRED)', display_name: 'CRED', aliases: ['CRED Club', 'Dreamplug'], domain: 'cred.club', industry: 'FinTech & Consumer', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'], is_trending: true }),
  makeSeedCompany({ id: 'cmp-groww', official_name: 'Nextbillion Technology (Groww)', display_name: 'Groww', aliases: ['Groww App'], domain: 'groww.in', industry: 'WealthTech & Investing', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'], is_trending: true }),
  makeSeedCompany({ id: 'cmp-zomato', official_name: 'Zomato Limited', display_name: 'Zomato', aliases: ['Eternal', 'Blinkit'], domain: 'zomato.com', industry: 'FoodTech & Quick Commerce', headquarters: 'Gurugram, Haryana', operating_countries: ['India'] }),
  makeSeedCompany({ id: 'cmp-swiggy', official_name: 'Bundl Technologies (Swiggy)', display_name: 'Swiggy', aliases: ['Swiggy Instamart'], domain: 'swiggy.com', industry: 'FoodTech & Delivery', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'] }),
  makeSeedCompany({ id: 'cmp-zerodha', official_name: 'Zerodha Broking Ltd', display_name: 'Zerodha', aliases: ['Kite', 'Rainmatter'], domain: 'zerodha.com', industry: 'WealthTech', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India'] }),
  makeSeedCompany({ id: 'cmp-zoho', official_name: 'Zoho Corporation', display_name: 'Zoho', aliases: ['ManageEngine', 'Zoho Corp'], domain: 'zoho.com', industry: 'SaaS & Enterprise Software', headquarters: 'Chennai, Tamil Nadu', operating_countries: ['India', 'Global'] }),
  makeSeedCompany({ id: 'cmp-freshworks', official_name: 'Freshworks Inc.', display_name: 'Freshworks', aliases: ['Freshdesk'], domain: 'freshworks.com', industry: 'SaaS & CRM', headquarters: 'Chennai / San Mateo', operating_countries: ['India', 'USA', 'Global'] }),
  makeSeedCompany({ id: 'cmp-wipro', official_name: 'Wipro Limited', display_name: 'Wipro', aliases: ['Wipro Tech'], domain: 'wipro.com', industry: 'IT Services & Consulting', headquarters: 'Bengaluru, Karnataka', operating_countries: ['India', 'Global'] }),
  makeSeedCompany({ id: 'cmp-hcl', official_name: 'HCL Technologies Limited', display_name: 'HCLTech', aliases: ['HCL', 'HCL Technologies'], domain: 'hcltech.com', industry: 'IT Services & Engineering', headquarters: 'Noida, Uttar Pradesh', operating_countries: ['India', 'Global'] }),
  makeSeedCompany({ id: 'cmp-techm', official_name: 'Tech Mahindra Limited', display_name: 'Tech Mahindra', aliases: ['TechM'], domain: 'techmahindra.com', industry: 'IT Services & Telecom', headquarters: 'Pune, Maharashtra', operating_countries: ['India', 'Global'] }),
  makeSeedCompany({ id: 'cmp-zepto', official_name: 'Kiranakart Technologies (Zepto)', display_name: 'Zepto', aliases: ['Zepto Now'], domain: 'zeptonow.com', industry: 'Quick Commerce', headquarters: 'Mumbai, Maharashtra', operating_countries: ['India'], is_trending: true }),
  makeSeedCompany({ id: 'cmp-postman', official_name: 'Postman Inc.', display_name: 'Postman', aliases: ['Postman API'], domain: 'postman.com', industry: 'Developer Tools & SaaS', headquarters: 'Bengaluru / San Francisco', operating_countries: ['India', 'USA', 'Global'] }),
  makeSeedCompany({ id: 'cmp-browserstack', official_name: 'BrowserStack Inc.', display_name: 'BrowserStack', aliases: ['BrowserStack India'], domain: 'browserstack.com', industry: 'Developer Tools & Testing', headquarters: 'Mumbai, Maharashtra', operating_countries: ['India', 'Global'] }),
  makeSeedCompany({ id: 'cmp-nvidia', official_name: 'NVIDIA Corporation', display_name: 'NVIDIA', aliases: ['Nvidia India'], domain: 'nvidia.com', industry: 'AI & Semiconductors', headquarters: 'Santa Clara / Pune / Bengaluru', operating_countries: ['India', 'USA', 'Global'] }),
  makeSeedCompany({ id: 'cmp-adobe', official_name: 'Adobe Inc.', display_name: 'Adobe', aliases: ['Adobe India'], domain: 'adobe.com', industry: 'Creative & Cloud Software', headquarters: 'San Jose / Noida / Bengaluru', operating_countries: ['India', 'USA', 'Global'] }),
  makeSeedCompany({ id: 'cmp-canonical', official_name: 'Canonical Ltd.', display_name: 'Canonical', aliases: ['Ubuntu'], domain: 'canonical.com', industry: 'Open Source & Cloud', headquarters: 'London (Remote India)', operating_countries: ['India', 'Global'] })
];

let companies = [];

function loadCompaniesFromDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(COMPANIES_FILE)) {
      const raw = fs.readFileSync(COMPANIES_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        companies = parsed;
        return;
      }
    }
  } catch (err) {
    console.warn('[CompanyStore] Could not read companies.json, using seed:', err.message);
  }
  companies = [...SEED_COMPANIES];
  saveCompaniesToDisk();
}

function saveCompaniesToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(COMPANIES_FILE, JSON.stringify(companies, null, 2), 'utf8');
  } catch {
    // Serverless read-only filesystem fallback: keep in memory
  }
}

loadCompaniesFromDisk();

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDomain(urlOrDomain) {
  if (!urlOrDomain) return '';
  try {
    const u = new URL(urlOrDomain.startsWith('http') ? urlOrDomain : `https://${urlOrDomain}`);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return String(urlOrDomain).toLowerCase().replace(/^www\./, '').trim();
  }
}

// Fast bounded Levenshtein for typo-tolerant fuzzy matching
function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 3) return 99;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function scoreCompanyMatch(company, queryNorm) {
  if (!queryNorm) return 1;
  const display = normalizeText(company.display_name);
  const official = normalizeText(company.official_name);
  const aliases = (company.aliases || []).map(normalizeText);
  const industry = normalizeText(company.industry);
  const candidates = [display, official, ...aliases].filter(Boolean);

  for (const c of candidates) {
    if (c === queryNorm) return 100;
    if (c.startsWith(queryNorm)) return 85;
    if (c.includes(queryNorm)) return 70;
  }

  if (industry.includes(queryNorm)) return 40;

  // Fuzzy match for partial/typo spelling (e.g. "razrpay", "infosis")
  if (queryNorm.length >= 3) {
    for (const c of candidates) {
      const words = c.split(' ');
      for (const w of words) {
        if (Math.abs(w.length - queryNorm.length) <= 2) {
          const dist = editDistance(w, queryNorm);
          if (dist <= 2) return 55 - dist * 10;
        }
      }
    }
  }
  return 0;
}

const BLOCKED_DISCOVERY_DOMAINS = new Set([
  'remotive.com', 'jobicy.com', 'indeed.com', 'glassdoor.com', 'naukri.com',
  'shine.com', 'timesjobs.com', 'monster.com', 'foundit.in', 'remoteok.com',
  'weworkremotely.com', 'wellfound.com', 'himalayas.app', 'vercel.app'
]);

function isBlockedDiscoveryDomain(domain) {
  if (!domain) return false;
  for (const d of BLOCKED_DISCOVERY_DOMAINS) {
    if (domain === d || domain.endsWith(`.${d}`)) return true;
  }
  return false;
}

function isInvalidCompanyName(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length < 2) return true;
  if (/\d{10,}$/.test(s)) return true;
  if (/^(cmp|usr)[-_]/i.test(s)) return true;
  if (/^(other|othercorp|company|test|test company|unknown|n\/a)$/i.test(s)) return true;
  return false;
}

function upsertDiscoveredCompany(candidate) {
  const rawName = String(candidate.display_name || candidate.official_name || '').trim();
  if (isInvalidCompanyName(rawName)) return null;
  const nameNorm = normalizeText(rawName);
  const rawDomain = extractDomain(candidate.domain || candidate.website);
  const domain = isBlockedDiscoveryDomain(rawDomain) ? '' : rawDomain;
  if (!nameNorm) return null;

  const existing = companies.find((c) => {
    const cDomain = extractDomain(c.website);
    if (domain && cDomain && domain === cDomain) return true;
    return normalizeText(c.display_name) === nameNorm || normalizeText(c.official_name) === nameNorm;
  });

  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const slug = nameNorm.replace(/\s+/g, '-').slice(0, 32);
  const created = {
    company_id: `cmp-disc-${slug}-${Date.now().toString(36)}`,
    official_name: String(candidate.official_name || candidate.display_name).trim(),
    display_name: String(candidate.display_name || candidate.official_name).trim(),
    aliases: domain ? [domain.split('.')[0]] : [],
    website: domain ? `https://${domain}` : '',
    logo_url: candidate.logo_url || (domain ? logoFromDomain(domain) : ''),
    industry: candidate.industry || 'Technology & Services',
    headquarters: candidate.headquarters || 'Global',
    operating_countries: candidate.operating_countries || ['Global'],
    india_presence: Boolean(domain && domain.endsWith('.in')),
    company_size: candidate.company_size || 'Undisclosed',
    verification_status: domain ? 'discovered' : 'unverified',
    data_source: candidate.data_source || 'clearbit-autocomplete',
    last_verified_at: null,
    is_popular: false,
    is_trending: false,
    created_at: now,
    updated_at: now
  };

  companies.push(created);
  return created;
}

async function discoverExternalCompanies(query) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) return { discovered: [], error: null };

  try {
    const url = `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json', 'User-Agent': 'CareerHub-JobPortal/1.0' }
    });
    if (!res.ok) {
      return { discovered: [], error: `External discovery HTTP ${res.status}` };
    }
    const items = await res.json();
    if (!Array.isArray(items)) return { discovered: [], error: null };

    const added = [];
    let modified = false;
    for (const item of items.slice(0, 8)) {
      if (!item || !item.name) continue;
      const beforeCount = companies.length;
      const record = upsertDiscoveredCompany({
        official_name: item.name,
        display_name: item.name,
        domain: item.domain || '',
        logo_url: typeof item.logo === 'string' && item.logo.startsWith('https://') ? item.logo : logoFromDomain(item.domain),
        data_source: 'clearbit-autocomplete'
      });
      if (record) {
        added.push(record);
        if (companies.length > beforeCount) modified = true;
      }
    }
    if (modified) {
      saveCompaniesToDisk();
      searchCache.clear();
    }
    return { discovered: added, error: null };
  } catch (err) {
    return { discovered: [], error: err.message || 'External discovery unavailable' };
  }
}

function getPopularAndTrending() {
  return {
    popular: companies.filter((c) => c.is_popular),
    trending: companies.filter((c) => c.is_trending)
  };
}

async function searchCompanies(query, { page = 1, limit = 20, discover = true } = {}) {
  const qNorm = normalizeText(query);
  const cacheKey = `${qNorm}|${page}|${limit}|${discover}`;
  const now = Date.now();

  const cached = searchCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.value;
  }

  let scored = companies
    .map((c) => ({ company: c, score: scoreCompanyMatch(c, qNorm) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.company.display_name.localeCompare(b.company.display_name));

  let discoveryMeta = { triggered: false, newlyAdded: 0, error: null };

  // Dynamically discover external companies when query has few/no local matches
  if (discover && qNorm.length >= 2 && scored.length < 3) {
    discoveryMeta.triggered = true;
    const beforeCount = companies.length;
    const ext = await discoverExternalCompanies(query);
    discoveryMeta.error = ext.error;
    discoveryMeta.newlyAdded = Math.max(0, companies.length - beforeCount);

    if (ext.discovered.length > 0) {
      scored = companies
        .map((c) => ({ company: c, score: scoreCompanyMatch(c, qNorm) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.company.display_name.localeCompare(b.company.display_name));
    }
  }

  const total = scored.length;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const start = (safePage - 1) * safeLimit;
  const results = scored.slice(start, start + safeLimit).map((x) => x.company);

  const responsePayload = {
    companies: results,
    total,
    page: safePage,
    limit: safeLimit,
    hasMore: start + results.length < total,
    discovery: discoveryMeta
  };

  searchCache.set(cacheKey, { value: responsePayload, expiresAt: now + SEARCH_CACHE_TTL_MS });
  return responsePayload;
}

function registerDynamicCompaniesFromJobs(jobs = []) {
  let added = false;
  for (const job of jobs) {
    if (!job || !job.company) continue;
    const before = companies.length;
    upsertDiscoveredCompany({
      official_name: job.company,
      display_name: job.company,
      website: job.companyWebsite || '',
      logo_url: job.logo || '',
      industry: job.category || 'Technology',
      headquarters: job.location || 'Remote',
      data_source: job.source || 'live-job-feed'
    });
    if (companies.length > before) added = true;
  }
  if (added) {
    saveCompaniesToDisk();
    searchCache.clear();
  }
}

function replaceCompaniesInMemory(list) {
  if (Array.isArray(list) && list.length > 0) {
    companies = list;
    searchCache.clear();
  }
}

function getAllCompanies() {
  return [...companies];
}

function updateCompanyAliases(companyId, aliases) {
  const c = companies.find((x) => x.company_id === companyId);
  if (!c) return null;
  c.aliases = [...new Set((Array.isArray(aliases) ? aliases : []).map((s) => String(s).trim()).filter(Boolean))];
  c.updated_at = new Date().toISOString();
  saveCompaniesToDisk();
  searchCache.clear();
  return c;
}

function mergeCompanies(sourceId, targetId) {
  if (!sourceId || !targetId || sourceId === targetId) return null;
  const srcIdx = companies.findIndex((x) => x.company_id === sourceId);
  const tgt = companies.find((x) => x.company_id === targetId);
  if (srcIdx === -1 || !tgt) return null;
  const [src] = companies.splice(srcIdx, 1);
  const mergedAliases = new Set([
    ...(tgt.aliases || []),
    src.display_name,
    src.official_name,
    ...(src.aliases || [])
  ].filter(Boolean));
  tgt.aliases = [...mergedAliases].filter((a) => a.toLowerCase() !== (tgt.display_name || '').toLowerCase());
  tgt.updated_at = new Date().toISOString();
  saveCompaniesToDisk();
  searchCache.clear();
  return { mergedInto: tgt, removedId: sourceId };
}

function updateDirectoryCompany(companyId, patch = {}) {
  const c = companies.find((x) => x.company_id === companyId);
  if (!c) return null;
  if (patch.display_name) c.display_name = String(patch.display_name).trim();
  if (patch.official_name) c.official_name = String(patch.official_name).trim();
  if (patch.industry !== undefined) c.industry = String(patch.industry).trim();
  if (patch.website !== undefined) c.website = String(patch.website).trim();
  if (patch.logo_url !== undefined) c.logo_url = String(patch.logo_url).trim();
  if (Array.isArray(patch.aliases)) {
    c.aliases = [...new Set(patch.aliases.map((s) => String(s).trim()).filter(Boolean))];
  }
  c.updated_at = new Date().toISOString();
  saveCompaniesToDisk();
  searchCache.clear();
  return c;
}

module.exports = {
  searchCompanies,
  getPopularAndTrending,
  registerDynamicCompaniesFromJobs,
  replaceCompaniesInMemory,
  getAllCompanies,
  upsertDiscoveredCompany,
  updateDirectoryCompany,
  updateCompanyAliases,
  mergeCompanies,
  normalizeText
};

const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile(envPath); } catch {}
}

const platformDb = require('../services/platformDb');
const pgPool = require('../services/pgPool');
const pgSyncBridge = require('../services/pgSyncBridge');

function normalizeDomain(url) {
  try {
    const parsed = new URL(String(url || '').startsWith('http') ? url : `https://${url}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function stripTrailingTimestamp(name) {
  return String(name || '').replace(/\s+\d{10,}$/, '').trim();
}

function isSyntheticFallbackCompany(c) {
  const clean = stripTrailingTimestamp(c.officialName);
  return /^(other|othercorp|test|qa\s*corp|e2e\s*tech)$/i.test(clean) && !c.website;
}

(async () => {
  await pgSyncBridge.bootstrapPostgres(platformDb, null);
  const db = platformDb.getDb();

  const beforeCount = (db.employerCompanies || []).length;
  const canonicalByKey = new Map();
  const idRemap = new Map();
  const removedIds = new Set();

  for (const c of db.employerCompanies || []) {
    const linkedJobs = (db.internalJobs || []).filter((j) => j.company_id === c.id).length;

    // Remove synthetic fallback companies (Other / OtherCorp) with 0 jobs
    if (isSyntheticFallbackCompany(c) && linkedJobs === 0) {
      removedIds.add(c.id);
      continue;
    }

    const cleanName = stripTrailingTimestamp(c.officialName) || c.officialName;
    const domain = normalizeDomain(c.website);
    // Stable deduplication key: prefer verified official company ID / domain (only merge same domain when cleanName matches root)
    const key = domain && !domain.includes('vercel.app')
      ? `dom:${domain}|${cleanName.toLowerCase()}`
      : `name:${cleanName.toLowerCase().replace(/\s+pvt\s+ltd$/i, '').trim()}`;

    if (!canonicalByKey.has(key)) {
      const cleanSlug = (c.slug && !/-\d{10,}$/.test(c.slug))
        ? c.slug
        : (cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || c.slug);
      const normalized = {
        ...c,
        officialName: cleanName,
        slug: cleanSlug,
        updatedAt: new Date().toISOString()
      };
      canonicalByKey.set(key, normalized);
    } else {
      const target = canonicalByKey.get(key);
      // Prefer verified record as canonical
      if (c.verificationStatus === 'verified' && target.verificationStatus !== 'verified') {
        idRemap.set(target.id, c.id);
        const promoted = {
          ...c,
          officialName: cleanName.length >= target.officialName.length ? cleanName : target.officialName,
          updatedAt: new Date().toISOString()
        };
        canonicalByKey.set(key, promoted);
      } else {
        idRemap.set(c.id, target.id);
      }
    }
  }

  const keptCompanies = Array.from(canonicalByKey.values());

  // Re-link all dependent records to canonical company IDs
  const remapId = (cid) => (cid && idRemap.has(cid) ? idRemap.get(cid) : cid);

  (db.internalJobs || []).forEach((j) => {
    const nextCid = remapId(j.company_id);
    if (nextCid !== j.company_id) {
      j.company_id = nextCid;
    }
    const comp = keptCompanies.find((c) => c.id === j.company_id);
    if (comp) j.company = comp.officialName;
  });

  (db.users || []).forEach((u) => {
    if (u.companyId) {
      if (removedIds.has(u.companyId)) u.companyId = null;
      else u.companyId = remapId(u.companyId);
    }
  });

  (db.companyMembers || []).forEach((m) => {
    if (m.companyId) m.companyId = remapId(m.companyId);
  });

  (db.recruiters || []).forEach((r) => {
    if (r.company_id) r.company_id = remapId(r.company_id);
  });

  db.employerCompanies = keptCompanies;
  platformDb.saveDb();

  // Also sync cleanup to PostgreSQL if configured
  if (pgPool.isConfigured()) {
    await pgPool.withTransaction(async (client) => {
      for (const [oldId, newId] of idRemap.entries()) {
        await client.query('UPDATE jobs SET company_id = $1 WHERE company_id = $2', [newId, oldId]);
        await client.query('UPDATE users SET company_id = $1 WHERE company_id = $2', [newId, oldId]);
        await client.query('UPDATE company_members SET company_id = $1 WHERE company_id = $2', [newId, oldId]);
        await client.query('UPDATE recruiters SET company_id = $1 WHERE company_id = $2', [newId, oldId]);
        await client.query('DELETE FROM companies WHERE id = $1', [oldId]);
      }
      for (const remId of removedIds) {
        await client.query('UPDATE users SET company_id = NULL WHERE company_id = $1', [remId]);
        await client.query('DELETE FROM companies WHERE id = $1', [remId]);
      }
      for (const c of keptCompanies) {
        await client.query(
          'UPDATE companies SET official_name = $2, slug = $3, updated_at = NOW() WHERE id = $1',
          [c.id, c.officialName, c.slug]
        );
      }
    });
  }

  console.log(JSON.stringify({
    beforeCount,
    afterCount: keptCompanies.length,
    removedSynthetic: removedIds.size,
    mergedDuplicates: idRemap.size,
    companies: keptCompanies.map((c) => ({
      id: c.id,
      officialName: c.officialName,
      slug: c.slug,
      website: c.website,
      status: c.verificationStatus,
      jobs: (db.internalJobs || []).filter((j) => j.company_id === c.id).length
    }))
  }, null, 2));

  await pgPool.closePool();
})();

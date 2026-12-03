const { Pool } = require('pg');

let pool = null;

function cleanEnvValue(val) {
  return String(val || '').trim().replace(/^['"]|['"]$/g, '');
}

function isConfigured() {
  const url = cleanEnvValue(process.env.DATABASE_URL);
  const driver = cleanEnvValue(process.env.DB_DRIVER).toLowerCase();
  if (driver === 'json') return false;
  return Boolean(url);
}

function getPool() {
  if (!isConfigured()) return null;
  if (pool) return pool;

  const url = cleanEnvValue(process.env.DATABASE_URL);
  const useSsl =
    cleanEnvValue(process.env.PGSSL).toLowerCase() === 'true' ||
    /sslmode=require/i.test(url) ||
    Boolean(process.env.VERCEL);

  pool = new Pool({
    connectionString: url,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    ssl: useSsl ? { rejectUnauthorized: false } : false
  });

  pool.on('error', (err) => {
    console.error('[PostgresPool] Unexpected idle client error:', err.message);
  });

  return pool;
}

async function query(text, params = []) {
  const p = getPool();
  if (!p) throw new Error('PostgreSQL is not configured (DATABASE_URL missing or DB_DRIVER=json).');
  return p.query(text, params);
}

async function withTransaction(fn) {
  const p = getPool();
  if (!p) throw new Error('PostgreSQL is not configured.');
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

async function healthCheck() {
  if (!isConfigured()) {
    return { driver: 'json', connected: false, configured: false };
  }
  const start = Date.now();
  try {
    await query('SELECT 1 AS ok');
    return { driver: 'postgres', connected: true, configured: true, latencyMs: Date.now() - start };
  } catch (err) {
    return { driver: 'postgres', connected: false, configured: true, error: err.message };
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  isConfigured,
  getPool,
  query,
  withTransaction,
  healthCheck,
  closePool
};


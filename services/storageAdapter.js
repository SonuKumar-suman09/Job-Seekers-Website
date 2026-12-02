const fs = require('fs');
const path = require('path');

/**
 * Storage adapter for private candidate documents (resumes).
 * Defaults to local filesystem with strict path-traversal containment.
 * Designed so an S3 / Cloudflare R2 / MinIO client can be plugged in via STORAGE_DRIVER=s3
 * without changing callers in platformDb or server.js.
 */
function getBaseDir() {
  if (process.env.RESUME_STORAGE_DIR) {
    return path.resolve(process.env.RESUME_STORAGE_DIR);
  }
  if (process.env.VERCEL) {
    return path.join('/tmp', 'careerhub-uploads', 'resumes');
  }
  return path.join(__dirname, '..', 'private_uploads', 'resumes');
}

function ensureLocalDir() {
  const dir = getBaseDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function resolveSafeLocalPath(storageKey) {
  const cleanKey = path.basename(String(storageKey || ''));
  if (!cleanKey || cleanKey === '.' || cleanKey === '..' || cleanKey !== String(storageKey || '')) {
    throw new Error('Invalid storage key (path traversal rejected).');
  }
  const baseDir = ensureLocalDir();
  const target = path.resolve(baseDir, cleanKey);
  if (!target.startsWith(baseDir + path.sep)) {
    throw new Error('Storage path escapes base directory.');
  }
  return target;
}

function getDriver() {
  return String(process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
}

function putObject(storageKey, buffer) {
  const driver = getDriver();
  if (driver === 's3') {
    throw new Error('S3 storage driver configured without @aws-sdk/client-s3 client binding; use STORAGE_DRIVER=local or bind S3 client.');
  }
  const fullPath = resolveSafeLocalPath(storageKey);
  fs.writeFileSync(fullPath, buffer);
  return { driver: 'local', key: path.basename(fullPath), path: fullPath };
}

function getObject(storageKey) {
  const driver = getDriver();
  if (driver === 's3') {
    throw new Error('S3 storage driver configured without @aws-sdk/client-s3 client binding.');
  }
  const fullPath = resolveSafeLocalPath(storageKey);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

function deleteObject(storageKey) {
  const driver = getDriver();
  if (driver === 's3') return false;
  try {
    const fullPath = resolveSafeLocalPath(storageKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch {
    // Ignore cleanup errors for missing or invalid keys
  }
  return false;
}

module.exports = {
  getDriver,
  getBaseDir,
  ensureLocalDir,
  resolveSafeLocalPath,
  putObject,
  getObject,
  deleteObject
};

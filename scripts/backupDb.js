const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.join(ROOT, 'backups', ts);
fs.mkdirSync(outDir, { recursive: true });

for (const file of ['platform-db.json', 'companies.json']) {
  const src = path.join(ROOT, 'data', file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
    console.log(`[Backup] Saved ${file} -> backups/${ts}/${file}`);
  }
}


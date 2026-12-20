#!/usr/bin/env node
/**
 * Export live Docker player data volume (accounts + explored Zone Maps)
 * into a gitignored timestamped tarball under ./backups/.
 *
 * Usage:
 *   npm run backup
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const backupsDir = path.join(rootDir, 'backups');

function detectPlayerVolume() {
  try {
    const out = execFileSync('docker', ['volume', 'ls', '--format', '{{.Name}}'], { encoding: 'utf8' });
    const match = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((name) => name === 'abermud4-graphical_abermud_player_data' || name.endsWith('_abermud_player_data'));
    if (match) return match;
  } catch (err) {
    console.error('Error: Unable to query Docker volumes. Is Docker Desktop running?');
    process.exit(1);
  }
  console.error('Error: Could not find Docker volume ending in `_abermud_player_data`.');
  process.exit(1);
}

const volumeName = detectPlayerVolume();
fs.mkdirSync(backupsDir, { recursive: true });

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const filename = `abermud-players-${stamp}.tar.gz`;
const fullPath = path.join(backupsDir, filename);

console.log(`Backing up Docker volume "${volumeName}" -> backups/${filename} ...`);

const res = spawnSync(
  'docker',
  [
    'run',
    '--rm',
    '-v',
    `${volumeName}:/data:ro`,
    '-v',
    `${backupsDir}:/backup`,
    'node:22-bookworm-slim',
    'tar',
    'czf',
    `/backup/${filename}`,
    '-C',
    '/data',
    '.',
  ],
  { stdio: 'inherit' }
);

if (res.status !== 0 || !fs.existsSync(fullPath)) {
  console.error('Backup failed.');
  process.exit(res.status ?? 1);
}

const sizeKb = (fs.statSync(fullPath).size / 1024).toFixed(1);
console.log(`\n[OK] Saved ${fullPath} (${sizeKb} KB)`);
console.log('Note: backups/ is gitignored and never committed to GitHub.');
console.log('\nTo restore this backup later:');
console.log('  docker compose down');
console.log(`  docker run --rm -v ${volumeName}:/data -v "${backupsDir}:/backup:ro" node:22-bookworm-slim sh -c "rm -rf /data/* && tar xzf /backup/${filename} -C /data"`);
console.log('  npm run deploy');

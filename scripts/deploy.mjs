#!/usr/bin/env node
/**
 * Single-Source-of-Truth Deploy & Ship Helper for AberMUD IV Graphical Edition
 *
 * Usage:
 *   npm run deploy                         # Syntax-check + rebuild/restart local Docker stack + verify health
 *   npm run deploy:local                   # Same, using docker-compose.yml only (no Cloudflare sidecar)
 *   npm run ship -- "Fix tooltip spacing"  # Syntax-check + git commit & push to origin/main + local Docker deploy + verify
 *   npm run deploy:remote                  # Deploy to dedicated server PC over SSH (e.g. 192.168.0.222)
 *   npm run ship:remote -- "Fix tooltip"   # Syntax-check + git commit & push + remote SSH Docker deploy + verify
 *   npm run backup:remote                  # Trigger player volume backup on dedicated server PC over SSH
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const positional = args.filter((a) => !a.startsWith('--'));
const doCommitAndPush = flags.has('--commit') || flags.has('--ship');
const forceLocal = flags.has('--local');
const isRemote = flags.has('--remote');
const isRemoteBackup = flags.has('--remote-backup');
const skipVerify = flags.has('--skip-verify');

function parseDotEnv(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

function expandHome(p) {
  if (!p) return p;
  if (p.startsWith('~/') || p.startsWith('~\\')) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

function runCapture(cmd, cmdArgs) {
  return execFileSync(cmd, cmdArgs, { cwd: rootDir, encoding: 'utf8' }).trim();
}

function runInherit(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, { cwd: rootDir, stdio: 'inherit' });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function buildSshBaseArgs(dotEnv) {
  const host = dotEnv.DEPLOY_SSH_HOST || process.env.DEPLOY_SSH_HOST || '192.168.0.222';
  const user = dotEnv.DEPLOY_SSH_USER || process.env.DEPLOY_SSH_USER || 'user';
  const key = expandHome(dotEnv.DEPLOY_SSH_KEY || process.env.DEPLOY_SSH_KEY || path.join(os.homedir(), '.ssh', 'abermud_server'));
  const remoteDir =
    dotEnv.DEPLOY_SSH_DIR ||
    process.env.DEPLOY_SSH_DIR ||
    `C:\\Users\\${user}\\OneDrive\\code\\first_app\\abermud4-graphical`;

  if (!fs.existsSync(key)) {
    console.error(`Error: SSH private key not found at ${key}`);
    process.exit(1);
  }

  const baseArgs = [
    '-i', key,
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
    `${user}@${host}`,
  ];
  return { host, user, key, remoteDir, baseArgs };
}

async function waitForRemoteOneDriveSync(ssh, expectedSha, maxWaitMs = 45_000) {
  const started = Date.now();
  process.stdout.write(`  Waiting for OneDrive sync on ${ssh.host} (target HEAD ${expectedSha})...`);
  while (Date.now() - started < maxWaitMs) {
    const res = spawnSync(
      'ssh',
      [
        ...ssh.baseArgs,
        `powershell -NoProfile -Command "Get-Content -Raw '${ssh.remoteDir}\\.git\\refs\\heads\\main' -ErrorAction SilentlyContinue"`,
      ],
      { cwd: rootDir, encoding: 'utf8' }
    );
    if (res.status === 0 && (res.stdout || '').trim().startsWith(expectedSha)) {
      console.log(' synced!');
      return true;
    }
    process.stdout.write('.');
    await new Promise((r) => setTimeout(r, 2500));
  }
  console.log(' proceeding (OneDrive sync check timed out; verify files are synced).');
  return false;
}

async function waitForHealth(url, label, attempts = 15, delayMs = 1500) {
  for (let i = 1; i <= attempts; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const text = await r.text();
      if (r.ok && text.includes('"ok":true')) {
        console.log(`  [OK] ${label} (${url}) -> HTTP ${r.status} ${text.trim()}`);
        return true;
      }
      if (i === attempts) {
        console.error(`  [FAIL] ${label} (${url}) -> HTTP ${r.status} ${text.slice(0, 120)}`);
      }
    } catch (err) {
      if (i === attempts) {
        console.error(`  [FAIL] ${label} (${url}) -> ${err.message}`);
      }
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

async function main() {
  const dotEnv = parseDotEnv(envPath);

  // Remote-only backup shortcut
  if (isRemoteBackup) {
    const ssh = buildSshBaseArgs(dotEnv);
    console.log(`\n=== Triggering Remote Player Backup on ${ssh.user}@${ssh.host} ===\n`);
    runInherit('ssh', [
      ...ssh.baseArgs,
      `powershell -ExecutionPolicy Bypass -File "${ssh.remoteDir}\\scripts\\backup-server.ps1"`,
    ]);
    return;
  }

  console.log(`\n=== AberMUD IV Graphical — ${isRemote ? 'Remote' : 'Local'} Deploy Pipeline ===\n`);

  // 1. Fast JS syntax check before touching Git or live Docker
  const jsFiles = [
    'bridge/server.mjs',
    'web/public/app.js',
    'web/public/audio.js',
    'web/public/scene-fx.js',
  ].filter((f) => fs.existsSync(path.join(rootDir, f)));

  console.log('[1/4] Checking JavaScript syntax...');
  for (const file of jsFiles) {
    runInherit(process.execPath, ['--check', file]);
  }
  console.log(`  [OK] ${jsFiles.length} JS files syntax-checked cleanly.\n`);

  // 2. Git sync check (or commit & push in --commit / ship mode)
  console.log('[2/4] Checking Git status...');
  const branch = runCapture('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  const statusPorcelain = runCapture('git', ['status', '--porcelain']);

  if (doCommitAndPush) {
    if (statusPorcelain) {
      const msg = positional.join(' ').trim();
      if (!msg) {
        console.error('Error: Please provide a commit message, e.g.:');
        console.error(`  npm run ${isRemote ? 'ship:remote' : 'ship'} -- "Describe your change"`);
        process.exit(1);
      }
      runInherit('git', ['add', '-A']);
      // Safety guard: never allow .env or backups/ to be committed
      const staged = runCapture('git', ['diff', '--cached', '--name-only']).split(/\r?\n/).filter(Boolean);
      const forbidden = staged.filter((f) => f === '.env' || f.startsWith('.env.') || f.startsWith('backups/'));
      if (forbidden.length > 0) {
        console.error(`Error: Refusing to commit sensitive/ignored paths: ${forbidden.join(', ')}`);
        process.exit(1);
      }
      runInherit('git', ['commit', '-m', msg]);
    } else {
      console.log('  Working tree already clean; skipping commit.');
    }
    console.log(`  Pushing ${branch} to origin...`);
    runInherit('git', ['push', 'origin', branch]);
  } else {
    const shortSha = runCapture('git', ['rev-parse', '--short', 'HEAD']);
    console.log(`  Branch: ${branch} @ ${shortSha}`);
    if (statusPorcelain) {
      console.log('  Note: You have uncommitted local changes (deploying without committing to Git).');
      console.log(`        Use \`npm run ${isRemote ? 'ship:remote' : 'ship'} -- "Your message"\` to commit, push, and deploy together.`);
    } else {
      try {
        const ahead = Number(runCapture('git', ['rev-list', '--count', `origin/${branch}..HEAD`]));
        if (ahead > 0) {
          console.log(`  Note: Local ${branch} is ${ahead} commit(s) ahead of origin/${branch} (run \`git push\` to sync GitHub).`);
        } else {
          console.log('  [OK] Local folder is clean and synced with GitHub.');
        }
      } catch {
        // Ignore if upstream not configured
      }
    }
  }
  console.log('');

  // 3. Rebuild & restart Docker (either remotely over SSH or locally)
  if (isRemote) {
    const ssh = buildSshBaseArgs(dotEnv);
    const localHead = runCapture('git', ['rev-parse', 'HEAD']);
    console.log(`[3/4] Deploying over SSH to ${ssh.user}@${ssh.host} (${ssh.remoteDir})...`);
    await waitForRemoteOneDriveSync(ssh, localHead.slice(0, 12));
    runInherit('ssh', [
      ...ssh.baseArgs,
      `powershell -ExecutionPolicy Bypass -File "${ssh.remoteDir}\\scripts\\update-server.ps1"`,
    ]);
    console.log('');

    if (!skipVerify) {
      console.log('[4/4] Verifying public endpoint from dev PC...');
      const origins = (dotEnv.ALLOWED_ORIGINS || process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.startsWith('https://'));
      const primaryOrigin = origins[0] || 'https://abermud.online';
      const ok = await waitForHealth(`${primaryOrigin}/api/health`, 'Public Cloudflare Domain');
      if (!ok) process.exit(1);
    }
    console.log(`\n=== Remote deploy complete! Dev PC, GitHub, and ${ssh.host} are synced & healthy. ===\n`);
    return;
  }

  const hasCfToken = Boolean(dotEnv.CLOUDFLARE_TUNNEL_TOKEN || process.env.CLOUDFLARE_TUNNEL_TOKEN);
  const useCloudflare = !forceLocal && hasCfToken;

  const composeArgs = ['compose'];
  if (fs.existsSync(envPath)) {
    composeArgs.push('--env-file', '.env');
  }
  composeArgs.push('-f', 'docker-compose.yml');
  if (useCloudflare) {
    composeArgs.push('-f', 'docker-compose.cloudflare.yml');
  }
  composeArgs.push('up', '--build', '-d');

  console.log(`[3/4] Rebuilding & restarting Docker (${useCloudflare ? 'Live + Cloudflare Tunnel' : 'Local Only'})...`);
  console.log(`  > docker ${composeArgs.join(' ')}`);
  runInherit('docker', composeArgs);
  console.log('');

  // 4. Verify live endpoints
  if (skipVerify) {
    console.log('[4/4] Health verification skipped (--skip-verify).');
    return;
  }

  console.log('[4/4] Verifying live health endpoints...');
  const webPort = dotEnv.WEB_PORT || process.env.WEB_PORT || '6780';
  const localOk = await waitForHealth(`http://127.0.0.1:${webPort}/api/health`, 'Local Docker Bridge');

  let publicOk = true;
  if (useCloudflare) {
    const origins = (dotEnv.ALLOWED_ORIGINS || process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('https://'));
    const primaryOrigin = origins[0];
    if (primaryOrigin) {
      publicOk = await waitForHealth(`${primaryOrigin}/api/health`, 'Public Cloudflare Domain');
    }
  }

  if (!localOk || !publicOk) {
    console.error('\nDeploy finished, but one or more health checks failed. Check `docker logs abermud4-graphical`.');
    process.exit(1);
  }

  console.log('\n=== Deploy complete! Local, Git, and Docker are healthy. ===\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

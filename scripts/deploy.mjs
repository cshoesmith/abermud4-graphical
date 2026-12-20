#!/usr/bin/env node
/**
 * Single-Source-of-Truth Deploy & Ship Helper for AberMUD IV Graphical Edition
 *
 * Usage:
 *   npm run deploy                         # Syntax-check + rebuild/restart live Docker stack + verify health
 *   npm run deploy:local                   # Same, using docker-compose.yml only (no Cloudflare sidecar)
 *   npm run ship -- "Fix tooltip spacing"  # Syntax-check + git commit & push to origin/main + Docker deploy + verify
 */
import fs from 'node:fs';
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

function runCapture(cmd, cmdArgs) {
  return execFileSync(cmd, cmdArgs, { cwd: rootDir, encoding: 'utf8' }).trim();
}

function runInherit(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, { cwd: rootDir, stdio: 'inherit' });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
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
  console.log('\n=== AberMUD IV Graphical — Deploy Pipeline ===\n');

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
        console.error('  npm run ship -- "Describe your change"');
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
      console.log('  Note: You have uncommitted local changes (deploying them to Docker without pushing to Git).');
      console.log('        Use `npm run ship -- "Your message"` when ready to commit, push, and deploy together.');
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

  // 3. Rebuild & restart Docker stack (preserving player volumes)
  const dotEnv = parseDotEnv(envPath);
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

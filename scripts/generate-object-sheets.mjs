#!/usr/bin/env node
/**
 * AberMUD IV Graphical Edition — 2x2 Object Sprite Sheet Generator
 *
 * Generates 1K 1:1 2x2 chroma-key object sprite sheets using `gemini-nano-banana-2.1`
 * via `@google/genai`, then slices and cuts out each quadrant into a crisp
 * transparent PNG in `web/public/objects/<slug>.png`.
 *
 * Usage:
 *   node scripts/generate-object-sheets.mjs --sheet sheet_001
 *   node scripts/generate-object-sheets.mjs --concurrency 5
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const catalogPath = path.join(__dirname, 'object-catalog.json');
const objectsDir = path.join(rootDir, 'web', 'public', 'objects');
const rawDir = path.join(
  'C:\\Users\\chris\\.gemini\\antigravity\\brain\\6973acb2-69bd-493b-9e5a-0f589f2fb616\\scratch',
  'object_sheets'
);
const slicerScript = path.join(__dirname, 'slice-object-sheet.ps1');

const PRICING = { inputPerM: 1.5, textThoughtOutPerM: 7.5, imageOutPerM: 30.0 };

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(rootDir, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, '').trim();
    }
  }
  return '';
}

function parseArgs(argv) {
  const args = { sheet: '', concurrency: 5, limit: 0, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sheet') args.sheet = argv[++i];
    else if (a === '--concurrency') args.concurrency = Math.max(1, parseInt(argv[++i], 10) || 5);
    else if (a === '--limit') args.limit = Math.max(0, parseInt(argv[++i], 10) || 0);
    else if (a === '--force') args.force = true;
  }
  return args;
}

function estimateCostUsd(usage) {
  const inTokens = Number(usage?.total_input_tokens || 0);
  const thoughtTokens = Number(usage?.total_thought_tokens || 0);
  let imageOutTokens = 1120;
  let textOutTokens = 0;
  if (Array.isArray(usage?.output_tokens_by_modality) && usage.output_tokens_by_modality.length > 0) {
    imageOutTokens = 0;
    for (const item of usage.output_tokens_by_modality) {
      const mod = String(item.modality || '').toLowerCase();
      const cnt = Number(item.tokens || 0);
      if (mod.includes('image')) imageOutTokens += cnt;
      else textOutTokens += cnt;
    }
  }
  return Number(
    (
      (inTokens / 1e6) * PRICING.inputPerM +
      ((textOutTokens + thoughtTokens) / 1e6) * PRICING.textThoughtOutPerM +
      (imageOutTokens / 1e6) * PRICING.imageOutPerM
    ).toFixed(6)
  );
}

function describeItem(it) {
  const bits = [`"${it.name}"`];
  if (it.slug.includes('_')) {
    const variant = it.slug.split('_').slice(1).join(' ');
    bits.push(`(${variant} variant)`);
  }
  if (it.desc) bits.push(`— ${it.desc}`);
  if (it.examine && it.examine.length > 8) {
    bits.push(`Detail: ${it.examine.slice(0, 120)}`);
  }
  return bits.join(' ');
}

function buildSheetPrompt(sheet) {
  const isMagenta = sheet.chroma === 'magenta';
  const bgDesc = isMagenta
    ? 'SOLID FLAT PURE BRIGHT MAGENTA (#FF00FF) CHROMA-KEY BACKGROUND across the ENTIRE square canvas (strictly NO pink, purple, or magenta color on any item)'
    : 'SOLID FLAT PURE BRIGHT GREEN (#00FF00) CHROMA-KEY BACKGROUND across the ENTIRE square canvas (strictly NO green color on any item)';

  const slots = ['TOP-LEFT QUADRANT', 'TOP-RIGHT QUADRANT', 'BOTTOM-LEFT QUADRANT', 'BOTTOM-RIGHT QUADRANT'];
  const lines = [];
  for (let i = 0; i < 4; i++) {
    const it = sheet.items[i];
    if (it) {
      lines.push(`- ${slots[i]}: ${describeItem(it)}`);
    } else {
      lines.push(`- ${slots[i]}: LEAVE COMPLETELY EMPTY solid flat chroma background.`);
    }
  }

  return [
    `Classic 1980s High Fantasy RPG item icon sprite sheet painted in rich traditional oil-on-canvas fantasy book-cover style (Alan Lee, Keith Parkinson, Larry Elmore, classic tabletop RPG equipment plates).`,
    `Render EXACTLY 4 isolated fantasy game objects arranged strictly in an invisible 2x2 grid — one distinct single object centered well inside each of the 4 equal quadrants, with wide empty background margin around every object so NO two objects ever touch or cross the horizontal/vertical centerlines:`,
    ...lines,
    ``,
    `STRICT RULES:`,
    `- ${bgDesc}.`,
    `- NO grid lines, NO borders, NO dividing lines, NO frames, NO pedestals, NO cast ground shadows, NO smoke/fog touching quadrant edges.`,
    `- NO text, NO words, NO letters, NO numbers, NO labels anywhere.`,
    `- Each object is a standalone iconic RPG inventory/room sprite with crisp clean silhouette, painterly highlights, and warm weathered medieval fantasy textures.`,
  ].join('\n');
}

async function processSheet(ai, sheet) {
  const rawPath = path.join(rawDir, `${sheet.id}.jpg`);
  const prompt = buildSheetPrompt(sheet);

  let costUsd = 0;
  let elapsedMs = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const t0 = Date.now();
      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-2.1',
        input: prompt,
        response_format: {
          type: 'image',
          aspect_ratio: '1:1',
          image_size: '1K',
          mime_type: 'image/jpeg',
        },
        store: false,
      });
      const outImg = interaction.output_image;
      if (!outImg || !outImg.data) throw new Error(`No image returned (status=${interaction.status})`);
      fs.writeFileSync(rawPath, Buffer.from(outImg.data, 'base64'));
      costUsd = estimateCostUsd(interaction.usage);
      elapsedMs = Date.now() - t0;
      break;
    } catch (err) {
      const status = err?.status || 0;
      const msg = String(err?.message || err);
      const isTransient = status === 500 || status === 502 || status === 503 || status === 504 || /fetch failed|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (attempt === 1 && isTransient) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      return { ok: false, id: sheet.id, error: msg, status };
    }
  }

  // Slice into 4 transparent PNGs
  const outs = [];
  for (let i = 0; i < 4; i++) {
    const it = sheet.items[i];
    outs.push(it ? path.join(objectsDir, `${it.slug}.png`) : '');
  }
  await execFileAsync(
    'pwsh',
    ['-NoProfile', '-File', slicerScript, '-InputPath', rawPath, '-Outputs', outs.join(','), '-MaxSize', '384'],
    { maxBuffer: 1024 * 1024 * 5 }
  );

  return {
    ok: true,
    id: sheet.id,
    items: sheet.items.map((x) => x.slug),
    costUsd,
    elapsedMs,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = loadApiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY not found');

  fs.mkdirSync(objectsDir, { recursive: true });
  fs.mkdirSync(rawDir, { recursive: true });

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  let targetSheets = catalog.sheets;

  if (args.sheet) {
    targetSheets = targetSheets.filter((s) => s.id === args.sheet);
  } else if (!args.force) {
    targetSheets = targetSheets.filter((s) =>
      s.items.some((it) => !fs.existsSync(path.join(objectsDir, `${it.slug}.png`)))
    );
  }
  if (args.limit > 0) targetSheets = targetSheets.slice(0, args.limit);

  console.log(`Target object sheets: ${targetSheets.length} (${targetSheets.reduce((a, s) => a + s.items.length, 0)} items)`);
  if (!targetSheets.length) return;

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  let idx = 0;
  let aborted = false;
  let okCount = 0;
  let failCount = 0;
  let totalCost = 0;

  async function worker() {
    while (idx < targetSheets.length && !aborted) {
      const sheet = targetSheets[idx++];
      const res = await processSheet(ai, sheet);
      if (res.ok) {
        okCount++;
        totalCost += res.costUsd;
        console.log(`[OK]   ${res.id} [${res.items.join(', ')}] $${res.costUsd.toFixed(4)} (${(res.elapsedMs / 1000).toFixed(1)}s)`);
      } else {
        failCount++;
        console.error(`[FAIL] ${res.id}: ${res.error}`);
        if (res.status === 402 || res.status === 403 || res.status === 429 || /402|429|depleted|quota|rate limit/i.test(res.error)) {
          console.error('[ABORT] Credit/quota limit detected — stopping cleanly.');
          aborted = true;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(args.concurrency, targetSheets.length) }, worker));
  console.log(`\nSUMMARY: ${okCount}/${targetSheets.length} sheets succeeded, ${failCount} failed, total est. cost: $${totalCost.toFixed(4)}`);
  if (failCount > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

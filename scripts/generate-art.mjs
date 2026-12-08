#!/usr/bin/env node
/**
 * AberMUD IV Graphical Edition — Gemini Artwork Generator
 *
 * Uses the official @google/genai SDK (Interactions API) with `gemini-nano-banana-2.1`
 * to generate 1980s fantasy room paintings (16:9) and chroma-key mob sprites (1:1),
 * supporting optional visual reference images for multi-state character consistency
 * and reporting exact token usage + USD cost per image.
 *
 * Usage:
 *   node scripts/generate-art.mjs --out path.jpg --aspect 1:1 --size 1K --prompt "..." [--ref peaceful.png]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Official Standard Paid Tier rates for gemini-nano-banana-2.1 (USD per 1M tokens)
const PRICING = {
  'gemini-nano-banana-2.1': {
    inputPerM: 1.50,
    textThoughtOutPerM: 7.50,
    imageOutPerM: 30.00,
    defaultImageTokens: { '512': 747, '1K': 1120, '2K': 1680, '4K': 3780 },
  },
};

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(rootDir, '.env');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) {
        return m[1].replace(/^["']|["']$/g, '').trim();
      }
    }
  }
  return '';
}

function parseArgs(argv) {
  const args = {
    model: 'gemini-nano-banana-2.1',
    aspect: '1:1',
    size: '1K',
    mime: 'image/jpeg',
    out: '',
    prompt: '',
    promptFile: '',
    refs: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model') args.model = argv[++i];
    else if (a === '--aspect') args.aspect = argv[++i];
    else if (a === '--size') args.size = argv[++i];
    else if (a === '--mime') args.mime = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--prompt') args.prompt = argv[++i];
    else if (a === '--prompt-file') args.promptFile = argv[++i];
    else if (a === '--ref') args.refs.push(argv[++i]);
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (args.promptFile) {
    args.prompt = fs.readFileSync(args.promptFile, 'utf8').trim();
  }
  if (!args.out) throw new Error('Missing --out <path>');
  if (!args.prompt) throw new Error('Missing --prompt or --prompt-file');
  return args;
}

function mimeForExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function estimateCostUsd(model, size, usage) {
  const p = PRICING[model] || PRICING['gemini-nano-banana-2.1'];
  const inTokens = Number(usage?.total_input_tokens || 0);
  const thoughtTokens = Number(usage?.total_thought_tokens || 0);

  let imageOutTokens = 0;
  let textOutTokens = 0;
  if (Array.isArray(usage?.output_tokens_by_modality) && usage.output_tokens_by_modality.length > 0) {
    for (const item of usage.output_tokens_by_modality) {
      const mod = String(item.modality || '').toLowerCase();
      const cnt = Number(item.tokens || 0);
      if (mod.includes('image')) imageOutTokens += cnt;
      else textOutTokens += cnt;
    }
  } else {
    imageOutTokens = p.defaultImageTokens[size] || 1120;
    textOutTokens = Math.max(0, Number(usage?.total_output_tokens || 0) - imageOutTokens);
  }

  const inputUsd = (inTokens / 1_000_000) * p.inputPerM;
  const textThoughtUsd = ((textOutTokens + thoughtTokens) / 1_000_000) * p.textThoughtOutPerM;
  const imageUsd = (imageOutTokens / 1_000_000) * p.imageOutPerM;
  const totalUsd = inputUsd + textThoughtUsd + imageUsd;

  return {
    inTokens,
    thoughtTokens,
    textOutTokens,
    imageOutTokens,
    inputUsd: Number(inputUsd.toFixed(6)),
    textThoughtUsd: Number(textThoughtUsd.toFixed(6)),
    imageUsd: Number(imageUsd.toFixed(6)),
    totalUsd: Number(totalUsd.toFixed(6)),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.error('ERROR: GEMINI_API_KEY not found in environment or abermud4-graphical/.env');
    process.exit(2);
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

  let input;
  if (args.refs.length > 0) {
    input = [];
    for (const refPath of args.refs) {
      const buf = fs.readFileSync(refPath);
      input.push({
        type: 'image',
        mime_type: mimeForExt(refPath),
        data: buf.toString('base64'),
      });
    }
    input.push({ type: 'text', text: args.prompt });
  } else {
    input = args.prompt;
  }

  const t0 = Date.now();
  const interaction = await ai.interactions.create({
    model: args.model,
    input,
    response_format: {
      type: 'image',
      aspect_ratio: args.aspect,
      image_size: args.size,
      mime_type: args.mime,
    },
    store: false,
  });
  const elapsedMs = Date.now() - t0;

  const outImg = interaction.output_image;
  if (!outImg || !outImg.data) {
    console.error('ERROR: Model did not return an image. Status:', interaction.status);
    if (interaction.output_text) console.error('Text:', interaction.output_text);
    process.exit(1);
  }

  const outPath = path.resolve(args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const bytes = Buffer.from(outImg.data, 'base64');
  fs.writeFileSync(outPath, bytes);

  const cost = estimateCostUsd(args.model, args.size, interaction.usage);
  console.log(
    JSON.stringify(
      {
        ok: true,
        model: args.model,
        aspect: args.aspect,
        size: args.size,
        mime: outImg.mime_type || args.mime,
        bytes: bytes.length,
        elapsedMs,
        out: outPath,
        usage: interaction.usage || null,
        cost,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('ERROR:', err?.message || err);
  if (err?.status) console.error('HTTP Status:', err.status);
  process.exit(1);
});

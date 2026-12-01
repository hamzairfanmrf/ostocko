#!/usr/bin/env node
/**
 * Generate static geo data for Vercel runtime.
 *
 * Problem:
 *  @xupytersolutions/geo loads countries.csv.gz / states.csv.gz / cities.csv.gz
 *  via fs.readFileSync(path.join(__dirname, "data", "...")) at *runtime*.
 *  Next.js output-file-tracing only traces .js files, so the .gz files are
 *  missing in the Lambda (/var/task) -> ENOENT. Trying to fix it with
 *  outputFileTracingIncludes + pnpm's isolated store causes ENOTDIR because
 *  pnpm uses junctions (node_modules/.pnpm/.../node_modules/@xupytersolutions/*).
 *
 * Solution:
 *  Run this at *build* time (when the .gz files DO exist on the build machine),
 *  expand them once, and write a plain JSON file that is bundled by webpack.
 *  The API route then imports the JSON — no fs, no tracing, works on Vercel
 *  and in Docker (standalone).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const outDir = path.join(projectRoot, 'src', 'generated');
const outFile = path.join(outDir, 'geo-data.json');

async function main() {
  // Import after install — at build time the files exist, so this succeeds.
  // Use dynamic import to avoid ESM/CJS interop issues on Windows.
  const common = await import('@xupytersolutions/common');
  const { getCountries, getStates, getCities, getCurrencies } = common;

  console.log('[generate-geo] loading geo data from @xupytersolutions/common...');

  const countries = getCountries();
  console.log(`[generate-geo] countries: ${countries.length}`);

  // Collect all states
  const states = [];
  for (const c of countries) {
    const s = getStates(c.code);
    if (s?.length) states.push(...s);
  }
  console.log(`[generate-geo] states: ${states.length}`);

  // Collect all cities (can be large ~150k)
  const cities = [];
  for (const s of states) {
    const cs = getCities(s.code);
    if (cs?.length) cities.push(...cs);
  }
  console.log(`[generate-geo] cities: ${cities.length}`);

  let currencies = [];
  try {
    currencies = getCurrencies?.() ?? [];
    console.log(`[generate-geo] currencies: ${currencies.length}`);
  } catch {
    currencies = [];
  }

  const payload = { countries, states, cities, currencies };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(payload), 'utf8');

  const stat = fs.statSync(outFile);
  console.log(`[generate-geo] wrote ${path.relative(projectRoot, outFile)} (${(stat.size / 1024).toFixed(1)} KB)`);

  // Also emit a tiny JS wrapper for fast import without JSON import assertions
  // (kept for backward compat, not used).
}

main().catch((err) => {
  console.error('[generate-geo] failed:', err);
  process.exit(1);
});

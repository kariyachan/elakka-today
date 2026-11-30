#!/usr/bin/env node
// Fetches published small cardamom auction results from the Spices Board of India
// website, validates them and writes static JSON for the React app.
// The sync logic lives in ./lib/sync.mjs (shared with the server's "Check now").
//
// Usage: node scripts/fetch-prices.mjs [--full] [--dry-run] [--out <dir>]
//   --full     always download the full archive (otherwise a quick check runs first)
//   --dry-run  fetch and report, but write nothing
//   --out      output folder (default public/data; use dist/data on a deployed build)

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSync } from './lib/sync.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const outIndex = argv.indexOf('--out');
  const outArg = outIndex >= 0 ? argv[outIndex + 1] : undefined;
  if (outIndex >= 0 && (!outArg || outArg.startsWith('--'))) throw new Error('--out needs a folder path');
  return {
    full: argv.includes('--full'),
    dryRun: argv.includes('--dry-run'),
    dataDir: outArg ? path.resolve(outArg) : path.join(ROOT, 'public', 'data'),
  };
}

try {
  const options = parseArgs(process.argv.slice(2));
  const r = await runSync({ ...options, trigger: 'cli' });
  const prefix = options.dryRun ? '[dry run] ' : '';
  if (!r.ok) {
    console.error(`Sync failed: ${r.error}. Previously stored data was kept.`);
    process.exitCode = 1;
  } else if (r.mode === 'quick') {
    console.log(`${prefix}Quick check: no new results.`);
  } else {
    console.log(
      `${prefix}Full fetch (${r.reason}): ${r.sourceRows} source rows, ${r.added} added, ${r.updated} updated, ` +
        `${r.invalid} invalid, ${r.duplicate} duplicate. Latest auction ${r.latestAuctionDate}.`,
    );
  }
} catch (err) {
  console.error(String(err?.message ?? err));
  process.exitCode = 1;
}

// Preview (and with --publish, publish) a list of web paths. Records are given with .json.
// Usage: node tools/migrate/preview.mjs [--publish] <paths-file.json>
import fs from 'node:fs';
import { activate, pool } from './lib/aem.mjs';

const args = process.argv.slice(2);
const publish = args.includes('--publish');
const file = args.find((a) => a.endsWith('.json'));
const paths = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const action of publish ? ['preview', 'live'] : ['preview']) {
  const res = await pool(paths, 4, (p) => activate(action, p));
  const bad = res.filter((r) => r.status >= 300);
  console.log(`${action}: ${res.length} paths, ${bad.length} failed`);
  for (const r of bad.slice(0, 20)) console.log('  ', r.status, r.path, r.error || '');
}

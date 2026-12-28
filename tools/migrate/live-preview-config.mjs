// Adds Experience Workspace Live Preview (da-live #1910, da-nx #1174) to the site config:
//   sc-library  one row: the sc-live extension, opened beside the form (split view)
//   sc-live     one row per model: the page that renders a record ({path} is the record path)
// Run `node sc-studio/scripts/setup-site.mjs …` first for the editor.path and channels rows.
//   node tools/migrate/live-preview-config.mjs            # dry run: prints what it would add
//   node tools/migrate/live-preview-config.mjs --apply    # backs up the config, writes, re-checks
// Only adds rows that aren't there, and adds models to the extension row's schemas list; every
// other sheet is checked unchanged after the write.
import fs from 'node:fs';
import os from 'node:os';
import { ORG, SITE } from './lib/aem.mjs';

const CONFIG = `https://api.aem.live/${ORG}/sites/${SITE}/config/editor/da.json`;
const PAGES = `https://main--${SITE}--${ORG}.aem.page`;
const EXTENSION = 'https://scpreview--aem-apps--adobe-rnd.aem.page/tools/plugins/sc-live/sc-live.html?nx=sclive';
const MODELS = ['experience', 'property', 'restaurant', 'offer', 'campaign', 'audience'];
// what a model's page is called in the editor's preview picker
const LABEL = { audience: 'Website (EDS) · /new homepage' };

const ADD = {
  'sc-library': [{
    title: 'Live preview', path: EXTENSION, experience: 'split-view', schemas: MODELS.join(', '),
  }],
  'sc-live': MODELS.map((schema) => ({
    schema, label: LABEL[schema] || `Website (EDS) · ${schema} page`, url: `${PAGES}/preview/${schema}?record={path}`, device: 'desktop',
  })),
};

const tok = (() => {
  const t = JSON.parse(fs.readFileSync(`${os.homedir()}/.aem/da-token.json`, 'utf8'));
  return t.access_token || t.token || t.accessToken;
})();
const headers = { Authorization: `Bearer ${tok}` };

async function read() {
  const r = await fetch(CONFIG, { headers, cache: 'no-store' });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error(`read config: ${r.status}`);
  return r.json();
}

const key = (row) => JSON.stringify(Object.entries(row).sort());
const before = await read();
const next = structuredClone(before);
const changes = [];
// models missing from an extension row that is already there (same title and path) are added to it
const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
for (const row of ADD['sc-library']) {
  const live = (next['sc-library'] || []).find((r) => r.title === row.title && r.path === row.path);
  const missing = live ? list(row.schemas).filter((m) => !list(live.schemas).includes(m)) : [];
  if (missing.length) {
    changes.push(`sc-library: schemas "${live.schemas}" + ${missing.join(', ')}`);
    live.schemas = [...list(live.schemas), ...missing].join(', ');
  }
  if (live) row.schemas = live.schemas;
}
for (const [sheet, rows] of Object.entries(ADD)) {
  const have = new Set((next[sheet] || []).map(key));
  for (const row of rows) {
    if (have.has(key(row))) continue;
    next[sheet] = [...(next[sheet] || []), row];
    changes.push(`${sheet}: add ${Object.values(row).join(' | ')}`);
  }
}
console.log(changes.length ? changes.map((c) => `  ${c}`).join('\n') : '  nothing to change');
if (!process.argv.includes('--apply') || !changes.length) {
  if (changes.length) console.log('\nDry run. Add --apply to write.');
  process.exit(0);
}

const backup = `config-backup-${ORG}-${SITE}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.writeFileSync(backup, JSON.stringify(before, null, 2));
console.log(`backed up to ${backup}`);
const r = await fetch(CONFIG, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
if (!r.ok) throw new Error(`save config: ${r.status} ${r.headers.get('x-error') || ''}`);
const after = await read();
const others = (cfg) => JSON.stringify(Object.entries(cfg).filter(([k]) => !(k in ADD)).sort());
const same = others(after) === others(before);
console.log(`saved (${r.status}); other sheets unchanged: ${same}`);
if (!same) throw new Error(`Other sheets changed. Restore from ${backup}.`);

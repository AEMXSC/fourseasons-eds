// Add the hotel menu (page-nav) and At a glance (glance) to every hotel page, without overwriting
// author edits: read-modify-write of each page's live source, inserted once before its first
// chapter; plus the placeholder keys they need (missing keys only; authored texts stay).
//   node tools/migrate/hotel-glance.mjs [--only /maui/] [--preview-only] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import {
  readSource, writeSource, activate, pool,
} from './lib/aem.mjs';
import { sheet } from './lib/page-docs.mjs';
import SITE_COPY from './site-copy.mjs';

const OUT = 'tools/migrate/out';
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const only = opt('--only');
const dry = args.includes('--dry');
const previewOnly = args.includes('--preview-only');

const SECTIONS = '<div><div class="page-nav"><div><div></div></div></div></div>'
  + '<div><div class="glance"><div><div></div></div></div></div>';
const FIRST_CHAPTER = /<div>\s*<div class="chapter">/;

const written = [];
const failures = [];
const fail = (p, step, msg) => { failures.push({ path: p, step, msg }); console.error(`FAIL ${step} ${p}: ${msg}`); };

async function put(docPath, body, type, webPath) {
  if (dry) {
    const f = `${OUT}/import${docPath}`;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
  } else {
    try { await writeSource(docPath, body, type); } catch (e) { fail(docPath, 'write', e.message); return false; }
  }
  written.push(webPath);
  return true;
}

async function pages() {
  const index = JSON.parse(await readSource('/records-index.json'));
  const hotels = index.data.filter((r) => r.schema === 'property' && r.page && (!only || r.page === only));
  let added = 0;
  for (const { page } of hotels) {
    const docPath = `${page.endsWith('/') ? page : `${page}/`}index.html`;
    const html = await readSource(docPath);
    if (!html) { fail(docPath, 'read', 'no source'); continue; }
    if (html.includes('class="glance"') || html.includes('class="page-nav"')) { console.log(`skip ${page} (already there)`); continue; }
    if (!FIRST_CHAPTER.test(html)) { fail(docPath, 'insert', 'no chapter section'); continue; }
    if (await put(docPath, html.replace(FIRST_CHAPTER, (m) => `${SECTIONS}${m}`), 'text/html', page)) added += 1;
  }
  console.log(`pages: ${added}/${hotels.length} hotel pages updated`);
}

async function placeholders() {
  const ph = JSON.parse(await readSource('/placeholders.json'));
  const keys = new Set(ph.data.map((r) => r.Key));
  const rows = Object.entries(SITE_COPY.labels).filter(([k]) => !keys.has(k)).map(([Key, Text]) => ({ Key, Text }));
  if (rows.length) await put('/placeholders.json', sheet([...ph.data, ...rows]), 'application/json', '/placeholders.json');
  console.log(`placeholders: ${rows.length} added (${rows.map((r) => r.Key).join(', ')})`);
}

async function activateAll() {
  for (const action of previewOnly ? ['preview'] : ['preview', 'live']) {
    const res = await pool(written, 4, (p) => activate(action, p));
    const bad = res.filter((r) => r.status !== 200);
    bad.forEach((r) => fail(r.path, action, `${r.status} ${r.error || ''}`));
    console.log(`${action}: ${res.length - bad.length}/${res.length} OK`);
  }
}

await placeholders();
await pages();
if (!dry && written.length) await activateAll();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/hotel-glance-report.json`, JSON.stringify({
  at: new Date().toISOString(), only, dry, previewOnly, written, failures,
}, null, 1));
if (failures.length) process.exitCode = 1;

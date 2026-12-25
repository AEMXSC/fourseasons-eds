// Weddings FAQ: fourseasons.com puts its hotel-level FAQ on each hotel's weddings page (an
// accordion headed "FAQ"). Captured from the rendered pages (fetch.mjs --rendered
// https://www.fourseasons.com/<slug>/weddings/) into the property record's weddingFaq, and shown on
// the hotel page by the faq block. Nothing an author owns is overwritten:
//   parse    out/rendered/<slug>_weddings_ -> out/faq/weddings.json (question, answer, source URL)
//   schema   property schema + weddingFaq, only if the live schema is the one this repo last pushed
//   records  property records: weddingFaq added where it is empty (--force replaces it)
//   pages    hotel pages: a faq section before booking (once)
//   site     placeholders: missing keys only
//   activate preview and publish records and pages (--preview-only: preview)
//   node tools/migrate/faq-weddings.mjs [--steps parse,schema,records,pages,site,activate] [--only maui] [--force] [--preview-only] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import {
  readSource, writeSource, activate, pool,
} from './lib/aem.mjs';
import { sheet } from './lib/page-docs.mjs';
import SITE_COPY from './site-copy.mjs';

const OUT = 'tools/migrate/out';
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const steps = (opt('--steps') || 'parse,schema,records,pages,site,activate').split(',');
const only = opt('--only');
const force = args.includes('--force');
const dry = args.includes('--dry');
const previewOnly = args.includes('--preview-only');
const SLUGS = ['maui', 'oahu', 'lanai', 'hualalai', 'borabora', 'paris', 'newyork', 'tokyo', 'otemachi', 'kyoto']
  .filter((s) => !only || s === only);

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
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
  if (webPath) written.push(webPath);
  return true;
}

// ---------- parse ----------
function parse() {
  const faq = {};
  for (const slug of SLUGS) {
    const file = `${OUT}/rendered/www.fourseasons.com_${slug}_weddings_`;
    if (!fs.existsSync(file)) { fail(file, 'parse', 'not fetched'); continue; }
    const $ = cheerio.load(fs.readFileSync(file, 'utf8'));
    const items = [];
    $('.ComponentAccordion').filter((i, e) => /^faqs?$/i.test(clean($(e).find('.ComponentAccordion-title').first().text())))
      .find('dl > div > dt, dl > dt').each((i, e) => {
        const question = clean($(e).text());
        const answer = clean($(e).next('dd').text());
        if (question && answer) items.push({ question, answer });
      });
    faq[slug] = { source: `https://www.fourseasons.com/${slug}/weddings/`, items };
    console.log(`parse ${slug}: ${items.length} questions`);
  }
  fs.mkdirSync(`${OUT}/faq`, { recursive: true });
  fs.writeFileSync(`${OUT}/faq/weddings.json`, `${JSON.stringify(faq, null, 1)}\n`);
}
const captured = () => JSON.parse(fs.readFileSync(`${OUT}/faq/weddings.json`, 'utf8'));

// ---------- schema ----------
async function schema() {
  const docPath = '/.da/forms/schemas/property.json';
  const live = JSON.parse(await readSource(docPath));
  const next = JSON.parse(fs.readFileSync('tools/migrate/schemas/property.json', 'utf8'));
  if (live.properties?.weddingFaq) { console.log('schema: weddingFaq already there'); return; }
  const pushed = JSON.parse(execFileSync('git', ['show', 'HEAD:tools/migrate/schemas/property.json'], { encoding: 'utf8' }));
  if (JSON.stringify(live) !== JSON.stringify(pushed)) {
    fail(docPath, 'schema', 'live schema differs from the last pushed one (edited in Experience Workspace?): not overwritten');
    return;
  }
  await put(docPath, `${JSON.stringify(next, null, 2)}\n`, 'application/json');
  console.log('schema: property + weddingFaq');
}

// ---------- records ----------
async function records() {
  const faq = captured();
  const index = JSON.parse(await readSource('/records-index.json')).data;
  let n = 0;
  for (const slug of SLUGS) {
    const items = faq[slug]?.items || [];
    const row = index.find((r) => r.schema === 'property' && r.page === `/${slug}/`);
    if (!items.length || !row) { if (!row) fail(slug, 'records', 'no property in records-index'); continue; }
    const live = JSON.parse(await readSource(`${row.path}.json`));
    if (live.data?.weddingFaq?.length && !force) { console.log(`records ${slug}: weddingFaq already there`); continue; }
    const data = { ...live.data, weddingFaq: items };
    if (await put(`${row.path}.json`, JSON.stringify({ ...live, data }), 'application/json', `${row.path}.json`)) n += 1;
  }
  console.log(`records: ${n} properties updated`);
}

// ---------- pages ----------
const FAQ_SECTION = '<div><div class="faq"><div><div>source</div><div>weddingFaq</div></div></div></div>';
const BOOKING = /<div>\s*<div class="booking">/;

async function pages() {
  const faq = captured();
  let n = 0;
  for (const slug of SLUGS) {
    if (!faq[slug]?.items?.length) continue;
    const docPath = `/${slug}/index.html`;
    const html = await readSource(docPath);
    if (!html) { fail(docPath, 'pages', 'no source'); continue; }
    if (html.includes('class="faq"')) { console.log(`pages ${slug}: faq already there`); continue; }
    if (!BOOKING.test(html)) { fail(docPath, 'pages', 'no booking section'); continue; }
    if (await put(docPath, html.replace(BOOKING, (m) => `${FAQ_SECTION}${m}`), 'text/html', `/${slug}/`)) n += 1;
  }
  console.log(`pages: ${n} hotel pages updated`);
}

// ---------- site ----------
async function site() {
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

const STEPS = {
  parse, schema, records, pages, site, activate: activateAll,
};
for (const s of steps) {
  if (s === 'activate' && (dry || !written.length)) continue;
  await STEPS[s]();
}
fs.writeFileSync(`${OUT}/faq-weddings-report.json`, JSON.stringify({
  at: new Date().toISOString(), steps, only, force, dry, previewOnly, written, failures,
}, null, 1));
if (failures.length) process.exitCode = 1;

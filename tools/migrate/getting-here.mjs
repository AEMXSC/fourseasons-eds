// Getting here: each hotel's airports and stations (fourseasons.com/<slug>/getting-here/, the
// "Transport Hubs and Directions" table: name, directions link, travel time, distance) and its time
// zone (the IANA zone in the page's booking widget data), into the property record. The glance
// block shows them, with the local time. Nothing an author owns is overwritten:
//   parse    out/rendered/<slug>_getting-here_ -> out/getting-here.json
//   schema   property schema + timezone, transportHubs, only if the live schema is the one this repo last pushed
//   records  property records: fields added where empty (--force replaces them)
//   site     placeholders: missing keys only
//   activate preview and publish what was written (--preview-only: preview)
//   node tools/migrate/getting-here.mjs [--steps parse,schema,records,site,activate] [--only maui] [--force] [--preview-only] [--dry]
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
const steps = (opt('--steps') || 'parse,schema,records,site,activate').split(',');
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

// "FROM NARITA INTERNATIONAL AIRPORT (NRT)" -> "Narita International Airport (NRT)"
const hubName = (s) => {
  const name = s.replace(/^from\s+/i, '');
  if (name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\(([a-z]{3})\)/gi, (m, c) => `(${c.toUpperCase()})`);
};

const validZone = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

// ---------- parse ----------
function parse() {
  const all = {};
  for (const slug of SLUGS) {
    const file = `${OUT}/rendered/www.fourseasons.com_${slug}_getting-here_`;
    if (!fs.existsSync(file)) { fail(file, 'parse', 'not fetched'); continue; }
    const html = fs.readFileSync(file, 'utf8');
    const $ = cheerio.load(html);
    // Each hub is its own table on the page, under whatever heading: an item is a hub when the item
    // after it is "Travel Time"; "Distance" belongs to the hub before it.
    const hubs = [];
    let prev = null;
    $('dl.TableList-item').each((i, e) => {
      const key = clean($(e).children('dt').first().text());
      const dd = $(e).children('dd').first();
      const value = clean(dd.find('.TableList-item-description-text').first().text()) || clean(dd.text());
      if (/^travel time$/i.test(key)) {
        if (prev) hubs.push({ ...prev, travelTime: value.replace(/\s*\*+$/, '') });
        prev = null;
        return;
      }
      if (/^distance$/i.test(key)) { if (hubs.length && !hubs.at(-1).distance) hubs.at(-1).distance = value; return; }
      prev = key ? { name: hubName(key), directionsUrl: dd.find('a[href^="http"]').first().attr('href') || undefined } : null;
    });
    const tz = html.match(/&quot;timezone&quot;:&quot;([A-Za-z_]+\/[A-Za-z_/-]+)&quot;/)?.[1];
    all[slug] = {
      source: `https://www.fourseasons.com/${slug}/getting-here/`,
      timezone: tz && validZone(tz) ? tz : undefined,
      transportHubs: hubs,
    };
    console.log(`parse ${slug}: ${tz || 'NO TIME ZONE'}; ${hubs.map((x) => `${x.name} [${x.travelTime || '-'} | ${x.distance || '-'}]`).join('; ') || 'no hubs'}`);
  }
  fs.writeFileSync(`${OUT}/getting-here.json`, `${JSON.stringify(all, null, 1)}\n`);
}
const captured = () => JSON.parse(fs.readFileSync(`${OUT}/getting-here.json`, 'utf8'));

// ---------- schema ----------
async function schema() {
  const docPath = '/.da/forms/schemas/property.json';
  const live = JSON.parse(await readSource(docPath));
  if (live.properties?.transportHubs && live.properties?.timezone) { console.log('schema: fields already there'); return; }
  const pushed = JSON.parse(execFileSync('git', ['show', 'HEAD:tools/migrate/schemas/property.json'], { encoding: 'utf8' }));
  if (JSON.stringify(live) !== JSON.stringify(pushed)) {
    fail(docPath, 'schema', 'live schema differs from the last pushed one (edited in Experience Workspace?): not overwritten');
    return;
  }
  await put(docPath, fs.readFileSync('tools/migrate/schemas/property.json', 'utf8'), 'application/json');
  console.log('schema: property + timezone, transportHubs');
}

// ---------- records ----------
async function records() {
  const all = captured();
  const index = JSON.parse(await readSource('/records-index.json')).data;
  let n = 0;
  for (const slug of SLUGS) {
    const got = all[slug];
    const row = index.find((r) => r.schema === 'property' && r.page === `/${slug}/`);
    if (!got || !row) { if (!row) fail(slug, 'records', 'no property in records-index'); continue; }
    const live = JSON.parse(await readSource(`${row.path}.json`));
    const add = {};
    if (got.timezone && (force || !live.data?.timezone)) add.timezone = got.timezone;
    if (got.transportHubs.length && (force || !live.data?.transportHubs?.length)) add.transportHubs = got.transportHubs;
    if (!Object.keys(add).length) { console.log(`records ${slug}: nothing to add`); continue; }
    const data = { ...live.data, ...add };
    if (await put(`${row.path}.json`, JSON.stringify({ ...live, data }), 'application/json', `${row.path}.json`)) n += 1;
  }
  console.log(`records: ${n} properties updated`);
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
  parse, schema, records, site, activate: activateAll,
};
for (const s of steps) {
  if (s === 'activate' && (dry || !written.length)) continue;
  await STEPS[s]();
}
fs.writeFileSync(`${OUT}/getting-here-report.json`, JSON.stringify({
  at: new Date().toISOString(), steps, only, force, dry, previewOnly, written, failures,
}, null, 1));
if (failures.length) process.exitCode = 1;

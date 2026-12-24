// Build tools/migrate/out/inventory.json from the per-property English sitemaps in out/raw.
// One row per source page in scope: { url, property, type, recordPath, pagePath, status }.
// Usage: node tools/migrate/inventory.mjs
import { propertyRecordPath } from './lib/property-path.mjs';
import fs from 'node:fs';

export const PROPERTIES = ['maui', 'oahu', 'lanai', 'hualalai', 'borabora', 'paris', 'newyork', 'tokyo', 'otemachi', 'kyoto'];
const EXPERIENCES_PER_PROPERTY = 10;
const RAW = 'tools/migrate/out/raw';

const slugOf = (s) => s.toLowerCase().replace(/_/g, '-').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
const locsOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

function classify(prop, url) {
  const path = new URL(url).pathname;
  const base = `/${prop}/`;
  if (path === base) return { type: 'property', recordPath: propertyRecordPath(prop) };
  let m = path.match(new RegExp(`^${base}dining/(restaurants|lounges|bars)/([^/]+)/$`));
  if (m) {
    const kind = m[1] === 'restaurants' ? 'restaurant' : m[1].replace(/s$/, '');
    return { type: 'restaurant', kind, recordPath: `/restaurants/${prop}-${slugOf(m[2])}` };
  }
  m = path.match(new RegExp(`^${base}experiences/([^/]+)/([^/]+)/$`));
  if (m) return { type: 'experience', subcategory: m[1], recordPath: `/experiences/${prop}-${slugOf(m[2])}` };
  m = path.match(new RegExp(`^${base}offers/([^/]+)/$`));
  if (m) return { type: 'offer', recordPath: `/offers/${prop}-${slugOf(m[1])}` };
  return null;
}

// Round-robin across subcategories so each property keeps its range (sea, land, culture…).
function pickExperiences(rows, n) {
  const groups = new Map();
  for (const r of rows) groups.set(r.subcategory, [...(groups.get(r.subcategory) || []), r]);
  const queues = [...groups.values()];
  const picked = [];
  while (picked.length < n && queues.some((q) => q.length)) {
    for (const q of queues) if (q.length && picked.length < n) picked.push(q.shift());
  }
  return picked;
}

export function buildInventory() {
  const rows = [];
  const counts = {};
  for (const prop of PROPERTIES) {
    const file = `${RAW}/www.fourseasons.com_en_${prop}_sitemap.xml`;
    if (!fs.existsSync(file)) throw new Error(`missing sitemap for ${prop}: run fetch.mjs first`);
    const locs = locsOf(file);
    const found = locs.map((url) => ({ url, property: prop, ...classify(prop, url) })).filter((r) => r.type);
    const exps = found.filter((r) => r.type === 'experience');
    const kept = [...found.filter((r) => r.type !== 'experience'), ...pickExperiences(exps, EXPERIENCES_PER_PROPERTY)];
    counts[prop] = { sitemap: locs.length, inScope: found.length, selected: kept.length, experiencesFound: exps.length };
    for (const r of kept) rows.push({ ...r, pagePath: new URL(r.url).pathname, status: 'pending' });
  }
  return { rows, counts };
}

if (process.argv[1]?.endsWith('inventory.mjs')) {
  const { rows, counts } = buildInventory();
  const dupes = rows.filter((r, i) => rows.findIndex((x) => x.recordPath === r.recordPath) !== i);
  if (dupes.length) throw new Error(`record path collisions: ${dupes.map((d) => d.recordPath).join(', ')}`);
  fs.writeFileSync('tools/migrate/out/inventory.json', `${JSON.stringify({ generatedAt: new Date().toISOString(), counts, rows }, null, 1)}\n`);
  const byType = rows.reduce((a, r) => ({ ...a, [r.type]: (a[r.type] || 0) + 1 }), {});
  console.table(counts);
  console.log('selected by type', byType, 'total', rows.length);
}

// Map crawled pages to records, link properties to their restaurants/offers/experiences, merge the
// curated hero records, and validate every record against its schema with @adobe/da-sc-sdk.
// Writes out/records/<path>.json (delivered), out/internal/<path>.json (internal metadata),
// out/images.json (download list) and out/report.json.
// Usage: node tools/migrate/map.mjs
import fs from 'node:fs';
import path from 'node:path';
import { validateData } from '@adobe/da-sc-sdk';
import { schemas } from './schemas.mjs';
import { mapProperty, mapRestaurant, mapOffer } from './lib/html-mappers.mjs';
import { mapExperience } from './lib/feed-mapper.mjs';

const OUT = 'tools/migrate/out';
const HERO = 'https://main--sc-studio-h6--aemxsc.aem.page';
const HERO_PATHS = ['/properties/maui', '/properties/paris', '/properties/tokyo', '/experiences/maui-sunrise-yoga',
  '/experiences/maui-lomi-lomi', '/experiences/maui-outrigger-canoe', '/experiences/paris-morning-pilates',
  '/experiences/tokyo-garden-walk', '/offers/maui-wellness', '/offers/spring', '/offers/summer', '/campaigns/global-wellness-journey'];
const migratedAt = new Date().toISOString();
const migratedOn = migratedAt.slice(0, 10);

/** Drops undefined, empty strings, empty arrays and empty objects, so missing data stays absent. */
function prune(v) {
  if (Array.isArray(v)) { const a = v.map(prune).filter((x) => x !== undefined); return a.length ? a : undefined; }
  if (v && typeof v === 'object') {
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x)]).filter(([, x]) => x !== undefined));
    return Object.keys(o).length ? o : undefined;
  }
  return v === '' || v === null ? undefined : v;
}
const write = (file, obj) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`); };
const altOf = (name, propertyName) => (propertyName && !name.includes(propertyName) ? `${name}, ${propertyName}` : name);

const inv = JSON.parse(fs.readFileSync(`${OUT}/inventory.json`, 'utf8'));
const report = { migratedAt, counts: {}, failures: [], warnings: [], missingFields: {} };
const records = new Map(); // recordPath -> { schemaName, data, meta, internal, row }
const images = [];

const MAPPERS = { property: mapProperty, restaurant: mapRestaurant, offer: mapOffer };
for (const row of inv.rows) {
  const file = `${OUT}/pages${row.recordPath}.${row.type === 'experience' ? 'json' : 'html'}`;
  report.counts[row.type] ??= { inventory: 0, crawled: 0, mapped: 0, valid: 0 };
  report.counts[row.type].inventory += 1;
  if (!fs.existsSync(file)) { report.failures.push({ url: row.url, stage: 'crawl', reason: 'not crawled' }); continue; }
  report.counts[row.type].crawled += 1;
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const out = row.type === 'experience' ? mapExperience(JSON.parse(raw), row, { migratedOn }) : MAPPERS[row.type](raw, row);
    records.set(row.recordPath, { schemaName: row.type, ...out, row });
    report.counts[row.type].mapped += 1;
  } catch (err) {
    report.failures.push({ url: row.url, stage: 'map', reason: err.message });
  }
}

// Link each property to the records migrated for it.
const propertyName = {};
for (const [p, r] of records) if (r.schemaName === 'property') propertyName[r.row.property] = r.data.name;
for (const [p, r] of records) {
  if (r.schemaName !== 'property') continue;
  const mine = (type) => [...records.values()].filter((x) => x.schemaName === type && x.row.property === r.row.property).map((x) => x.row.recordPath);
  Object.assign(r.data, { restaurants: mine('restaurant'), offers: mine('offer'), experiences: mine('experience') });
  if (inv.rows.some((x) => x.property === r.row.property) && fs.existsSync(`${OUT}/raw/www.fourseasons.com_en_${r.row.property}_sitemap.xml`)
    && fs.readFileSync(`${OUT}/raw/www.fourseasons.com_en_${r.row.property}_sitemap.xml`, 'utf8').includes(`/${r.row.property}/spa/</loc>`)) {
    r.data.spa = { url: `https://www.fourseasons.com/${r.row.property}/spa/` };
  }
}

// Merge the curated hero records: their authored text wins, lists are joined (hero first).
for (const p of HERO_PATHS) {
  const hero = await (await fetch(`${HERO}${p}.json`)).json();
  const mig = records.get(p);
  const data = { ...hero.data };
  if (mig) {
    for (const [k, v] of Object.entries(mig.data)) {
      if (Array.isArray(v) && Array.isArray(data[k])) data[k] = [...new Set([...data[k], ...v])];
      else if (data[k] === undefined || k === 'slug') data[k] = v; // slug is the URL segment
    }
  }
  records.set(p, {
    schemaName: hero.metadata.schemaName, data, meta: mig?.meta || {}, imageSource: undefined,
    row: mig?.row || { recordPath: p, url: mig?.row?.url, property: p.split('/')[2].split('-')[0], type: hero.metadata.schemaName, hero: true },
    hero: true,
  });
}

for (const [p, r] of records) {
  const { row } = r;
  const slug = p.split('/').pop();
  if (r.imageSource && r.data.image) {
    const media = `./media/fs/${row.property}/${slug}.jpg`;
    images.push({ recordPath: p, source: r.imageSource, media });
    r.data.image = { src: media, alt: altOf(r.data.name || r.data.title || r.data.headline, propertyName[row.property]) };
  }
  const data = prune(r.data);
  const title = data.name || data.title || data.headline;
  const metadata = prune({
    schemaName: r.schemaName, title, locale: 'en', seoTitle: r.meta.seoTitle, seoDescription: r.meta.seoDescription,
    tags: [row.property, r.schemaName],
  });
  const internal = prune({
    sourceUrl: row.url, imageSourceUrl: r.imageSource, migratedAt: r.hero ? undefined : migratedAt,
    ...(r.schemaName !== 'experience' && !r.hero && { owner: 'Unassigned (migrated)' }),
  });
  const doc = { metadata, data };
  const { valid, errors } = validateData({ schema: schemas[r.schemaName], data: doc });
  const errs = Object.entries(errors || {}).filter(([, v]) => v);
  if (valid && !errs.length) {
    if (report.counts[r.schemaName]) report.counts[r.schemaName].valid += 1;
    write(`${OUT}/records${p}.json`, doc);
    if (internal) write(`${OUT}/internal${p}.json`, internal);
  } else {
    report.failures.push({ url: row.url, recordPath: p, stage: 'validate', reason: errs.map(([k, v]) => `${k}: ${[].concat(v).map((e) => e.message || e).join('; ')}`).join(' | ') });
  }
  for (const k of Object.keys(schemas[r.schemaName].properties.data.properties)) {
    if (data[k] === undefined) report.missingFields[`${r.schemaName}.${k}`] = (report.missingFields[`${r.schemaName}.${k}`] || 0) + 1;
  }
}

write(`${OUT}/images.json`, images);
write(`${OUT}/report.json`, report);
console.table(report.counts);
console.log(`records ${records.size}, images ${images.length}, failures ${report.failures.length}`);
for (const f of report.failures.slice(0, 25)) console.log(' ', f.stage, f.recordPath || f.url, '-', f.reason.slice(0, 160));

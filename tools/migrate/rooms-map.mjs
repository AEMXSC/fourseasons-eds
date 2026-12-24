// Map the crawled room pages (out/pages/rooms/*.html) to Room records and validate each against
// its schema. Writes out/records/rooms/<slug>.json, out/internal/rooms/<slug>.json,
// out/rooms-images.json (download list), out/rooms-links.json (each property's rooms and hotel
// code, for the property records) and out/rooms-report.json. Missing data stays empty.
// Source selectors are documented in tools/migrate/mapping.md (Room).
// Usage: node tools/migrate/rooms-map.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { validateData } from '@adobe/da-sc-sdk';
import { schemas } from './schemas.mjs';
import { imageRendition, pageMeta } from './lib/html-mappers.mjs';
import { propertyRecordPath } from './lib/property-path.mjs';

const OUT = 'tools/migrate/out';
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const write = (file, obj) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`); };
const prune = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
const srcOf = (el) => el.attr('srcset')?.trim().split(/\s+/)[0] || el.attr('src') || el.attr('data-src');

/** The details list as { beds: [text…], occupancy: [...], size: [...], … }, keyed by item class. */
function details($) {
  const out = {};
  $('.RoomDetailsList-item-container').each((i, el) => {
    const key = ($(el).attr('class').match(/RoomDetailsList-item-([a-z-]+)(?:\s|$)/g) || [])
      .map((c) => c.trim().replace('RoomDetailsList-item-', '')).find((c) => c !== 'container');
    const items = $(el).find('.RoomDetailsList-item-sublist-item').map((j, li) => clean($(li).text())).get();
    const copy = clean($(el).find('.RoomDetailsList-item-copy').text());
    if (key) out[key] = items.length ? items : [copy].filter(Boolean);
  });
  return out;
}

export function mapRoom(html, row) {
  const $ = cheerio.load(html);
  // Category pages ("Specialty Suites") share the URL scheme but list rooms instead of describing one.
  if (!$('.RoomDetailsList').length) return null;
  const meta = pageMeta($);
  const d = details($);
  const name = clean($('h1').first().text());
  const summary = clean($('.Introduction-text').first().text()) || meta.seoDescription;
  const size = d.size?.[0];
  // The first metric figure: "600 sq.ft. (56 m²)", "100 m2 (1,080 sq.ft.)", a range "38 – 50 m2"
  // (the smallest is kept) or a decimal "65.03 m2" (rounded).
  const sqm = size?.match(/(\d[\d,]*(?:\.\d+)?)(?:\s*[–-]\s*\d[\d,.]*)?\s*m(?:²|2)(?![a-z])/)?.[1];
  const book = $('a[href*="roomOwsCodes"]').first().attr('href');
  return {
    data: prune({
      name,
      kind: row.kind,
      summary,
      size,
      sizeSquareMetres: sqm ? Math.round(Number(sqm.replace(/,/g, ''))) : undefined,
      beds: d.beds,
      occupancy: d.occupancy,
      views: d.views?.join(' '),
      bathroom: d.bathrooms?.join(' '),
      features: d.unique,
      property: propertyRecordPath(row.property),
      bookingUrl: book?.startsWith('https://reservations.fourseasons.com/') ? book : undefined,
    }),
    meta,
    hotelCode: book?.match(/hotelCode=([A-Z0-9]+)/)?.[1],
    imageSource: imageRendition(srcOf($('.Hero source, .Hero img').first())),
  };
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/rooms-map.mjs')) {
  const inv = JSON.parse(fs.readFileSync(`${OUT}/rooms-inventory.json`, 'utf8'));
  const report = { counts: { inventory: inv.rows.length, crawled: 0, mapped: 0, valid: 0 }, failures: [], missingFields: {} };
  const images = [];
  const links = {}; // property record path -> { rooms: [], hotelCode }
  for (const row of inv.rows) {
    const file = `${OUT}/pages${row.recordPath}.html`;
    if (!fs.existsSync(file)) { report.failures.push({ url: row.url, stage: 'crawl', reason: 'not crawled' }); continue; }
    report.counts.crawled += 1;
    let out;
    try { out = mapRoom(fs.readFileSync(file, 'utf8'), row); } catch (err) { report.failures.push({ url: row.url, stage: 'map', reason: err.message }); continue; }
    if (!out) { report.counts.categoryPages = (report.counts.categoryPages || 0) + 1; continue; }
    if (!out.data.name) { report.failures.push({ url: row.url, stage: 'map', reason: 'no room name (page shape differs)' }); continue; }
    report.counts.mapped += 1;
    const slug = row.recordPath.split('/').pop();
    const media = `./media/fs/${row.property}/rooms/${slug}.jpg`;
    if (out.imageSource) {
      images.push({ recordPath: row.recordPath, source: out.imageSource, media });
      out.data.image = { src: media, alt: out.data.name };
    }
    const doc = {
      metadata: prune({
        schemaName: 'room', title: out.data.name, locale: 'en', seoTitle: out.meta.seoTitle, seoDescription: out.meta.seoDescription, tags: [row.property, 'room'],
      }),
      data: out.data,
    };
    const { valid, errors } = validateData({ schema: schemas.room, data: doc });
    const errs = Object.entries(errors || {}).filter(([, v]) => v);
    if (!valid || errs.length) {
      report.failures.push({ url: row.url, recordPath: row.recordPath, stage: 'validate', reason: errs.map(([k, v]) => `${k}: ${[].concat(v).map((e) => e.message || e).join('; ')}`).join(' | ') });
      continue;
    }
    report.counts.valid += 1;
    write(`${OUT}/records${row.recordPath}.json`, doc);
    write(`${OUT}/internal${row.recordPath}.json`, prune({ sourceUrl: row.url, imageSourceUrl: out.imageSource, migratedAt: new Date().toISOString(), owner: 'Unassigned (migrated)' }));
    const prop = out.data.property;
    links[prop] ??= { rooms: [], hotelCode: undefined };
    links[prop].rooms.push(row.recordPath);
    links[prop].hotelCode ??= out.hotelCode;
    for (const k of Object.keys(schemas.room.properties.data.properties)) {
      if (doc.data[k] === undefined) report.missingFields[k] = (report.missingFields[k] || 0) + 1;
    }
  }
  write(`${OUT}/rooms-images.json`, images);
  write(`${OUT}/rooms-links.json`, links);
  write(`${OUT}/rooms-report.json`, report);
  console.table(report.counts);
  console.log('missing fields', report.missingFields);
  console.log('hotel codes', Object.fromEntries(Object.entries(links).map(([p, l]) => [p, `${l.hotelCode} (${l.rooms.length} rooms)`])));
  for (const f of report.failures.slice(0, 20)) console.log(' ', f.stage, f.recordPath || f.url, '-', f.reason.slice(0, 160));
}

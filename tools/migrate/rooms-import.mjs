// Import Rooms & Suites (out/records/rooms, from rooms-map.mjs) and the property hero films
// (out/videos.json, from videos.mjs) into the live site, without overwriting author edits:
//   media    room photos and films -> Media Bus (preview + publish), hashed URLs into media-map.json
//   records  room records + internal metadata (new paths only; --force rewrites them)
//   pages    one room page at its fourseasons.com URL (new paths only; --force rewrites them)
//   site     read-modify-write of what authors own: property records (+rooms, hotelCode,
//            heroVideo), property pages (+ a rooms chapter), records-index, placeholders;
//            plus /preview/room
//   accommodations  one page per hotel at /<slug>/accommodations/ (all its rooms; new paths only)
//            and a "View all rooms" link on the hotel page's rooms chapter (added once)
//   activate preview and publish everything written; --preview-only previews it (for a branch
//            preview before the code that shows it is on main)
//   node tools/migrate/rooms-import.mjs [--steps media,records,pages,site,activate] [--only /rooms/maui] [--force] [--preview-only] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { convertHtmlToJson, convertJsonToHtml } from '@adobe/da-sc-sdk';
import {
  ORG, SITE, readSource, writeSource, activate, pool,
} from './lib/aem.mjs';
import {
  recordPage, previewPage, listingPage, sheet, ROOMS_LINK, accommodationsPath,
} from './lib/page-docs.mjs';
import SITE_COPY from './site-copy.mjs';

const OUT = 'tools/migrate/out';
const AEM_PAGE = `https://main--${SITE}--${ORG}.aem.page`;
const AEM_LIVE = `https://main--${SITE}--${ORG}.aem.live`;
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const steps = (opt('--steps') || 'media,records,pages,site,activate').split(',');
const only = opt('--only');
const force = args.includes('--force');
const dry = args.includes('--dry');
const previewOnly = args.includes('--preview-only');

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const inventory = readJson(`${OUT}/rooms-inventory.json`).rows;
const roomFiles = fs.readdirSync(`${OUT}/records/rooms`).filter((f) => f.endsWith('.json'));
const rooms = new Map(roomFiles.map((f) => [`/rooms/${f.replace(/\.json$/, '')}`, readJson(`${OUT}/records/rooms/${f}`)]));
const links = readJson(`${OUT}/rooms-links.json`); // property record -> { rooms[], hotelCode }
const films = fs.existsSync(`${OUT}/videos.json`) ? readJson(`${OUT}/videos.json`) : [];
const mediaMapFile = `${OUT}/media-map.json`;
const mediaMap = fs.existsSync(mediaMapFile) ? readJson(mediaMapFile) : {};
const pageOf = (p) => inventory.find((r) => r.recordPath === p)?.pagePath;
const inScope = (p) => !only || p.startsWith(only);
const written = [];
const failures = [];
const fail = (p, stage, reason) => failures.push({ path: p, stage, reason });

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

// Only new paths are written unless --force: an author may have edited what is already there.
const exists = async (docPath) => !force && (await readSource(docPath)) !== null;

// ---------- media ----------
const mediaKey = (src) => (src?.startsWith('./media/') ? src.slice(1) : null);
async function resolveMedia(key) {
  const res = await fetch(`${AEM_PAGE}${key}`, { method: 'HEAD', redirect: 'manual' });
  const loc = res.headers.get('location');
  return loc ? new URL(loc, AEM_PAGE).pathname : null;
}

async function upload(key, type) {
  if (mediaMap[key]) return;
  if (!(await put(key, fs.readFileSync(`${OUT}${key}`), type)) || dry) return;
  const pre = await activate('preview', key);
  if (pre.status !== 200) { fail(key, 'media preview', `${pre.status} ${pre.error || ''}`); return; }
  await activate('live', key);
  mediaMap[key] = await resolveMedia(key);
  if (!mediaMap[key]) fail(key, 'media resolve', 'no hashed URL after preview');
}

async function stepMedia() {
  const photos = [...rooms].filter(([p, r]) => inScope(p) && fs.existsSync(`${OUT}${mediaKey(r.data.image?.src)}`))
    .map(([, r]) => mediaKey(r.data.image.src));
  await pool(photos, 4, (key) => upload(key, 'image/jpeg'));
  for (const film of films) await upload(mediaKey(film.media), 'video/mp4');
  if (!dry) fs.writeFileSync(mediaMapFile, JSON.stringify(mediaMap, null, 1));
  console.log(`media: ${photos.length} photos, ${films.length} films`);
}

const pageImage = (rec) => {
  const hashed = mediaMap[mediaKey(rec?.data?.image?.src)];
  return hashed ? `${AEM_PAGE}${hashed}` : null;
};

// ---------- records ----------
// A record image that was not downloaded is left off: the film shows the property's instead.
const withImage = (rec) => (mediaMap[mediaKey(rec.data.image?.src)] ? rec : { ...rec, data: { ...rec.data, image: undefined } });

async function stepRecords() {
  const todo = [...rooms.keys()].filter(inScope);
  await pool(todo, 4, async (p) => {
    if (await exists(`${p}.json`)) return;
    await put(`${p}.json`, JSON.stringify(withImage(rooms.get(p))), 'application/json', `${p}.json`);
    const internal = `${OUT}/internal${p}.json`;
    if (!fs.existsSync(internal)) return;
    const { html, error } = convertJsonToHtml({ json: { metadata: { schemaName: 'room' }, data: readJson(internal) } });
    if (error) fail(p, 'internal metadata', error);
    else await put(`/.metadata${p}.html`, html, 'text/html');
  });
  console.log(`records: ${todo.length}`);
}

// ---------- pages ----------
async function stepPages() {
  const todo = [...rooms.keys()].filter((p) => inScope(p) && pageOf(p));
  await pool(todo, 4, async (p) => {
    const page = pageOf(p);
    const doc = `${page}index.html`;
    if (await exists(doc)) return;
    const record = withImage(rooms.get(p));
    // A room without its own photo opens on its hotel's.
    const image = pageImage(record) || pageImage(JSON.parse(await readSource(`${record.data.property}.json`) || '{}'));
    await put(doc, recordPage({ schema: 'room', recordPath: p, record, image }), 'text/html', page);
  });
  console.log(`pages: ${todo.length}`);
}

// ---------- site: read-modify-write ----------
const ROOMS_CHAPTER = '<div class="chapter"><div><div>source</div><div>rooms</div></div><div><div>limit</div><div>6</div></div></div>';

async function updateProperty(propPath, { rooms: list, hotelCode }) {
  const live = JSON.parse(await readSource(`${propPath}.json`));
  const film = films.find((f) => `/properties/${f.property}` === propPath);
  const hashed = film && mediaMap[mediaKey(film.media)];
  const data = {
    ...live.data,
    rooms: list.filter((p) => rooms.has(p)),
    ...(hotelCode && { hotelCode }),
    ...(hashed && { heroVideo: `${AEM_LIVE}${hashed}` }),
  };
  await put(`${propPath}.json`, JSON.stringify({ ...live, data }), 'application/json', `${propPath}.json`);
  if (hashed) {
    // Internal metadata keeps every authored field; only the film's source URL is added.
    const metaPath = `/.metadata${propPath}.html`;
    const meta = convertHtmlToJson({ html: (await readSource(metaPath)) || '<body><main></main></body>' }).json?.data || {};
    if (meta.videoSourceUrl !== film.source) {
      const { html, error } = convertJsonToHtml({ json: { metadata: { schemaName: 'property' }, data: { ...meta, videoSourceUrl: film.source } } });
      if (error) fail(metaPath, 'internal metadata', error);
      else await put(metaPath, html, 'text/html');
    }
  }
  const slug = data.slug || propPath.split('/').pop();
  const doc = `/${slug}/index.html`;
  const page = await readSource(doc);
  if (!page) { fail(doc, 'property page', 'missing'); return; }
  if (/<div>\s*rooms\s*<\/div>/.test(page)) return;
  const at = page.indexOf('<div class="chapter">');
  if (at < 0) { fail(doc, 'property page', 'no chapter to insert rooms before'); return; }
  await put(doc, page.slice(0, at) + ROOMS_CHAPTER + page.slice(at), 'text/html', `/${slug}/`);
}

async function stepSite() {
  const props = Object.entries(links).filter(([p, l]) => inScope(p) || l.rooms.some(inScope));
  for (const [p, l] of props) await updateProperty(p, l);

  // records-index: add the room rows that are not there yet.
  const index = JSON.parse(await readSource('/records-index.json'));
  const have = new Set(index.data.map((r) => r.path));
  const cityOf = (prop) => index.data.find((r) => r.path === prop)?.city || '';
  const add = [...rooms].filter(([p]) => !have.has(p) && pageOf(p)).map(([p, r]) => ({
    path: p, page: pageOf(p), schema: 'room', title: r.data.name, property: r.data.property, category: r.data.kind || '', city: cityOf(r.data.property),
  }));
  if (add.length) await put('/records-index.json', sheet([...index.data, ...add]), 'application/json', '/records-index.json');

  // placeholders: add the keys that are missing; authored texts stay.
  const ph = JSON.parse(await readSource('/placeholders.json'));
  const keys = new Set(ph.data.map((r) => r.Key));
  const newRows = Object.entries(SITE_COPY.labels).filter(([k]) => !keys.has(k)).map(([Key, Text]) => ({ Key, Text }));
  if (newRows.length) await put('/placeholders.json', sheet([...ph.data, ...newRows]), 'application/json', '/placeholders.json');

  if (!(await exists('/preview/room.html'))) await put('/preview/room.html', previewPage('room'), 'text/html', '/preview/room');
  console.log(`site: ${props.length} properties, ${add.length} index rows, ${newRows.length} labels (${newRows.map((r) => r.Key).join(', ')})`);
}

// ---------- accommodations: every room of a hotel, linked from its six ----------
const ROOMS_ROW = /(<div class="chapter">\s*<div>\s*<div>source<\/div>\s*<div>rooms<\/div>\s*<\/div>)/;

async function stepAccommodations() {
  const props = Object.entries(links).filter(([p, l]) => inScope(p) || l.rooms.some(inScope)).map(([p]) => p);
  for (const propPath of props) {
    const prop = JSON.parse(await readSource(`${propPath}.json`)).data;
    const slug = prop.slug || propPath.split('/').pop();
    const page = accommodationsPath(slug);
    const home = await readSource(`/${slug}/index.html`);
    if (!(await exists(`${page}index.html`))) {
      // The hotel page's own film picture, so the LCP image is one the CDN already holds.
      const image = home?.match(/<img src="([^"]+)"/)?.[1] || null;
      await put(`${page}index.html`, listingPage({
        title: SITE_COPY.labels.rooms, image, alt: prop.image?.alt || '', seoTitle: `${SITE_COPY.labels.rooms} | ${prop.name}`,
        chapters: [{ title: prop.name, record: propPath, source: 'rooms' }],
      }), 'text/html', page);
    }
    const m = home?.match(ROOMS_ROW);
    if (!m) { fail(`/${slug}/`, 'accommodations link', 'no rooms chapter'); continue; }
    const rest = home.slice(m.index + m[0].length);
    const chapterEnd = rest.search(/<div class="chapter">|<\/main>/);
    if (/<div>\s*link\s*<\/div>/.test(rest.slice(0, chapterEnd))) continue;
    const row = `<div><div>link</div><div><a href="${page}">${ROOMS_LINK}</a></div></div>`;
    // After the limit row when there is one, else right after the source row.
    const limit = rest.match(/^\s*<div>\s*<div>limit<\/div>\s*<div>\d+<\/div>\s*<\/div>/);
    const at = m.index + m[0].length + (limit ? limit[0].length : 0);
    await put(`/${slug}/index.html`, home.slice(0, at) + row + home.slice(at), 'text/html', `/${slug}/`);
  }
  console.log(`accommodations: ${props.length} hotels`);
}

// ---------- activate ----------
async function stepActivate() {
  for (const action of previewOnly ? ['preview'] : ['preview', 'live']) {
    const res = await pool(written, 4, (p) => activate(action, p));
    const bad = res.filter((r) => r.status !== 200);
    bad.forEach((r) => fail(r.path, action, `${r.status} ${r.error || ''}`));
    console.log(`${action}: ${res.length - bad.length}/${res.length} OK`);
  }
}

const STEPS = {
  media: stepMedia, records: stepRecords, pages: stepPages, site: stepSite, accommodations: stepAccommodations, activate: stepActivate,
};
for (const s of steps) {
  if (s === 'activate' && dry) continue;
  await STEPS[s]();
}
fs.writeFileSync(`${OUT}/rooms-import-report.json`, JSON.stringify({
  at: new Date().toISOString(), steps, only, force, dry, previewOnly, written, failures,
}, null, 1));
console.log(`written ${written.length}, failures ${failures.length}`);
failures.slice(0, 20).forEach((f) => console.log(' ', f.stage, f.path, '-', f.reason));

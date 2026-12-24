// Import the mapped records into the site (Helix 6 Source Bus), with their media, internal metadata,
// one page per record at its original fourseasons.com URL, the home page, the record-addressed
// preview pages, nav, footer, placeholders and the record index. Then preview and publish.
//   node tools/migrate/import.mjs [--steps media,records,pages,site,activate] [--only <path-prefix>] [--dry]
// --dry writes the documents to out/import/ and posts nothing.
import fs from 'node:fs';
import path from 'node:path';
import { convertJsonToHtml } from '@adobe/da-sc-sdk';
import {
  ORG, SITE, writeSource, activate, pool,
} from './lib/aem.mjs';
import {
  recordPage, previewPage, homePage, navDoc, footerDoc, sheet,
} from './lib/page-docs.mjs';
import SITE_COPY from './site-copy.mjs';

const OUT = 'tools/migrate/out';
const AEM_PAGE = `https://main--${SITE}--${ORG}.aem.page`;
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const steps = (opt('--steps') || 'media,records,pages,site,activate').split(',');
const only = opt('--only');
const dry = args.includes('--dry');
const SCHEMA_OF = {
  properties: 'property', experiences: 'experience', restaurants: 'restaurant', offers: 'offer', campaigns: 'campaign',
};
const HOME_RECORD = '/campaigns/global-wellness-journey';

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true })
  .filter((f) => f.endsWith('.json')).map((f) => f.replaceAll('\\', '/')) : []);

// ---------- inputs ----------
const records = new Map(walk(`${OUT}/records`).map((f) => [`/${f.replace(/\.json$/, '')}`, readJson(`${OUT}/records/${f}`)]));
const inventory = readJson(`${OUT}/inventory.json`).rows;
const images = readJson(`${OUT}/images.json`);
const mediaMapFile = `${OUT}/media-map.json`;
const mediaMap = fs.existsSync(mediaMapFile) ? readJson(mediaMapFile) : {};
const written = []; // web paths to preview and publish
const failures = [];

async function put(docPath, body, type, webPath) {
  if (dry) {
    const f = `${OUT}/import${docPath}`;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
  } else {
    try { await writeSource(docPath, body, type); } catch (e) { failures.push({ path: docPath, stage: 'write', reason: e.message }); return; }
  }
  if (webPath) written.push(webPath);
}

// ---------- pages: where each record lives on the site ----------
const slugOf = (recordPath) => records.get(records.get(recordPath)?.data?.property)?.data?.slug;
function pageOf(recordPath) {
  if (recordPath === HOME_RECORD) return '/';
  const row = inventory.find((r) => r.recordPath === recordPath);
  if (row) return row.pagePath;
  // Curated demo records (not on fourseasons.com) get a page in the same URL scheme.
  const rec = records.get(recordPath);
  const [, type, name] = recordPath.split('/');
  const prop = slugOf(recordPath);
  const short = prop ? name.replace(/^[a-z]+-/, '') : name;
  if (type === 'experiences' && prop) return `/${prop}/experiences/${rec.data.category}/${short}/`;
  if (type === 'offers') return prop ? `/${prop}/offers/${short}/` : `/offers/${name}/`;
  return null;
}
const pages = new Map([...records.keys()].filter((p) => !p.startsWith('/fr/')).map((p) => [p, pageOf(p)]));
const inScope = (p) => !only || p.startsWith(only) || (pages.get(p) || '').startsWith(only);

// ---------- media ----------
const mediaKey = (src) => (src?.startsWith('./media/') ? src.slice(1) : null);

/** The hashed media URL a stable /media/... path redirects to, once previewed. */
async function resolveMedia(key) {
  const res = await fetch(`${AEM_PAGE}${key}`, { method: 'HEAD', redirect: 'manual' });
  const loc = res.headers.get('location');
  return loc ? new URL(loc, AEM_PAGE).pathname : null;
}

async function stepMedia() {
  const todo = images.filter((img) => inScope(img.recordPath) && fs.existsSync(`${OUT}${mediaKey(img.media)}`));
  console.log(`media: ${todo.length} of ${images.length} downloaded`);
  await pool(todo, 4, async (img) => {
    const key = mediaKey(img.media);
    if (mediaMap[key]) return;
    await put(key, fs.readFileSync(`${OUT}${key}`), 'image/jpeg');
    if (dry) return;
    const pre = await activate('preview', key);
    if (pre.status !== 200) { failures.push({ path: key, stage: 'media preview', reason: `${pre.status} ${pre.error || ''}` }); return; }
    await activate('live', key);
    mediaMap[key] = await resolveMedia(key);
  });
  // The hero records' images were seeded earlier; resolve their hashed URLs too.
  for (const rec of records.values()) {
    const key = mediaKey(rec.data?.image?.src);
    if (key && !mediaMap[key]) mediaMap[key] = await resolveMedia(key);
  }
  if (!dry) fs.writeFileSync(mediaMapFile, JSON.stringify(mediaMap, null, 1));
}

const pageImage = (rec) => {
  const hashed = mediaMap[mediaKey(rec?.data?.image?.src)];
  return hashed ? `${AEM_PAGE}${hashed}` : null;
};

// ---------- records and internal metadata ----------
async function stepRecords() {
  const todo = [...records.keys()].filter((p) => !p.startsWith('/fr/') && inScope(p));
  await pool(todo, 4, async (p) => {
    await put(`${p}.json`, JSON.stringify(records.get(p)), 'application/json', `${p}.json`);
    const internal = `${OUT}/internal${p}.json`;
    if (!fs.existsSync(internal)) return;
    const schemaName = SCHEMA_OF[p.split('/')[1]];
    const { html, error } = convertJsonToHtml({ json: { metadata: { schemaName }, data: readJson(internal) } });
    if (error) { failures.push({ path: p, stage: 'internal metadata', reason: error }); return; }
    await put(`/.metadata${p}.html`, html, 'text/html'); // never previewed: internal only
  });
  console.log(`records: ${todo.length}`);
}

// ---------- pages ----------
const docPathOf = (webPath) => (webPath.endsWith('/') ? `${webPath}index.html` : `${webPath}.html`);

async function stepPages() {
  const todo = [...pages].filter(([p, page]) => page && page !== '/' && inScope(p));
  await pool(todo, 4, async ([p, page]) => {
    const record = records.get(p);
    if (!pageImage(record)) failures.push({ path: page, stage: 'page', reason: 'no uploaded image: film has no LCP picture' });
    const html = recordPage({ schema: SCHEMA_OF[p.split('/')[1]], recordPath: p, record, image: pageImage(record) });
    await put(docPathOf(page), html, 'text/html', page);
  });
  console.log(`pages: ${todo.length}`);
}

// ---------- home, preview pages, nav, footer, placeholders, record index ----------
function indexRows() {
  return [...pages].map(([p, page]) => {
    const r = records.get(p);
    const d = r.data || {};
    const schema = r.metadata?.schemaName;
    const prop = schema === 'property' ? d : records.get(d.property)?.data;
    return {
      path: p, page: page || '', schema, title: r.metadata?.title || d.name || d.title || d.headline || '',
      property: d.property || '', category: d.category || '', city: prop?.city || '',
    };
  });
}

async function stepSite() {
  const campaign = records.get(HOME_RECORD);
  const properties = [...records.keys()].filter((p) => p.startsWith('/properties/'));
  await put('/index.html', homePage({
    campaignPath: HOME_RECORD, campaign, image: pageImage(campaign), home: SITE_COPY.home, properties,
  }), 'text/html', '/');
  for (const schema of Object.values(SCHEMA_OF)) await put(`/preview/${schema}.html`, previewPage(schema), 'text/html', `/preview/${schema}`);
  const hotels = properties.filter((p) => pages.get(p)).map((p) => [records.get(p).data.name, pages.get(p)]);
  await put('/nav.html', navDoc(SITE_COPY.nav, hotels), 'text/html', '/nav');
  await put('/footer.html', footerDoc(SITE_COPY.footer), 'text/html', '/footer');
  await put('/placeholders.json', sheet(Object.entries(SITE_COPY.labels).map(([Key, Text]) => ({ Key, Text }))), 'application/json', '/placeholders.json');
  await put('/records-index.json', sheet(indexRows()), 'application/json', '/records-index.json');
  console.log('site: home, 5 preview pages, nav, footer, placeholders, records-index');
}

// ---------- activate ----------
async function stepActivate() {
  for (const action of ['preview', 'live']) {
    const res = await pool(written, 4, (p) => activate(action, p));
    const bad = res.filter((r) => r.status !== 200);
    bad.forEach((r) => failures.push({ path: r.path, stage: action, reason: `${r.status} ${r.error || ''}` }));
    console.log(`${action}: ${res.length - bad.length}/${res.length} OK`);
  }
}

const STEPS = {
  media: stepMedia, records: stepRecords, pages: stepPages, site: stepSite, activate: stepActivate,
};
for (const s of steps) {
  if (s === 'activate' && dry) continue;
  await STEPS[s]();
}
const log = { at: new Date().toISOString(), steps, only, dry, written: written.length, failures };
fs.writeFileSync(`${OUT}/import-report.json`, JSON.stringify(log, null, 1));
console.log(`written ${written.length}, failures ${failures.length}`);
failures.slice(0, 20).forEach((f) => console.log(' ', f.stage, f.path, '-', f.reason));

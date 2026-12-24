// The site's own navigation: /nav links to pages on this site (Destinations over every hotel,
// Offers, Dining), and the two listing pages it points to. Authored content is kept:
//   /nav               rewritten only while its links still go to fourseasons.com (as imported)
//   /dining/, /offers/ written only when missing (--force rewrites them)
//   /placeholders.json missing labels added
// Then preview and publish what was written.
//   node tools/migrate/site-nav.mjs [--force] [--preview-only] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import {
  ORG, SITE, readSource, writeSource, activate, pool,
} from './lib/aem.mjs';
import { navDoc, listingPage, sheet } from './lib/page-docs.mjs';
import SITE_COPY from './site-copy.mjs';

const OUT = 'tools/migrate/out';
const AEM_PAGE = `https://main--${SITE}--${ORG}.aem.page`;
const args = process.argv.slice(2);
const force = args.includes('--force');
const dry = args.includes('--dry');
const written = [];

async function put(docPath, body, type, webPath) {
  if (dry) {
    const f = `${OUT}/import${docPath}`;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
  } else await writeSource(docPath, body, type);
  written.push(webPath);
}

/** The aem.page URL of a record's image, for a listing page's film. */
async function filmImage(recordPath) {
  const rec = JSON.parse(await readSource(`${recordPath}.json`));
  const src = rec.data.image?.src?.replace(/^\./, '');
  const res = await fetch(`${AEM_PAGE}${src}`, { method: 'HEAD', redirect: 'manual' });
  const loc = res.headers.get('location');
  return { image: loc ? new URL(loc, AEM_PAGE).href : null, alt: rec.data.image?.alt || '' };
}

const index = JSON.parse(await readSource('/records-index.json')).data;
// By place, not by brand prefix: Bora Bora, George V Paris, Hualalai, …
const place = (t) => t.replace(/^Four Seasons (?:Hotel|Resort)s?\s*/, '');
const hotels = index.filter((r) => r.schema === 'property' && r.page)
  .sort((x, y) => place(x.title).localeCompare(place(y.title)));
const l = SITE_COPY.labels;

// /nav
const nav = await readSource('/nav.html');
if (force || !nav || nav.includes('https://www.fourseasons.com/find_a_hotel_or_resort/')) {
  await put('/nav.html', navDoc(SITE_COPY.nav, hotels.map((r) => [r.title, r.page])), 'text/html', '/nav');
} else console.log('nav: authored, left as is');

// listing pages: one chapter per hotel with that list; the offers page adds the portfolio offers
const pages = [
  {
    page: '/dining/', title: l.restaurants, film: '/restaurants/maui-ferraros', source: 'restaurants',
  },
  {
    page: '/offers/', title: l.offers, film: '/offers/maui-wellness', source: 'offers',
    extra: { title: l.brand, items: index.filter((r) => r.schema === 'offer' && !r.property).map((r) => r.path) },
  },
];
for (const p of pages) {
  if (!force && (await readSource(`${p.page}index.html`))) { console.log(`${p.page}: exists, left as is`); continue; }
  const chapters = [
    ...(p.extra?.items.length ? [p.extra] : []),
    ...hotels.map((r) => ({ title: r.title, record: r.path, source: p.source })),
  ];
  const html = listingPage({
    ...(await filmImage(p.film)), title: p.title, seoTitle: `${p.title} | ${l.brand}`, chapters,
  });
  await put(`${p.page}index.html`, html, 'text/html', p.page);
}

// placeholders: add missing keys only
const ph = JSON.parse(await readSource('/placeholders.json'));
const keys = new Set(ph.data.map((r) => r.Key));
const add = Object.entries(l).filter(([k]) => !keys.has(k)).map(([Key, Text]) => ({ Key, Text }));
if (add.length) await put('/placeholders.json', sheet([...ph.data, ...add]), 'application/json', '/placeholders.json');

console.log(`written: ${written.join(', ') || 'nothing'}; labels added: ${add.map((r) => r.Key).join(', ') || 'none'}`);
if (!dry) {
  for (const action of args.includes('--preview-only') ? ['preview'] : ['preview', 'live']) {
    const res = await pool(written, 4, (p) => activate(action, p));
    console.log(action, res.map((r) => `${r.path} ${r.status}`).join(', '));
  }
}

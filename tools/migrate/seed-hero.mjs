// Copy the curated hero records (EN + FR) and their images from aemxsc/sc-studio-h6 (read only there)
// to the new site. Images get their C2PA manifest stripped for display.
// Usage: node tools/migrate/seed-hero.mjs
import { readSource, writeSource } from './lib/aem.mjs';
import { stripC2pa } from './lib/c2pa.mjs';

const FROM = 'sc-studio-h6';
const FOLDERS = ['properties', 'experiences', 'offers', 'campaigns'];

async function list(path) {
  const body = await readSource(`${path}/`, { site: FROM });
  return body ? JSON.parse(body) : [];
}

const records = [];
for (const prefix of ['', '/fr']) {
  for (const folder of FOLDERS) {
    for (const item of await list(`${prefix}/${folder}`)) {
      if (item.name.endsWith('.json')) records.push(`${prefix}/${folder}/${item.name}`);
    }
  }
}

const images = new Set();
for (const path of records) {
  const body = await readSource(path, { site: FROM });
  const src = JSON.parse(body).data?.image?.src;
  if (src?.startsWith('./media/')) images.add(src.slice(1));
  await writeSource(path, body, 'application/json');
  console.log('record', path);
}
for (const path of images) {
  const buf = await readSource(path, { site: FROM, as: 'buffer' });
  if (!buf) { console.log('MISSING image', path); continue; }
  const { buf: out, stripped } = stripC2pa(buf);
  await writeSource(path, out, 'image/jpeg');
  console.log('image', path, out.length, stripped ? `c2pa -${stripped}` : '');
}
console.log(`${records.length} records, ${images.size} images`);

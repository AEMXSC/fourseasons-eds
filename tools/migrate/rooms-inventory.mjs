// Build tools/migrate/out/rooms-inventory.json: one row per room or suite page in the property
// sitemaps (/<property>/accommodations/<group>/<room>/). Accessible variants of a room and the
// overview pages (club floor, extended stays) are left out.
// Usage: node tools/migrate/rooms-inventory.mjs
import fs from 'node:fs';
// The same ten properties as inventory.mjs (not imported: its run-as-script check matches this file's name too).
const PROPERTIES = ['maui', 'oahu', 'lanai', 'hualalai', 'borabora', 'paris', 'newyork', 'tokyo', 'otemachi', 'kyoto'];

const RAW = 'tools/migrate/out/raw';
const slugOf = (s) => s.toLowerCase().replace(/_/g, '-').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
const locsOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

/** room | suite | villa | bungalow, from the sitemap group ("specialty_overwater_bungalows"). */
export function kindOf(group) {
  if (/bungalow/.test(group)) return 'bungalow';
  if (/villa/.test(group)) return 'villa';
  if (/suite/.test(group)) return 'suite';
  return 'room';
}

export function buildRoomsInventory() {
  const rows = [];
  const counts = {};
  for (const prop of PROPERTIES) {
    const locs = locsOf(`${RAW}/www.fourseasons.com_en_${prop}_sitemap.xml`);
    const found = locs.map((url) => {
      const m = new URL(url).pathname.match(new RegExp(`^/${prop}/accommodations/([^/]+)/([^/]+)/$`));
      return m && { url, property: prop, group: m[1], slug: slugOf(m[2]) };
    }).filter(Boolean);
    const kept = found.filter((r) => !/accessib/.test(r.slug));
    counts[prop] = { found: found.length, kept: kept.length };
    for (const r of kept) {
      rows.push({
        url: r.url, property: prop, type: 'room', kind: kindOf(r.group), group: r.group,
        recordPath: `/rooms/${prop}-${r.slug}`, pagePath: new URL(r.url).pathname, status: 'pending',
      });
    }
  }
  return { rows, counts };
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/rooms-inventory.mjs')) {
  const { rows, counts } = buildRoomsInventory();
  const dupes = rows.filter((r, i) => rows.findIndex((x) => x.recordPath === r.recordPath) !== i);
  if (dupes.length) throw new Error(`record path collisions: ${dupes.map((d) => d.recordPath).join(', ')}`);
  fs.writeFileSync('tools/migrate/out/rooms-inventory.json', `${JSON.stringify({ generatedAt: new Date().toISOString(), counts, rows }, null, 1)}\n`);
  console.table(counts);
  console.log('rooms', rows.length, rows.reduce((a, r) => ({ ...a, [r.kind]: (a[r.kind] || 0) + 1 }), {}));
}

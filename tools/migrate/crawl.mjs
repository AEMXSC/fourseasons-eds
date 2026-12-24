// Crawl the inventory through stardust's paced live browser. Resumable: a cached page is skipped.
//   property / restaurant / offer  -> server HTML  out/pages/<recordPath>.html
//   experience                     -> product feed out/pages/<recordPath>.json (the page renders from it)
//   room                           -> server HTML  out/pages/<recordPath>.html
// Usage: node tools/migrate/crawl.mjs [--only <type>] [--limit N] [--inventory <file>]
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';

const PACE_MS = Number(process.env.STARDUST_LIVE_PACE_MS || 10000);
const OUT = 'tools/migrate/out/pages';
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const limit = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;

const invFile = args.includes('--inventory') ? args[args.indexOf('--inventory') + 1] : 'tools/migrate/out/inventory.json';
const inv = JSON.parse(fs.readFileSync(invFile, 'utf8'));
const fileOf = (r) => `${OUT}${r.recordPath}.${r.type === 'experience' ? 'json' : 'html'}`;
const sleep = (ms) => new Promise((res) => { setTimeout(res, ms); });
const log = fs.createWriteStream('tools/migrate/out/crawl-log.jsonl', { flags: 'a' });
const record = (entry) => log.write(`${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);

// Property homes first: their HTML carries the owsCode the experience feed needs.
const order = {
  property: 0, restaurant: 1, offer: 2, room: 2, experience: 3,
};
const queue = inv.rows
  .filter((r) => !only || r.type === only || (only === 'experience' && r.type === 'property'))
  .sort((a, b) => order[a.type] - order[b.type]);

const owsCodes = {};
const owsOf = (prop) => {
  if (owsCodes[prop]) return owsCodes[prop];
  const f = `${OUT}/properties/${prop}.html`;
  const m = fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/owsCode\s*=\s*"([A-Z0-9]+)"/);
  owsCodes[prop] = m ? m[1] : null;
  return owsCodes[prop];
};

const feedUrl = (r, ows) => {
  const tail = new URL(r.url).pathname.split('/').filter(Boolean).slice(-2).join('/');
  const productId = `/content/fshr/collections/en/properties/${r.property}/products/experiences/${tail}`;
  return `/alt/apps/fshr/feeds/product/availability?language=en&owsCode=${ows}&currencyCode=USD&sourceName=Web+-+Shopping&version=4&productId=${encodeURIComponent(productId)}`;
};

const browser = await openBrowser({ mode: 'chrome' });
let done = 0; let failed = 0; let skipped = 0;
try {
  const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: queue[0]?.url });
  const page = await context.newPage();
  let onSite = false;
  for (const r of queue) {
    if (done >= limit) break;
    const file = fileOf(r);
    if (fs.existsSync(file)) { skipped += 1; continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      if (r.type === 'experience') {
        const ows = owsOf(r.property);
        if (!ows) throw new Error(`no owsCode for ${r.property}`);
        if (!onSite) { await gotoLive(page, `https://www.fourseasons.com/${r.property}/`); onSite = true; }
        await sleep(PACE_MS);
        const res = await page.evaluate(async (u) => { const x = await fetch(u); return { s: x.status, t: await x.text() }; }, feedUrl(r, ows));
        const json = res.s === 200 ? JSON.parse(res.t) : null;
        const products = (json?.categories || []).flatMap((c) => c.products || []);
        if (!products.length) throw new Error(`feed ${res.s} with no product`);
        fs.writeFileSync(file, res.t);
        record({ url: r.url, type: r.type, status: res.s });
      } else {
        const res = await gotoLive(page, r.url);
        onSite = true;
        const finalUrl = page.url();
        if (res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
        fs.writeFileSync(file, await res.text());
        record({ url: r.url, type: r.type, status: res.status(), finalUrl: finalUrl !== r.url ? finalUrl : undefined });
      }
      done += 1;
      if (done % 10 === 0) console.log(`${done} fetched, ${failed} failed, ${skipped} cached`);
    } catch (err) {
      failed += 1;
      record({ url: r.url, type: r.type, error: err.message.split('\n')[0] });
      console.log('FAIL', r.url, err.message.split('\n')[0]);
    }
  }
} finally {
  await browser.close();
  log.end();
}
console.log(`done: ${done} fetched, ${failed} failed, ${skipped} cached`);

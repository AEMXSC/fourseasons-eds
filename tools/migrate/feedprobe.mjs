// Call the source product feed from inside a live page (same origin; plain fetches are refused).
import fs from 'node:fs';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';
const [pageUrl, ...feedUrls] = process.argv.slice(2);
const browser = await openBrowser({ mode: 'chrome' });
try {
  const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: pageUrl });
  const page = await context.newPage();
  await gotoLive(page, pageUrl);
  fs.mkdirSync('tools/migrate/out/feed', { recursive: true });
  for (const f of feedUrls) {
    const r = await page.evaluate(async (u) => { const x = await fetch(u); return { s: x.status, t: await x.text() }; }, f);
    const name = f.replace(/^.*productId=/, '').replace(/&.*$/, '').replace(/%2F/gi, '/').replace(/^\/content\/fshr\/collections\/en\/properties\//, '').replace(/[^a-z0-9-]+/gi, '_');
    fs.writeFileSync(`tools/migrate/out/feed/${name}.json`, r.t);
    let n = '?'; try { const j = JSON.parse(r.t); n = (j.categories || []).reduce((a, c) => a + (c.products || []).length, 0); } catch {}
    console.log(r.s, r.t.length, 'products:', n, name);
    await new Promise((res) => setTimeout(res, 10000));
  }
} finally { await browser.close(); }

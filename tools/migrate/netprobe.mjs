// List the JSON requests a page makes (to find the data API behind client-rendered page types).
import fs from 'node:fs';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';
const url = process.argv[2];
const browser = await openBrowser({ mode: 'chrome' });
try {
  const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: url });
  const page = await context.newPage();
  const hits = [];
  page.on('response', async (r) => {
    const ct = r.headers()['content-type'] || '';
    if (!ct.includes('json') || !/fourseasons\.com/.test(r.url())) return;
    let body = ''; try { body = await r.text(); } catch {}
    hits.push({ url: r.url(), method: r.request().method(), status: r.status(), len: body.length, post: r.request().postData()?.slice(0, 300), body });
  });
  await gotoLive(page, url);
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  fs.mkdirSync('tools/migrate/out/net', { recursive: true });
  fs.writeFileSync('tools/migrate/out/net/' + url.replace(/^https?:\/\//, '').replace(/[^a-z0-9.-]+/gi, '_') + '.json', JSON.stringify(hits, null, 1));
  for (const h of hits) console.log(h.status, h.method, h.len, h.url.slice(0, 200), h.post ? 'POST:' + h.post.slice(0, 150) : '');
} finally { await browser.close(); }

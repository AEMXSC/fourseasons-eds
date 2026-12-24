// Fetch fourseasons.com pages through stardust's paced live browser (the site 403s plain fetches).
// Usage: node tools/migrate/fetch.mjs [--rendered] <url...>
// --rendered saves the DOM after scripts run (some page types render client-side).
import fs from 'node:fs';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';

const args = process.argv.slice(2);
const rendered = args.includes('--rendered');
const urls = args.filter((a) => !a.startsWith('--'));
const outDir = rendered ? 'tools/migrate/out/rendered' : 'tools/migrate/out/raw';
fs.mkdirSync(outDir, { recursive: true });

const browser = await openBrowser({ mode: 'chrome' });
try {
  const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: urls[0] });
  const page = await context.newPage();
  for (const url of urls) {
    const name = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9.-]+/gi, '_');
    try {
      const res = await gotoLive(page, url);
      if (rendered) await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      const body = rendered ? await page.content() : await res.text();
      fs.writeFileSync(`${outDir}/${name}`, body);
      console.log(res.status(), url, '->', name);
    } catch (err) {
      console.log('ERR', url, err.message.split('\n')[0]);
    }
  }
} finally {
  await browser.close();
}

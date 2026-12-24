// Fetch one or more URLs from fourseasons.com through the stardust live browser; print status and head of body.
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';
const urls = process.argv.slice(2);
const browser = await openBrowser({ mode: 'chrome' });
const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: urls[0] });
const page = await context.newPage();
for (const url of urls) {
  const res = await gotoLive(page, url);
  const body = await res.text();
  console.log(`== ${url} ${res.status()} ${res.headers()['content-type']} ${body.length}B`);
  console.log(body.slice(0, 1500));
}
await browser.close();

// Download each record's image (out/images.json) through the paced live browser, strip any C2PA
// manifest (JPEG APP11 / JUMBF segments), and save it to out/media/<property>/<slug>.jpg.
// Resumable. Usage: node tools/migrate/images.mjs [--list out/rooms-images.json]
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';
import { stripC2pa } from './lib/c2pa.mjs';

const PACE_MS = Number(process.env.STARDUST_LIVE_PACE_MS || 10000);
const OUT = 'tools/migrate/out';
const sleep = (ms) => new Promise((res) => { setTimeout(res, ms); });

const args = process.argv.slice(2);
const listFile = args.includes('--list') ? `${OUT}/${args[args.indexOf('--list') + 1].replace(/^out\//, '')}` : `${OUT}/images.json`;
const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const fileOf = (img) => `${OUT}/${img.media.replace(/^\.\//, '')}`;
const todo = list.filter((img) => !fs.existsSync(fileOf(img)));
console.log(`${list.length} images, ${todo.length} to fetch`);
if (todo.length) {
  const browser = await openBrowser({ mode: 'chrome' });
  const results = [];
  try {
    const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: 'https://www.fourseasons.com/' });
    const page = await context.newPage();
    await gotoLive(page, 'https://www.fourseasons.com/maui/');
    for (const img of todo) {
      await sleep(PACE_MS);
      try {
        const res = await page.evaluate(async (u) => {
          const r = await fetch(u);
          const b = new Uint8Array(await r.arrayBuffer());
          let s = ''; for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
          return { status: r.status, type: r.headers.get('content-type'), b64: btoa(s) };
        }, img.source);
        if (res.status !== 200 || !/image\/jpe?g/.test(res.type || '')) throw new Error(`HTTP ${res.status} ${res.type}`);
        const { buf, stripped } = stripC2pa(Buffer.from(res.b64, 'base64'));
        fs.mkdirSync(path.dirname(fileOf(img)), { recursive: true });
        fs.writeFileSync(fileOf(img), buf);
        results.push({ ...img, bytes: buf.length, c2paStripped: stripped });
        console.log('ok', img.media, buf.length, stripped ? `c2pa -${stripped}` : '');
      } catch (err) {
        results.push({ ...img, error: err.message });
        console.log('FAIL', img.media, err.message);
      }
    }
  } finally {
    await browser.close();
    fs.appendFileSync(`${OUT}/images-log.jsonl`, results.map((r) => JSON.stringify(r)).join('\n') + (results.length ? '\n' : ''));
  }
}

// Download each property's ambient hero film (the mp4 <source> inside .Hero-video on the crawled
// property page) through the paced live browser, then save a web copy for the Media Bus:
// H.264, no audio, faststart, 1600 px wide, under 4.5 MB. Writes out/media/<property>/film.mp4 and
// out/videos.json ({ property, source, media, bytes }). Resumable: sources are kept in out/raw/films;
// delete a film.mp4 to encode it again.
// Usage: node tools/migrate/videos.mjs   (needs ffmpeg on PATH)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openBrowser, newLiveContext, gotoLive } from './lib/stardust/browser.mjs';

const PACE_MS = Number(process.env.STARDUST_LIVE_PACE_MS || 10000);
const OUT = 'tools/migrate/out';
const ORIGIN = 'https://www.fourseasons.com';
const MAX_BYTES = 4.5 * 1024 * 1024; // the Source Bus refuses a 5.6 MB upload (413)
const sleep = (ms) => new Promise((res) => { setTimeout(res, ms); });

// The hero's own mp4 source; other videos further down the page are ignored.
function heroSource(html) {
  const hero = html.match(/Hero-video">([\s\S]*?)<\/video>/);
  const src = hero && hero[1].match(/<source src="(\/content\/dam\/[^"]+\.mp4)" type="video\/mp4"/);
  return src ? `${ORIGIN}${src[1]}` : null;
}

const dir = `${OUT}/pages/properties`;
const films = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => {
  const property = f.replace(/\.html$/, '');
  const source = heroSource(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  return { property, source, media: `./media/fs/${property}/film.mp4` };
});
films.filter((f) => !f.source).forEach((f) => console.log('no hero film', f.property));

const fileOf = (f) => `${OUT}/${f.media.replace(/^\.\//, '')}`;
const rawOf = (f) => `${OUT}/raw/films/${f.property}.mp4`;
const toFetch = films.filter((f) => f.source && !fs.existsSync(rawOf(f)));
console.log(`${films.filter((f) => f.source).length} films, ${toFetch.length} to fetch`);

if (toFetch.length) {
  const browser = await openBrowser({ mode: 'chrome' });
  try {
    const context = await newLiveContext(browser, { viewport: { width: 1280, height: 900 }, stateUrl: `${ORIGIN}/` });
    const page = await context.newPage();
    await gotoLive(page, `${ORIGIN}/maui/`);
    for (const film of toFetch) {
      await sleep(PACE_MS);
      try {
        const res = await page.evaluate(async (u) => {
          const r = await fetch(u);
          const b = new Uint8Array(await r.arrayBuffer());
          let s = ''; for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
          return { status: r.status, type: r.headers.get('content-type'), b64: btoa(s) };
        }, film.source);
        if (res.status !== 200 || !/video\/mp4/.test(res.type || '')) throw new Error(`HTTP ${res.status} ${res.type}`);
        fs.mkdirSync(path.dirname(rawOf(film)), { recursive: true });
        fs.writeFileSync(rawOf(film), Buffer.from(res.b64, 'base64'));
        console.log('fetched', film.property, fs.statSync(rawOf(film)).size);
      } catch (err) {
        console.log('FAIL', film.property, err.message);
      }
    }
  } finally {
    await browser.close();
  }
}

// The web copy: H.264 (some sources are HEVC), no audio, faststart, 1600 px wide. CRF rises until
// it fits the Source Bus upload limit; the film sits behind a scrim, so that loss is not visible.
for (const film of films.filter((f) => fs.existsSync(rawOf(f)) && !fs.existsSync(fileOf(f)))) {
  fs.mkdirSync(path.dirname(fileOf(film)), { recursive: true });
  for (const crf of [28, 30, 32]) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', rawOf(film), '-an', '-c:v', 'libx264', '-preset', 'slow',
      '-crf', String(crf), '-vf', "scale='min(1600,iw)':-2", '-pix_fmt', 'yuv420p', '-movflags', '+faststart', fileOf(film)]);
    if (fs.statSync(fileOf(film)).size <= MAX_BYTES) break;
  }
  const bytes = fs.statSync(fileOf(film)).size;
  if (bytes > MAX_BYTES) { fs.rmSync(fileOf(film)); console.log('TOO LARGE', film.property, bytes); } else console.log('ok', film.property, bytes);
}

const done = films.filter((f) => f.source && fs.existsSync(fileOf(f)))
  .map((f) => ({ ...f, bytes: fs.statSync(fileOf(f)).size }));
fs.writeFileSync(`${OUT}/videos.json`, `${JSON.stringify(done, null, 2)}\n`);
console.log(`${done.length} films ready -> ${OUT}/videos.json`);

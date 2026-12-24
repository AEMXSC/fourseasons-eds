// Source Bus and admin calls for the import. The IMS token is read from da-auth-helper's cache
// (~/.aem/da-token.json) and never printed. ORG/SITE come from env (FS_ORG, FS_SITE).
import fs from 'node:fs';
import os from 'node:os';

export const ORG = process.env.FS_ORG || 'aemxsc';
export const SITE = process.env.FS_SITE || 'fourseasons';
const API = 'https://api.aem.live';

function token() {
  const file = `${os.homedir()}/.aem/da-token.json`;
  if (!fs.existsSync(file)) throw new Error('No DA token: run npx -y github:adobe-rnd/da-auth-helper token');
  const t = JSON.parse(fs.readFileSync(file, 'utf8'));
  const tok = t.access_token || t.token || t.accessToken;
  if (!tok) throw new Error('DA token file has no token');
  return tok;
}
const auth = () => { const t = token(); return { Authorization: `Bearer ${t}`, 'x-content-source-authorization': `Bearer ${t}` }; };

async function call(url, opts = {}, { retries = 3 } = {}) {
  for (let i = 0; ; i += 1) {
    const res = await fetch(url, { ...opts, headers: { ...auth(), ...(opts.headers || {}) } });
    if (res.status !== 429 && res.status < 500) return res;
    if (i >= retries) return res;
    await new Promise((r) => { setTimeout(r, 2000 * (i + 1)); });
  }
}

export const sourceUrl = (path, site = SITE, org = ORG) => `${API}/${org}/sites/${site}/source${path}`;

/** Reads a source file; null when it isn't there. */
export async function readSource(path, { site = SITE, org = ORG, as = 'text' } = {}) {
  const res = await call(sourceUrl(path, site, org), { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`read ${path}: ${res.status} ${res.headers.get('x-error') || ''}`);
  return as === 'buffer' ? Buffer.from(await res.arrayBuffer()) : res.text();
}

/** Writes a source file (JSON, HTML or binary). */
export async function writeSource(path, body, contentType) {
  const res = await call(sourceUrl(path), { method: 'POST', headers: { 'Content-Type': contentType }, body });
  if (!res.ok) throw new Error(`write ${path}: ${res.status} ${res.headers.get('x-error') || ''}`);
  return res.status;
}

/**
 * Preview ('preview') or publish ('live') one web path on Helix 6: records keep their .json
 * (api.aem.live takes a path without one as a page's .md). The bulk route refuses every form
 * tried on this site, so callers run this per path.
 */
export async function activate(action, path) {
  const res = await call(`${API}/${ORG}/sites/${SITE}/${action}${path}`, { method: 'POST' });
  return { path, status: res.status, error: res.headers.get('x-error') || undefined };
}

/** Runs fn over items, n at a time. */
export async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i; i += 1; out[k] = await fn(items[k]); }
  }));
  return out;
}

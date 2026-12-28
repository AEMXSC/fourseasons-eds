/*
 * Structured content records for Design C blocks.
 *
 * Records are JSON on this site (Helix 6): /experiences/x.json -> { metadata, data }. A page names
 * its record in metadata ("record"); blocks read it and any records it references.
 *
 * Drafts: while an author types, two editors can send the unsaved record:
 *   SC Studio      its bridge (head.html) dispatches window "sc:draft" { path, data }
 *   EW Live Preview  the sc-preview SDK's onRecord (connected below when the page is framed)
 * Both go through applyDraft, so every block showing that record re-renders. Blocks mark what they
 * render with markRecord / markField, which stamps both editors' attributes.
 */
import { getMetadata } from './aem.js';

const RECORD_PATH = /^\/(?:fr\/)?(?:properties|experiences|restaurants|offers|rooms|campaigns|audiences)\/[a-z0-9-]+$/;
const cache = new Map();
const drafts = new Map();
const listeners = new Set();

/** A record path as blocks use it: site relative, no extension. Null when it isn't one. */
export function normalizePath(path) {
  if (typeof path !== 'string') return null;
  const p = path.trim().replace(/\.json$/, '').replace(/^https?:\/\/[^/]+/, '');
  return RECORD_PATH.test(p) ? p : null;
}

/**
 * The record this page shows: the page metadata "record", or on a /preview/ page (the
 * record-addressed URL editors open) the ?record= parameter.
 */
export function pageRecordPath() {
  if (window.location.pathname.startsWith('/preview/')) {
    const fromQuery = normalizePath(new URLSearchParams(window.location.search).get('record'));
    if (fromQuery) return fromQuery;
  }
  return normalizePath(getMetadata('record'));
}

/** Loads a record ({ metadata, data }), with an unsaved draft applied. Null when missing. */
export async function getRecord(path) {
  const p = normalizePath(path);
  if (!p) return null;
  if (!cache.has(p)) {
    cache.set(p, fetch(`${p}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  const rec = await cache.get(p);
  if (drafts.has(p)) return { metadata: rec?.metadata ?? {}, data: drafts.get(p) };
  return rec;
}

export const getRecords = (paths) => Promise.all((paths || []).map(getRecord));

/** Applies a draft from an editor; returns how many blocks re-rendered with it. */
export async function applyDraft(path, data) {
  const p = normalizePath(path);
  if (!p || !data || typeof data !== 'object') return 0;
  drafts.set(p, data);
  const shown = await Promise.all([...listeners].map((l) => (l.paths().includes(p) ? l.render().then(() => 1) : 0)));
  return shown.reduce((a, b) => a + b, 0);
}

/**
 * Renders now, and again whenever a draft arrives for one of paths().
 * @param {() => string[]} paths the record paths the block shows (read on each draft)
 * @param {() => Promise<void>} render
 */
export async function watch(paths, render) {
  listeners.add({ paths: () => (paths() || []).map(normalizePath).filter(Boolean), render });
  await render();
}

/** Marks an element as showing a record, for SC Studio and Live Preview. */
export function markRecord(el, path) {
  if (!el || !path) return el;
  el.dataset.contentPath = path;
  el.dataset.scPath = path;
  return el;
}

/**
 * Marks an element as showing a field. `edit: false` for a value shown formatted (a price, a
 * date): it can be selected but not typed over on the page.
 */
export function markField(el, field, { type = 'text', label, edit = true } = {}) {
  if (!el || !field) return el;
  const top = field.split('/')[0];
  el.dataset.scPointer = `/${field}`;
  if (label) el.dataset.scLabel = label;
  if (!edit) el.dataset.scEdit = 'false';
  if (top === field) {
    el.dataset.aueProp = field;
    el.dataset.aueType = type;
    if (label) el.dataset.aueLabel = label;
  }
  return el;
}

/** A record image's URL on this site: ./media/x.jpg is served from the site root. */
export function imageUrl(image) {
  const src = typeof image === 'string' ? image : image?.src;
  if (!src) return null;
  if (src.startsWith('./')) return src.slice(1);
  if (src.startsWith('/')) return src;
  return /^https:\/\//.test(src) ? src : null;
}

let indexPromise;
/** The site's record index: [{ path, page, schema, title, property, category, city }]. */
export function recordIndex() {
  indexPromise ??= fetch('/records-index.json').then((r) => (r.ok ? r.json() : { data: [] }))
    .then((j) => j.data || []).catch(() => []);
  return indexPromise;
}

/** The page that shows a record on this site, or its own booking/source link. */
export async function pageOf(path, record) {
  const row = (await recordIndex()).find((r) => r.path === normalizePath(path));
  return row?.page || record?.data?.bookingUrl || null;
}

/** Four Seasons' booking engine. */
export const RESERVATIONS = 'https://reservations.fourseasons.com/en';

/**
 * The reservations page for a hotel: Four Seasons' booking engine opened on the hotel's code
 * ("Plan your stay", property prefilled), else the record's own booking link.
 */
export function ratesUrl(property) {
  const code = property?.hotelCode;
  if (/^[A-Z0-9]{3,10}$/.test(code || '')) return `${RESERVATIONS}?hotelCode=${code}`;
  return property?.bookingUrl || null;
}

let labelsPromise;
/** UI labels from the site's placeholders sheet (no text is hard-coded in blocks). */
export async function labels() {
  const prefix = document.documentElement.lang === 'fr' ? '/fr' : '';
  labelsPromise ??= fetch(`${prefix}/placeholders.json`).then((r) => (r.ok ? r.json() : { data: [] }))
    .then((j) => Object.fromEntries((j.data || []).map((row) => [row.Key, row.Text])))
    .catch(() => ({}));
  return labelsPromise;
}

/** "90 min": the record's minutes as they are, with the placeholders' unit word (Design C). */
export function duration(minutes, l) {
  const m = Number(minutes);
  return m ? `${m} ${l.unitMinutes}` : '';
}

/** "From $139 per person": a record price in the page language, or "" when it has none. */
export function money(price, l) {
  if (!price?.amount || !/^[A-Z]{3}$/.test(price.currency || '')) return '';
  const n = new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: price.currency, maximumFractionDigits: 0 }).format(price.amount);
  return `${l.from} ${n} ${price.unit ? (l[price.unit] || price.unit) : ''}`.trim();
}

// The migrated schedules spell out weekdays in English ("All year round, Monday, Tuesday, …").
const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// Short weekday names in the page language (Jan 1 2024 was a Monday).
function dayNames() {
  const fmt = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { weekday: 'short', timeZone: 'UTC' });
  return WEEKDAYS.map((_, i) => fmt.format(Date.UTC(2024, 0, 1 + i)));
}

// "Monday, Tuesday, Wednesday, Friday" -> "Mon–Wed, Fri"; all seven -> "Mon–Sun".
function dayRanges(days) {
  const names = dayNames();
  const idx = WEEKDAYS.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0);
  const runs = [];
  idx.forEach((i) => {
    const run = runs[runs.length - 1];
    if (run && i === run[1] + 1) run[1] = i; else runs.push([i, i]);
  });
  return runs.map(([a, b]) => {
    if (b - a >= 2) return `${names[a]}–${names[b]}`;
    return a === b ? names[a] : `${names[a]}, ${names[b]}`;
  }).join(', ');
}

/**
 * A schedule as a short line: weekday lists become ranges, "All year round" and a "Varies" that
 * repeats "Availability varies" are dropped. Text that is not a weekday list stays as it is.
 */
export function schedule(value) {
  const parts = String(value || '').split(' · ').map((s) => s.trim()).filter(Boolean);
  const out = parts.map((part) => {
    const words = part.split(',').map((w) => w.trim().toLowerCase()).filter((w) => w !== 'all year round');
    if (!words.length) return '';
    return words.every((w) => WEEKDAYS.includes(w)) ? dayRanges(words) : part;
  }).filter(Boolean);
  const varies = out.some((p) => /availability varies/i.test(p));
  return out.filter((p) => !(varies && /^varies$/i.test(p))).join(', ');
}

/* ---------- editors ---------- */

window.addEventListener('sc:draft', (e) => applyDraft(e.detail?.path, e.detail?.data));

// Live Preview (EW). The SDK is on da.live once da-nx #1174 ships; until then on its branch.
const SDKS = ['https://da.live/nx/public/sc-preview/v1/index.js',
  'https://sclive--da-nx--adobe.aem.live/nx/public/sc-preview/v1/index.js'];
const HOSTS = ['https://da.live', 'https://sclive--da-live--adobe.aem.live',
  'https://main--aem-apps--adobe-rnd.aem.page', 'https://scpreview--aem-apps--adobe-rnd.aem.page'];

// Tries each SDK URL in order; a failed import falls through to the next.
const loadSdk = () => SDKS.reduce(
  (prev, url) => prev.then((sdk) => sdk || import(url).catch(() => null)),
  Promise.resolve(null),
);

/** Connects to EW Live Preview when framed by it; does nothing otherwise. */
export async function connectLivePreview() {
  if (window.parent === window) return;
  const sdk = await loadSdk();
  const preview = await sdk?.connect({ hosts: HOSTS }).catch(() => null);
  if (!preview) return;
  preview.onRecord(async (data, record) => {
    const shown = await applyDraft(record?.path || pageRecordPath(), data);
    if (!shown) throw new Error('This page does not show that record');
  });
  preview.enableSelection();
}

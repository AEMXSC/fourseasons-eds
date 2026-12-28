/*
 * Film (Design C hero): full-bleed image under a scrim, keyline-framed title, place label, lede,
 * one action. Authored content: a picture, an h1 and optionally a lede paragraph; the importer
 * writes them from the record so the LCP image and title are in the served HTML. The block then
 * reads the page record for the label, lede and action, and re-renders on an editor's draft.
 * A property with a hero film plays it over the photograph on wide screens, after the page has
 * loaded (the photograph stays the LCP), never with reduced motion or Save-Data. The home film
 * carries a Check rates bar: choose a hotel, open its reservations page. An audience (the record
 * a cohort sees on /new) shows its headline, intro, image and its own action, without a trail.
 */
import { getMetadata } from '../../scripts/aem.js';
import {
  pageRecordPath, getRecord, getRecords, watch, markRecord, markField, labels, imageUrl, ratesUrl,
  recordIndex, pageOf, RESERVATIONS,
} from '../../scripts/records.js';
import {
  h, recordPicture, safeHref, facts,
} from '../../scripts/ui.js';

const TITLE = {
  property: 'name', restaurant: 'name', offer: 'headline', campaign: 'name', room: 'name', audience: 'headline',
};
const LEDE = { property: 'summary', campaign: 'messaging', audience: 'intro' };

function crumbs(items) {
  return h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('ol', {}, items.map(([t, u]) => (u
    ? h('li', {}, h('a', { href: u }, t))
    : h('li', { 'aria-current': 'page' }, t)))));
}

function trail(l, d, tf, schema, property) {
  const items = [[l.brand, l.homeUrl || '/']];
  if (property) items.push([property.name, safeHref(`/${property.slug}/`) || property.bookingUrl]);
  if (schema !== 'campaign') items.push([d[tf], null]);
  return crumbs(items);
}

// A new image from the editor replaces the authored one, and a page with none (/preview/) shows the
// record's; otherwise the authored one stays.
function showImage(media, image, firstSrc, l) {
  const src = imageUrl(image);
  const img = media.querySelector('img');
  if (src && (src !== firstSrc || !img)) {
    const pic = recordPicture(image, { eager: true });
    if (pic) media.replaceChildren(pic);
  } else if (img && image?.alt) img.alt = image.alt;
  const shown = media.querySelector('img');
  if (shown) markField(shown, 'image', { type: 'media', label: l.image });
}

const afterLoad = (fn) => {
  const later = () => setTimeout(fn, 1000);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
};

// The ambient film over the photograph, with the pause control motion longer than 5 s needs.
function ambient(block, media, src, l) {
  if (media.dataset.film === (src || '')) return;
  media.dataset.film = src || '';
  media.querySelector('video')?.remove();
  block.querySelector('.film-toggle')?.remove();
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  if (!safeHref(src) || quiet || !window.matchMedia('(min-width: 900px)').matches) return;
  afterLoad(() => {
    if (media.dataset.film !== src) return;
    const video = h('video', {
      class: 'film-video', muted: true, loop: true, playsinline: true, autoplay: true, 'aria-hidden': 'true',
    });
    video.muted = true;
    video.addEventListener('playing', () => video.classList.add('on'), { once: true });
    video.src = src;
    const toggle = h('button', { type: 'button', class: 'film-toggle', 'aria-label': l.filmToggle });
    toggle.addEventListener('click', () => {
      if (video.paused) video.play(); else video.pause();
      toggle.classList.toggle('paused', video.paused);
    });
    media.append(video);
    block.append(toggle);
  });
}

// The keyline hugs the title: a wrapped heading keeps its full box width, so trim it to the longest line.
function hug(block, title) {
  const fit = () => {
    title.style.maxWidth = '';
    const range = document.createRange();
    range.selectNodeContents(title);
    const right = Math.max(...[...range.getClientRects()].map((r) => r.right));
    const { left } = title.getBoundingClientRect();
    if (Number.isFinite(right)) title.style.maxWidth = `${Math.ceil(right - left) + 1}px`;
  };
  let width = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (w !== width) { width = w; fit(); }
  }).observe(block);
  // fonts load after LCP: refit once Saol (the title's face) arrives, not for faces it does not use
  document.fonts?.addEventListener('loadingdone', (e) => {
    if (e.fontfaces?.some((ff) => ff.family.replace(/"/g, '') === 'Saol Display')) fit();
  });
  return fit;
}

// The faces the hero text uses. fonts.css loads after LCP; until these arrive the text would set in
// the fallback and move when they swap in, a layout shift.
const HERO_FACES = [['Saol Display', '300'], ['Monotype Garamond', '400'], ['Neue Helvetica', '700']];
const HOLD_AFTER_IMAGE_MS = 1500; // fonts.css loads once the hero image paints (scripts.js)
const HOLD_MAX_MS = 4000;

function heroFacesLoaded() {
  const faces = [...(document.fonts || [])];
  return HERO_FACES.every(([family, weight]) => faces.some((ff) => ff.family.replace(/"/g, '') === family
    && String(ff.weight) === weight && ff.style === 'normal' && ff.status === 'loaded'));
}

/** Resolves when the hero faces have loaded, or after ms: the text is never held longer than that. */
function heroType(ms) {
  return new Promise((resolve) => {
    if (!document.fonts || heroFacesLoaded()) { resolve(); return; }
    let timer;
    const check = () => {
      if (!heroFacesLoaded()) return;
      document.fonts.removeEventListener('loadingdone', check);
      clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(() => { document.fonts.removeEventListener('loadingdone', check); resolve(); }, ms);
    document.fonts.addEventListener('loadingdone', check);
  });
}

// Arrival: the photograph first, then the words, once in their own faces and with the record's
// label, trail and action in place, so nothing in the hero moves after it is seen. The text is
// laid out while held (visibility, not display), so its fonts load; the hold is capped at 1.5 s
// after the image loads (4 s at most).
function hold(block, filled) {
  const img = block.querySelector('.film-media picture img');
  if (!img) return;
  block.classList.add('holding');
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const imageDone = img.complete ? Promise.resolve() : new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
  const cap = Promise.race([imageDone.then(() => wait(HOLD_AFTER_IMAGE_MS)), wait(HOLD_MAX_MS)]);
  Promise.race([Promise.all([heroType(HOLD_MAX_MS), filled]), cap]).then(() => {
    block.classList.remove('holding');
    block.classList.add('arrived');
  });
}

// An audience's own action: its label, to the page of the record it names.
async function audienceAction(d) {
  const href = safeHref(d.ctaLink ? await pageOf(d.ctaLink) : null);
  if (!href || !d.ctaLabel) return '';
  return markField(h('a', { class: 'btn btn-primary', href }, d.ctaLabel), 'ctaLabel');
}

// Check rates for any hotel: a GET form, so the reservations URL is built without script.
async function ratesBar(l) {
  const rows = (await recordIndex()).filter((r) => r.schema === 'property');
  const recs = await getRecords(rows.map((r) => r.path));
  const hotels = recs.map((r) => r?.data).filter((d) => /^[A-Z0-9]{3,10}$/.test(d?.hotelCode || ''));
  if (!hotels.length) return '';
  const id = 'rates-hotel';
  return h('form', { class: 'rates-bar', method: 'get', action: RESERVATIONS },
    h('label', { class: 'label', for: id }, l.where),
    h('select', { id, name: 'hotelCode' }, hotels.map((d) => h('option', { value: d.hotelCode }, d.name))),
    h('button', { type: 'submit', class: 'btn btn-primary' }, l.checkRates));
}

export default async function decorate(block) {
  // Structure first, synchronously, reusing the authored picture so the LCP image keeps loading.
  const picture = block.querySelector('picture');
  // the LCP image: requested now, at high priority, not after the block's record and labels load
  // (the section's eager switch comes only then), and so ahead of the brand fonts that follow it
  const lcp = picture?.querySelector('img');
  if (lcp) { lcp.loading = 'eager'; lcp.fetchPriority = 'high'; }
  const authoredH1 = block.querySelector('h1');
  const authoredLede = [...block.querySelectorAll('p')].find((p) => !p.querySelector('picture') && p.textContent.trim());
  const media = h('figure', { class: 'film-media' }, picture);
  const title = h('h1', { class: 'hero-title' }, authoredH1?.textContent.trim() || '');
  const label = h('p', { class: 'label' });
  const keyline = h('div', { class: 'keyline' }, title, label);
  const lede = h('p', { class: 'place' }, authoredLede?.textContent.trim() || '');
  const actions = h('div', { class: 'hero-actions' });
  const top = h('div', { class: 'film-crumbs' });
  block.replaceChildren(media, h('div', { class: 'film-body' }, top, keyline, lede, actions));
  const fit = hug(block, title);
  let filled;
  hold(block, new Promise((resolve) => { filled = resolve; }));

  const path = pageRecordPath();
  if (!path) { filled(); return; }
  const editorial = getMetadata('template') === 'home'; // the home title and lede are authored copy
  const first = await getRecord(path).catch(() => null);
  const firstSrc = imageUrl(first?.data?.image);
  markRecord(block, path);

  await watch(() => [path, first?.data?.property].filter(Boolean), async () => {
    const rec = await getRecord(path);
    if (!rec?.data) { filled(); return; }
    const l = await labels();
    const schema = rec.metadata?.schemaName;
    const d = rec.data;
    const tf = TITLE[schema] || 'title';
    if (!editorial) title.textContent = d[tf] || title.textContent;
    markField(title, editorial ? null : tf, { label: l[tf] });
    fit();

    const property = d.property ? (await getRecord(d.property))?.data : null;
    label.textContent = schema === 'property' ? facts([d.city, d.country]) : property?.name || '';
    label.hidden = !label.textContent;

    const ledeField = LEDE[schema];
    if (!authoredLede && ledeField) {
      lede.textContent = d[ledeField] || '';
      markField(lede, ledeField, { type: 'richtext', label: l[ledeField] });
    }
    lede.hidden = !lede.textContent;

    const audience = schema === 'audience';
    top.replaceChildren(editorial || audience ? '' : trail(l, d, tf, schema, property));

    const book = safeHref(schema === 'property' ? ratesUrl(d) : null);
    if (editorial) actions.replaceChildren(await ratesBar(l));
    else if (audience) actions.replaceChildren(await audienceAction(d));
    else actions.replaceChildren(book ? h('a', { class: 'btn btn-primary', href: book }, l.checkRates) : '');
    ambient(block, media, schema === 'property' ? d.heroVideo : null, l);

    showImage(media, d.image, firstSrc, l);
    filled();
  });
  filled();
}

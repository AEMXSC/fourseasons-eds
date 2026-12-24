/*
 * Film (Design C hero): full-bleed image under a scrim, keyline-framed title, place label, lede,
 * one action. Authored content: a picture, an h1 and optionally a lede paragraph; the importer
 * writes them from the record so the LCP image and title are in the served HTML. The block then
 * reads the page record for the label, lede and action, and re-renders on an editor's draft.
 */
import { getMetadata } from '../../scripts/aem.js';
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels, imageUrl,
} from '../../scripts/records.js';
import { h, recordPicture, safeHref } from '../../scripts/ui.js';

const TITLE = { property: 'name', restaurant: 'name', offer: 'headline', campaign: 'name' };
const LEDE = { property: 'summary', campaign: 'messaging' };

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

export default async function decorate(block) {
  // Structure first, synchronously, reusing the authored picture so the LCP image keeps loading.
  const picture = block.querySelector('picture');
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

  const path = pageRecordPath();
  if (!path) return;
  const editorial = getMetadata('template') === 'home'; // the home title and lede are authored copy
  const first = await getRecord(path);
  const firstSrc = imageUrl(first?.data?.image);
  markRecord(block, path);

  await watch(() => [path, first?.data?.property].filter(Boolean), async () => {
    const rec = await getRecord(path);
    if (!rec?.data) return;
    const l = await labels();
    const schema = rec.metadata?.schemaName;
    const d = rec.data;
    const tf = TITLE[schema] || 'title';
    if (!editorial) title.textContent = d[tf] || title.textContent;
    markField(title, editorial ? null : tf, { label: l[tf] });

    const property = d.property ? (await getRecord(d.property))?.data : null;
    label.textContent = schema === 'property' ? [d.city, d.country].filter(Boolean).join(' · ') : property?.name || '';
    label.hidden = !label.textContent;

    const ledeField = LEDE[schema];
    if (!authoredLede && ledeField) {
      lede.textContent = d[ledeField] || '';
      markField(lede, ledeField, { type: 'richtext', label: l[ledeField] });
    }
    lede.hidden = !lede.textContent;

    top.replaceChildren(editorial ? '' : trail(l, d, tf, schema, property));

    const book = safeHref(schema === 'property' ? d.bookingUrl : null);
    actions.replaceChildren(book ? h('a', { class: 'btn btn-primary', href: book }, l.checkRates) : '');

    showImage(media, d.image, firstSrc, l);
  });
}
